/**
 * Authenticated, tenant-bound WebSocket between the web UI and that tenant's engine
 * worker. The tenant is fixed at the handshake; changing tenant means reconnecting.
 */
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  AuthorizationService,
  ControlPlaneStore,
  Permission,
  SessionService,
} from '@mibbeacon/control-plane';
import { PERMISSIONS } from '@mibbeacon/control-plane';

import { CSRF_COOKIE, SESSION_COOKIE, deriveCsrf, parseCookies, safeEqual } from '../http/csrf';
import type { TenantEngineSubscription } from '../workers/tenant-engine-client';
import { TenantEngineClientError } from '../workers/tenant-engine-client';
import type { TenantWorkerIntegration } from '../workers/integration';
import { isReadOnlyMethod, requiredPermissions } from './engine-methods';

export const ENGINE_SOCKET_PROTOCOL = 'mibbeacon.v1';
export const ENGINE_SOCKET_CSRF_PREFIX = 'mibbeacon.csrf.';
const ENGINE_SOCKET_PATH = /^\/api\/v1\/tenants\/([0-9a-f-]{36})\/engine\/socket$/;

/** Close codes the web client acts on. */
export const SOCKET_UNAUTHENTICATED = 4401;
export const SOCKET_WORKER_UNAVAILABLE = 4503;

const MAX_PAYLOAD_BYTES = 64 * 1024 * 1024;
const MAX_BUFFERED_BYTES = 32 * 1024 * 1024;
const MAX_QUEUED_CALLS = 200;
// Stays below the supervisor's per-tenant concurrency quota.
const CONCURRENT_CALLS_PER_TENANT = 12;

export interface EngineSocketOptions {
  readonly store: ControlPlaneStore;
  readonly sessions: SessionService;
  readonly authorization: AuthorizationService;
  readonly csrfKey: Uint8Array;
  readonly allowedOrigins: readonly string[];
  readonly workers: TenantWorkerIntegration;
  readonly startWorker: (tenantId: string) => Promise<unknown>;
  readonly checkIntervalMs?: number;
}

export interface EngineSocketServer {
  /** Returns false when the upgrade request is not for the engine socket. */
  handleUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer): boolean;
  close(): void;
}

interface Principal {
  readonly identityId: string;
  readonly applianceAdmin: boolean;
}

export function createEngineSocketServer(options: EngineSocketOptions): EngineSocketServer {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_PAYLOAD_BYTES,
    handleProtocols: (protocols) =>
      protocols.has(ENGINE_SOCKET_PROTOCOL) ? ENGINE_SOCKET_PROTOCOL : false,
  });
  const limiters = new Map<string, Limiter>();

  const authenticate = (token: string, tenantId: string, touch: boolean): Principal | null => {
    const session = options.sessions.validate(token, { touch });
    if (!session || (session.tenantId !== null && session.tenantId !== tenantId)) return null;
    const identity = options.store.getIdentity(session.identityId);
    if (!identity?.enabled || !allowed(identity.id, tenantId, [PERMISSIONS.readTenantData]))
      return null;
    return { identityId: identity.id, applianceAdmin: identity.applianceAdmin };
  };
  const allowed = (identityId: string, tenantId: string, permissions: readonly Permission[]) =>
    permissions.every(
      (permission) =>
        options.authorization.can({ identityId, tenantId, authKind: 'local' }, permission).allowed,
    );

  function handleUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer): boolean {
    const path = (request.url ?? '').split('?')[0] ?? '';
    const tenantId = path.match(ENGINE_SOCKET_PATH)?.[1];
    if (!tenantId) return false;
    socket.on('error', () => socket.destroy());
    const reject = (status: string) => {
      socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    };
    const origin = request.headers.origin;
    if (!origin || !options.allowedOrigins.includes(origin)) {
      reject('403 Forbidden');
      return true;
    }
    const cookies = parseCookies(request.headers.cookie);
    const token = cookies[SESSION_COOKIE];
    const session = token ? options.sessions.validate(token, { touch: false }) : null;
    if (!token || !session) {
      reject('401 Unauthorized');
      return true;
    }
    const csrf = String(request.headers['sec-websocket-protocol'] ?? '')
      .split(',')
      .map((value) => value.trim())
      .find((value) => value.startsWith(ENGINE_SOCKET_CSRF_PREFIX))
      ?.slice(ENGINE_SOCKET_CSRF_PREFIX.length);
    const expected = deriveCsrf(options.csrfKey, session.id, token);
    if (!csrf || !cookies[CSRF_COOKIE] || !safeEqual(csrf, expected)) {
      reject('403 Forbidden');
      return true;
    }
    if (!authenticate(token, tenantId, false)) {
      // The same answer for unknown and forbidden tenants prevents enumeration.
      reject('404 Not Found');
      return true;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      void serve(ws, token, tenantId).catch((error: unknown) => {
        // Operators need the cause; clients only learn that the worker is unavailable.
        console.error(
          `Tenant ${tenantId} engine is unavailable: ${error instanceof Error ? error.message : 'unknown error'}`,
        );
        ws.close(SOCKET_WORKER_UNAVAILABLE);
      });
    });
    return true;
  }

  async function serve(ws: WebSocket, token: string, tenantId: string): Promise<void> {
    let alive = true;
    // Filled in once the worker is up; the socket may close before that.
    const session: {
      subscription?: TenantEngineSubscription;
      timer?: ReturnType<typeof setInterval>;
    } = {};
    let queued = 0;
    ws.on('error', () => ws.terminate());
    ws.on('pong', () => {
      alive = true;
    });
    ws.on('close', () => {
      if (session.timer) clearInterval(session.timer);
      void session.subscription?.unsubscribe().catch(() => undefined);
    });
    const send = (message: unknown) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      if (ws.bufferedAmount > MAX_BUFFERED_BYTES) return ws.terminate();
      ws.send(JSON.stringify(message));
    };
    let limiter = limiters.get(tenantId);
    if (!limiter) limiters.set(tenantId, (limiter = new Limiter(CONCURRENT_CALLS_PER_TENANT)));

    // Calls may arrive while the worker is still starting.
    let markReady!: () => void;
    const ready = new Promise<void>((resolve) => {
      markReady = resolve;
    });

    ws.on('message', (raw) => {
      let message: { type?: unknown; id?: unknown; method?: unknown; args?: unknown };
      try {
        message = JSON.parse(raw.toString()) as typeof message;
      } catch {
        return;
      }
      const { id, method } = message;
      if (message.type !== 'call' || typeof id !== 'number' || typeof method !== 'string') return;
      const args = Array.isArray(message.args) ? message.args : [];
      const fail = (code: string, text: string) =>
        send({ type: 'result', id, result: { ok: false, error: { code, message: text } } });
      if (queued >= MAX_QUEUED_CALLS) return fail('BUSY', 'Too many requests are in progress.');
      queued += 1;
      void ready
        .then(() =>
          limiter.run(async () => {
            if (ws.readyState !== WebSocket.OPEN) return;
            // Re-checked per call so logout, disablement, and role changes apply at once.
            const principal = authenticate(token, tenantId, true);
            if (!principal) return ws.close(SOCKET_UNAUTHENTICATED);
            const permissions = requiredPermissions(method, args);
            if (!permissions || !allowed(principal.identityId, tenantId, permissions))
              return fail('PERMISSION', 'Your role does not allow this action on this tenant.');
            const mutating = !isReadOnlyMethod(method);
            try {
              const result = await options.workers.client.call(
                { tenantIds: [tenantId] },
                tenantId,
                'engine.call',
                [method, args],
                { sideEffectful: mutating },
              );
              if (mutating) audit(principal.identityId, tenantId, method, result);
              send({ type: 'result', id, result });
            } catch (error) {
              fail(
                error instanceof TenantEngineClientError && error.code === 'UNCERTAIN'
                  ? 'UNCERTAIN'
                  : 'WORKER_UNAVAILABLE',
                error instanceof TenantEngineClientError
                  ? error.message
                  : 'The tenant worker is not currently available.',
              );
            }
          }),
        )
        .catch(() => fail('INTERNAL', 'The request failed.'))
        .finally(() => {
          queued -= 1;
        });
    });

    await options.startWorker(tenantId);
    await waitUntilReady(tenantId);
    const generation = options.workers.supervisor.getWorker(tenantId)?.generation;
    let verifiedAt = Date.now();
    const subscription = await options.workers.client.subscribe(
      { tenantIds: [tenantId] },
      tenantId,
      'engine',
      (event) => {
        // A revoked session must stop receiving events without waiting for the heartbeat.
        if (Date.now() - verifiedAt > 1_000) {
          if (!authenticate(token, tenantId, false)) return ws.close(SOCKET_UNAUTHENTICATED);
          verifiedAt = Date.now();
        }
        send({ type: 'event', event });
      },
    );
    session.subscription = subscription;
    if (ws.readyState !== WebSocket.OPEN) {
      await subscription.unsubscribe();
      return;
    }
    let ticks = 0;
    const interval = options.checkIntervalMs ?? 2_000;
    session.timer = setInterval(() => {
      if (!authenticate(token, tenantId, false)) return ws.close(SOCKET_UNAUTHENTICATED);
      const worker = options.workers.supervisor.getWorker(tenantId);
      // The client reconnects and reloads its state from the replacement worker.
      if (worker?.state !== 'ready' || worker.generation !== generation)
        return ws.close(SOCKET_WORKER_UNAVAILABLE);
      ticks += 1;
      if (ticks * interval >= 30_000) {
        ticks = 0;
        if (!alive) return ws.terminate();
        alive = false;
        ws.ping();
      }
    }, interval);
    send({ type: 'ready', tenantId });
    markReady();
  }

  /** Another caller may have started the launch; wait for it to settle. */
  async function waitUntilReady(tenantId: string): Promise<void> {
    const deadline = Date.now() + 30_000;
    for (;;) {
      const state = options.workers.supervisor.getWorker(tenantId)?.state;
      if (state === 'ready') return;
      if (state !== 'starting' || Date.now() > deadline)
        throw new Error('Tenant worker is not ready.');
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  function audit(identityId: string, tenantId: string, method: string, result: unknown): void {
    options.store.appendAudit({
      actorIdentityId: identityId,
      authKind: 'local',
      tenantId,
      action: `engine.${method}`,
      targetType: 'tenant',
      targetId: tenantId,
      outcome: (result as { ok?: boolean })?.ok === false ? 'failure' : 'success',
      ipAddress: null,
      requestId: null,
      metadata: {},
    });
  }

  return {
    handleUpgrade,
    close: () => {
      for (const client of wss.clients) client.close(1001);
      wss.close();
    },
  };
}

class Limiter {
  private active = 0;
  private readonly waiting: (() => void)[] = [];

  constructor(private readonly limit: number) {}

  async run<T>(operation: () => Promise<T>): Promise<T> {
    if (this.active >= this.limit) await new Promise<void>((resolve) => this.waiting.push(resolve));
    else this.active += 1;
    try {
      return await operation();
    } finally {
      const next = this.waiting.shift();
      if (next) next();
      else this.active -= 1;
    }
  }
}
