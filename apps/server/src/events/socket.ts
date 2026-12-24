/**
 * Authenticated, tenant-bound WebSocket between the web UI and that tenant's engine
 * worker. The tenant is fixed at the handshake; changing tenant means reconnecting.
 */
import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  AuthorizationService,
  ControlPlaneStore,
  Permission,
  SessionService,
} from '@mibbeacon/control-plane';
import { AuditCoalescer, PERMISSIONS } from '@mibbeacon/control-plane';

import { CSRF_COOKIE, SESSION_COOKIE, deriveCsrf, parseCookies, safeEqual } from '../http/csrf';
import type { TenantEngineSubscription } from '../workers/tenant-engine-client';
import { TenantEngineClientError } from '../workers/tenant-engine-client';
import type { TenantWorkerIntegration } from '../workers/integration';
import { isReadOnlyMethod, requiredPermissions } from './engine-methods';
import { bindDestinationPolicy, ensureDestinationPolicy } from '../api/destination-policy';
import { waitForWorker } from '../api/engine-gateway';
import { parseMessage } from './message';
import { maskResult, maskSecrets, readerArguments } from './redaction';

export const ENGINE_SOCKET_PROTOCOL = 'mibbeacon.v1';
export const ENGINE_SOCKET_CSRF_PREFIX = 'mibbeacon.csrf.';
const ENGINE_SOCKET_PATH = /^\/api\/v1\/tenants\/([0-9a-f-]{36})\/engine\/socket$/;

/** Close codes the web client acts on. */
export const SOCKET_UNAUTHENTICATED = 4401;
export const SOCKET_WORKER_UNAVAILABLE = 4503;

const MAX_PAYLOAD_BYTES = 64 * 1024 * 1024;
// Only roles that may change tenant settings import MIB files; nobody else needs more.
const MAX_READER_PAYLOAD_BYTES = 4 * 1024 * 1024;
// Bytes of calls waiting for the worker or for its answer: one full import per socket.
const MAX_QUEUED_BYTES_PER_SOCKET = 70 * 1024 * 1024;
const MAX_QUEUED_BYTES_PER_TENANT = 128 * 1024 * 1024;
const MAX_QUEUED_BYTES = 256 * 1024 * 1024;
const MAX_SOCKETS_PER_TENANT = 64;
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
  /** The address to record, which behind a trusted proxy is not the peer's. */
  readonly clientAddress?: (request: IncomingMessage) => string;
}

export interface EngineSocketServer {
  /** Returns false when the upgrade request is not for the engine socket. */
  handleUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer): boolean;
  close(): void;
}

interface Principal {
  readonly identityId: string;
  readonly applianceAdmin: boolean;
  readonly authKind: 'local' | 'oidc';
}

/** What the audit trail records about the connection that made a call. */
interface Origin {
  readonly address: string | null;
  readonly connectionId: string;
}

export function createEngineSocketServer(options: EngineSocketOptions): EngineSocketServer {
  bindDestinationPolicy(options.workers, options.store);
  const refusals = new AuditCoalescer(options.store);
  /** Fails closed: no engine call runs under a policy the administrator has replaced. */
  const enforcePolicy = async (tenantId: string) => {
    const generation = options.workers.supervisor.getWorker(tenantId)?.generation;
    if (generation !== undefined)
      await ensureDestinationPolicy(options.workers, tenantId, generation);
  };
  const server = (maxPayload: number) =>
    new WebSocketServer({
      noServer: true,
      maxPayload,
      handleProtocols: (protocols) =>
        protocols.has(ENGINE_SOCKET_PROTOCOL) ? ENGINE_SOCKET_PROTOCOL : false,
    });
  // The frame limit is fixed per server, and ws buffers a frame before anyone can refuse it.
  const writers = server(MAX_PAYLOAD_BYTES);
  const readers = server(MAX_READER_PAYLOAD_BYTES);
  const queuedBytes = new Map<string, number>();
  let queuedBytesTotal = 0;
  const sockets = new Map<string, number>();
  const limiters = new Map<string, Limiter>();

  const authenticate = (token: string, tenantId: string, touch: boolean): Principal | null => {
    const session = options.sessions.validate(token, { touch });
    if (!session || (session.tenantId !== null && session.tenantId !== tenantId)) return null;
    const identity = options.store.getIdentity(session.identityId);
    if (!identity?.enabled || !allowed(identity.id, tenantId, [PERMISSIONS.readTenantData]))
      return null;
    return {
      identityId: identity.id,
      applianceAdmin: identity.applianceAdmin,
      authKind: identity.kind === 'oidc' ? 'oidc' : 'local',
    };
  };
  const seesSecrets = (principal: Principal, tenantId: string) =>
    allowed(principal.identityId, tenantId, [PERMISSIONS.manageAgents]);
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
    const principal = authenticate(token, tenantId, false);
    if (!principal) {
      // The same answer for unknown and forbidden tenants prevents enumeration.
      reject('404 Not Found');
      return true;
    }
    if ((sockets.get(tenantId) ?? 0) >= MAX_SOCKETS_PER_TENANT) {
      reject('429 Too Many Requests');
      return true;
    }
    const caller: Origin = {
      address: options.clientAddress?.(request) ?? request.socket.remoteAddress ?? null,
      connectionId: randomUUID(),
    };
    const wss = allowed(principal.identityId, tenantId, [PERMISSIONS.manageTenantSettings])
      ? writers
      : readers;
    wss.handleUpgrade(request, socket, head, (ws) => {
      sockets.set(tenantId, (sockets.get(tenantId) ?? 0) + 1);
      ws.once('close', () => sockets.set(tenantId, (sockets.get(tenantId) ?? 1) - 1));
      void serve(ws, token, tenantId, caller).catch((error: unknown) => {
        // Operators need the cause; clients only learn that the worker is unavailable.
        console.error(
          `Tenant ${tenantId} engine is unavailable: ${error instanceof Error ? error.message : 'unknown error'}`,
        );
        ws.close(SOCKET_WORKER_UNAVAILABLE);
      });
    });
    return true;
  }

  async function serve(
    ws: WebSocket,
    token: string,
    tenantId: string,
    origin: Origin,
  ): Promise<void> {
    let alive = true;
    // Filled in once the worker is up; the socket may close before that.
    const session: {
      subscription?: TenantEngineSubscription;
      timer?: ReturnType<typeof setInterval>;
    } = {};
    let queued = 0;
    let socketBytes = 0;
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
      try {
        ws.send(JSON.stringify(message));
      } catch {
        ws.terminate();
      }
    };
    // Sockets fail closed: a check that throws (closed or busy database) is a refusal.
    const check = (touch: boolean): Principal | null => {
      try {
        return authenticate(token, tenantId, touch);
      } catch {
        return null;
      }
    };
    let limiter = limiters.get(tenantId);
    if (!limiter) limiters.set(tenantId, (limiter = new Limiter(CONCURRENT_CALLS_PER_TENANT)));

    // Calls may arrive while the worker is still starting.
    let markReady!: () => void;
    const ready = new Promise<void>((resolve) => {
      markReady = resolve;
    });

    ws.on('message', (raw) => {
      const bytes = (raw as Buffer).length;
      const message = parseMessage(raw.toString());
      if (!message) return;
      const { id, method } = message;
      if (message.type !== 'call' || typeof id !== 'number' || typeof method !== 'string') return;
      const args: unknown[] = Array.isArray(message.args) ? message.args : [];
      const fail = (code: string, text: string) =>
        send({ type: 'result', id, result: { ok: false, error: { code, message: text } } });
      const denied = () =>
        fail('PERMISSION', 'Your role does not allow this action on this tenant.');
      // Refused before anything is retained: a queued call keeps its arguments alive.
      const caller = check(false);
      if (!caller) return ws.close(SOCKET_UNAUTHENTICATED);
      try {
        const needed = requiredPermissions(method, args);
        if (!needed || !allowed(caller.identityId, tenantId, needed)) return denied();
      } catch {
        return fail('INTERNAL', 'The request failed.');
      }
      const tenantBytes = queuedBytes.get(tenantId) ?? 0;
      if (
        queued >= MAX_QUEUED_CALLS ||
        socketBytes + bytes > MAX_QUEUED_BYTES_PER_SOCKET ||
        tenantBytes + bytes > MAX_QUEUED_BYTES_PER_TENANT ||
        queuedBytesTotal + bytes > MAX_QUEUED_BYTES
      )
        return fail('BUSY', 'Too many requests are in progress.');
      queued += 1;
      socketBytes += bytes;
      queuedBytes.set(tenantId, tenantBytes + bytes);
      queuedBytesTotal += bytes;
      void ready
        .then(() =>
          limiter.run(async () => {
            if (ws.readyState !== WebSocket.OPEN) return;
            // Re-checked per call so logout, disablement, and role changes apply at once.
            const principal = check(true);
            if (!principal) return ws.close(SOCKET_UNAUTHENTICATED);
            const permissions = requiredPermissions(method, args);
            if (!permissions || !allowed(principal.identityId, tenantId, permissions))
              return denied();
            const full = seesSecrets(principal, tenantId);
            const callArgs = full ? args : readerArguments(method, args);
            if (!callArgs) return denied();
            const mutating = !isReadOnlyMethod(method);
            const requestId = `${origin.connectionId}:${id}`;
            try {
              await enforcePolicy(tenantId);
              const result = (await options.workers.client.call(
                { tenantIds: [tenantId] },
                tenantId,
                'engine.call',
                [method, callArgs],
                { sideEffectful: mutating },
              )) as { ok?: boolean; value?: unknown };
              if (mutating) audit(principal, tenantId, method, result, origin.address, requestId);
              send({
                type: 'result',
                id,
                result:
                  full || !result?.ok
                    ? result
                    : { ...result, value: maskResult(method, result.value) },
              });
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
          socketBytes -= bytes;
          queuedBytesTotal -= bytes;
          const left = (queuedBytes.get(tenantId) ?? 0) - bytes;
          if (left > 0) queuedBytes.set(tenantId, left);
          else queuedBytes.delete(tenantId);
        });
    });

    await options.startWorker(tenantId);
    await waitForWorker(options.workers, tenantId);
    const generation = options.workers.supervisor.getWorker(tenantId)?.generation;
    let verifiedAt = 0;
    let principal: Principal | null = null;
    let full = false;
    await enforcePolicy(tenantId);
    const subscription = await options.workers.client.subscribe(
      { tenantIds: [tenantId] },
      tenantId,
      'engine',
      (event) => {
        try {
          // A revoked session must stop receiving events without waiting for the heartbeat.
          if (!principal || Date.now() - verifiedAt > 1_000) {
            principal = check(false);
            if (!principal) return ws.close(SOCKET_UNAUTHENTICATED);
            full = seesSecrets(principal, tenantId);
            verifiedAt = Date.now();
          }
          send({ type: 'event', event: full ? event : maskSecrets(event) });
        } catch {
          ws.terminate();
        }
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
      // Shutdown closes the control plane before the close handshake completes.
      if (ws.readyState !== WebSocket.OPEN) return;
      if (!check(false)) return ws.close(SOCKET_UNAUTHENTICATED);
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

  function audit(
    principal: Principal,
    tenantId: string,
    method: string,
    result: unknown,
    address: string | null,
    requestId: string,
  ): void {
    const event = {
      actorIdentityId: principal.identityId,
      authKind: principal.authKind,
      tenantId,
      action: `engine.${method}`,
      targetType: 'tenant',
      targetId: tenantId,
      outcome: (result as { ok?: boolean })?.ok === false ? 'failure' : 'success',
      ipAddress: address,
      requestId,
      metadata: {},
    };
    // A refused call costs its caller nothing to repeat; a change is always recorded.
    if (event.outcome === 'failure') refusals.append(event, 5);
    else options.store.appendAudit(event);
  }

  return {
    handleUpgrade,
    close: () => {
      for (const wss of [writers, readers]) {
        for (const client of wss.clients) client.close(1001);
        wss.close();
      }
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
