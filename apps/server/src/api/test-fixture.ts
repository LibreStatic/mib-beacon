/** A real control plane behind a real HTTP server, with an in-memory tenant engine. */
import { randomBytes, randomUUID } from 'node:crypto';
import http from 'node:http';
import {
  AuthService,
  AuthorizationService,
  ControlPlaneStore,
  OidcService,
  ServiceAccountService,
  SessionService,
  hashPassword,
  type Permission,
} from '@mibbeacon/control-plane';

import { createControlPlaneHttpHandler } from '../control-plane-http';
import { createPublicEventServer } from '../events/public-events';
import { TenantEventHub } from '../events/tenant-events';
import { deriveCsrf } from '../http/csrf';
import type { TenantEngineGateway } from './engine-gateway';
import type { ApiError } from './router';

export const ORIGIN = 'https://appliance.test';
export const PASSWORD = 'correct horse battery staple';
/** Hashing once keeps the fixture fast; every account shares the password. */
const passwordRecord = hashPassword(PASSWORD);

type Item = Record<string, unknown>;

export function fakeEngine() {
  const listeners = new Map<string, Set<(event: unknown) => void>>();
  const calls: { tenantId: string; method: string; args: readonly unknown[] }[] = [];
  const data = new Map<string, Item[]>();
  const generations = new Map<string, number>();
  const failures = new Map<string, ApiError>();
  const collection = (tenantId: string, name: string) => {
    const key = `${tenantId}|${name}`;
    if (!data.has(key)) data.set(key, []);
    return data.get(key)!;
  };
  const gateway: TenantEngineGateway = {
    async call(tenantId, method, args) {
      calls.push({ tenantId, method, args });
      const failure = failures.get(method);
      if (failure) throw failure;
      const agents = collection(tenantId, 'agents');
      if (method === 'agents.list') return agents;
      if (method === 'agents.create') {
        const agent = {
          id: randomUUID(),
          ...(args[0] as { profile: Item }).profile,
          hasCommunity: true,
        };
        agents.push(agent);
        return agent;
      }
      if (method === 'agents.update') {
        const agent = agents.find((item) => item.id === args[0])!;
        Object.assign(agent, (args[1] as { profile: Item }).profile);
        return agent;
      }
      if (method === 'agents.delete') {
        agents.splice(
          agents.findIndex((item) => item.id === args[0]),
          1,
        );
        return undefined;
      }
      if (method === 'traps.query')
        return [{ id: 'trap-1', community: 'private-community', rawPduHex: '30', version: 2 }];
      if (method === 'ops.start') return { handleId: `handle-${calls.length}` };
      return method.endsWith('.list') ? [] : undefined;
    },
    async subscribe(tenantId, listener) {
      const set = listeners.get(tenantId) ?? new Set();
      listeners.set(tenantId, set.add(listener));
      return {
        generation: generations.get(tenantId) ?? 1,
        unsubscribe: async () => void set.delete(listener),
      };
    },
    generation: (tenantId) => generations.get(tenantId) ?? 1,
  };
  return {
    gateway,
    calls,
    failures,
    generations,
    emit(tenantId: string, event: unknown) {
      for (const listener of listeners.get(tenantId) ?? []) listener(event);
    },
  };
}

export async function createApiFixture(
  options: { oidcFetch?: unknown; eventBufferedBytes?: number } = {},
) {
  const store = new ControlPlaneStore();
  const key = randomBytes(32);
  const sleep = async () => {};
  const auth = new AuthService(store, { encryptionKey: key, sleep });
  const sessions = new SessionService(store);
  const authorization = new AuthorizationService(store);
  const serviceAccounts = new ServiceAccountService(store, authorization);
  const oidc = new OidcService(store, {
    encryptionKey: key,
    sessions,
    ...(options.oidcFetch ? { fetch: options.oidcFetch as never } : {}),
  });
  const password = await passwordRecord;
  const account = (username: string, applianceAdmin = false) => {
    const identity = store.createIdentity({
      username,
      displayName: username,
      applianceAdmin,
      breakGlass: applianceAdmin,
    });
    store.setPasswordCredential({
      identityId: identity.id,
      passwordHash: password.hash,
      parameters: password.parameters,
    });
    return identity;
  };
  const acme = store.createTenant({ slug: 'acme', name: 'Acme' });
  const globex = store.createTenant({ slug: 'globex', name: 'Globex' });
  const root = account('root', true);
  const users = {
    root,
    admin: account('admin'),
    operator: account('operator'),
    viewer: account('viewer'),
    outsider: account('outsider'),
  };
  for (const [name, role] of [
    ['admin', 'tenant-admin'],
    ['operator', 'operator'],
    ['viewer', 'viewer'],
  ] as const)
    store.upsertMembership({ tenantId: acme.id, identityId: users[name].id, role });
  store.upsertMembership({
    tenantId: globex.id,
    identityId: users.outsider.id,
    role: 'tenant-admin',
  });

  const engine = fakeEngine();
  const hub = new TenantEventHub(engine.gateway, { bufferSize: 5, checkIntervalMs: 20 });
  const handler = createControlPlaneHttpHandler({
    store,
    auth,
    authorization,
    sessions,
    serviceAccounts,
    oidc,
    tenantKeyMasterKey: key,
    csrfKey: key,
    allowedOrigins: [ORIGIN],
    metricsEnabled: true,
    engineGateway: engine.gateway,
    eventHub: hub,
  });
  const events = createPublicEventServer({
    hub,
    authorize: handler.authorizeEvents,
    checkIntervalMs: 20,
    maxBufferedBytes: options.eventBufferedBytes,
  });
  const server = http.createServer((req, res) => void handler(req, res));
  server.on('upgrade', (req, socket, head) => {
    if (!events.handleUpgrade(req, socket, head)) socket.destroy();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as { port: number };
  const url = `http://127.0.0.1:${port}`;

  /** A browser session without going through the password hash. */
  const browser = (identityId: string) => {
    const { token, session } = sessions.create({ identityId });
    const csrf = deriveCsrf(key, session.id, token);
    return {
      token,
      session,
      csrf,
      headers: {
        cookie: `mib_session=${token}; mib_csrf=${csrf}`,
        origin: ORIGIN,
        'x-csrf-token': csrf,
      } as Record<string, string>,
    };
  };

  async function request(
    method: string,
    path: string,
    init: { headers?: Record<string, string>; body?: unknown } = {},
  ) {
    const response = await fetch(`${url}${path}`, {
      method,
      redirect: 'manual',
      headers: {
        ...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
        ...init.headers,
      },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
    const text = await response.text();
    return {
      status: response.status,
      headers: response.headers,
      body: (text ? JSON.parse(text) : null) as any, // eslint-disable-line @typescript-eslint/no-explicit-any
    };
  }

  const serviceToken = async (tenantId: string, scopes: Permission[]) => {
    const created = await serviceAccounts.create({
      issuerIdentityId: root.id,
      tenantId,
      name: `token-${randomUUID().slice(0, 8)}`,
      scopes,
    });
    return { ...created, headers: { authorization: `Bearer ${created.token}` } };
  };

  return {
    store,
    auth,
    sessions,
    serviceAccounts,
    oidc,
    engine,
    hub,
    handler,
    key,
    url,
    acme,
    globex,
    users,
    browser,
    request,
    serviceToken,
    close() {
      events.close();
      hub.close();
      server.closeAllConnections();
      server.close();
      store.close();
    },
  };
}
