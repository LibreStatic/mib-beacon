/** The two WebSocket endpoints against hostile frames, with a stand-in tenant worker. */
import { randomBytes } from 'node:crypto';
import http from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { AuthorizationService, ControlPlaneStore, SessionService } from '@mibbeacon/control-plane';

import { deriveCsrf } from '../http/csrf';
import type { TenantWorkerIntegration } from '../workers/integration';
import { createPublicEventServer } from './public-events';
import { createEngineSocketServer, ENGINE_SOCKET_PROTOCOL } from './socket';
import { TenantEventHub } from './tenant-events';
import { attachUpgradeHandlers } from './upgrade';

const ORIGIN = 'https://appliance.test';
const MB = 1024 * 1024;
const cleanup: (() => void)[] = [];
afterEach(() => cleanup.splice(0).forEach((close) => close()));

async function setup(options: { startWorker?: () => Promise<unknown> } = {}) {
  const store = new ControlPlaneStore();
  const key = randomBytes(32);
  const sessions = new SessionService(store);
  const tenant = store.createTenant({ slug: 'acme', name: 'Acme' });
  const user = (username: string, role: 'viewer' | 'operator') => {
    const identity = store.createIdentity({ username, displayName: username });
    store.upsertMembership({ tenantId: tenant.id, identityId: identity.id, role });
    return identity;
  };
  const viewer = user('viewer', 'viewer');
  const operator = user('operator', 'operator');
  let publish: (event: unknown) => void = () => {};
  const workers = {
    supervisor: { getWorker: () => ({ state: 'ready', generation: 1 }) },
    client: {
      call: async (_auth: unknown, _tenant: string, _call: string, [method]: [string]) => ({
        ok: true,
        value: method === 'traps.list' ? [{ version: 1, community: 'hush-hush' }] : [],
      }),
      subscribe: async (
        _auth: unknown,
        _tenant: string,
        _channel: string,
        listener: (event: unknown) => void,
      ) => {
        publish = listener;
        return { unsubscribe: async () => undefined };
      },
    },
  } as unknown as TenantWorkerIntegration;
  const engine = createEngineSocketServer({
    store,
    sessions,
    authorization: new AuthorizationService(store),
    csrfKey: key,
    allowedOrigins: [ORIGIN],
    workers,
    startWorker: options.startWorker ?? (async () => undefined),
    clientAddress: () => '192.0.2.7',
  });
  const hub = new TenantEventHub({
    call: async () => undefined,
    subscribe: async () => ({ generation: 1, unsubscribe: async () => undefined }),
    generation: () => 1,
  });
  const events = createPublicEventServer({ hub, authorize: async () => () => true });
  const server = http.createServer((_req, res) => res.end('ok'));
  attachUpgradeHandlers(server, [engine.handleUpgrade, events.handleUpgrade]);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as { port: number };
  cleanup.push(() => {
    engine.close();
    events.close();
    hub.close();
    server.closeAllConnections();
    server.close();
    store.close();
  });

  const connect = async (url: string, protocols: string[], headers: Record<string, string>) => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}${url}`, protocols, { headers });
    const messages: any[] = [];
    socket.on('message', (raw) => messages.push(JSON.parse(raw.toString())));
    socket.on('error', () => undefined);
    await new Promise((resolve, reject) => {
      socket.once('open', resolve);
      socket.once('close', reject);
    });
    cleanup.push(() => socket.terminate());
    const until = async (predicate: (message: any) => boolean) => {
      for (let attempt = 0; attempt < 300; attempt += 1) {
        const found = messages.find(predicate);
        if (found) return found;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      throw new Error(`No such message in ${JSON.stringify(messages).slice(0, 500)}`);
    };
    return { socket, messages, until };
  };
  const engineSocket = (identityId: string) => {
    const { token, session } = sessions.create({ identityId });
    const csrf = deriveCsrf(key, session.id, token);
    return connect(
      `/api/v1/tenants/${tenant.id}/engine/socket`,
      [ENGINE_SOCKET_PROTOCOL, `mibbeacon.csrf.${csrf}`],
      { origin: ORIGIN, cookie: `mib_session=${token}; mib_csrf=${csrf}` },
    );
  };
  return {
    store,
    viewer,
    operator,
    engineSocket,
    eventSocket: () => connect(`/api/v1/events?tenantId=${tenant.id}`, [], {}),
    emit: (event: unknown) => publish(event),
  };
}

const call = (id: number, method: string, args: unknown[] = []) =>
  JSON.stringify({ type: 'call', id, method, args });
const frames: (string | Buffer)[] = [
  'null',
  'true',
  '0',
  '"x"',
  '[]',
  '[null]',
  '{}',
  '{',
  '',
  '{"type":"call"}',
  '{"type":"call","id":1,"method":"__proto__"}',
  '{"type":"call","id":2,"method":"constructor","args":null}',
  '{"type":"subscribe","topics":null}',
  '{"type":"subscribe","topics":[null]}',
  `${'['.repeat(100_000)}`,
  Buffer.from([0xff, 0xfe, 0x00]),
  ...Array.from({ length: 40 }, () => randomBytes(64)),
];

describe('engine socket', () => {
  it('survives any frame and keeps answering', async () => {
    const f = await setup();
    const { socket, until } = await f.engineSocket(f.viewer.id);
    await until((message) => message.type === 'ready');
    for (const frame of frames) socket.send(frame);
    socket.send(call(9, 'agents.list'));
    expect((await until((message) => message.id === 9)).result.ok).toBe(true);
  });

  it('refuses a call it will never run before keeping it', async () => {
    // The worker never starts, so anything queued stays in memory.
    const f = await setup({ startWorker: () => new Promise(() => {}) });
    const { socket, until } = await f.engineSocket(f.viewer.id);
    socket.send(call(1, 'no.such.method', ['x'.repeat(MB)]));
    socket.send(call(2, 'agents.create', ['x'.repeat(MB)]));
    for (const id of [1, 2])
      expect((await until((message) => message.id === id)).result.error.code).toBe('PERMISSION');
  });

  it('caps the bytes waiting for the worker, and the frame of a reader', async () => {
    const f = await setup({ startWorker: () => new Promise(() => {}) });
    const operator = await f.engineSocket(f.operator.id);
    for (let id = 0; id < 5; id += 1)
      operator.socket.send(call(id, 'mibs.list', ['x'.repeat(20 * MB)]));
    expect((await operator.until((message) => message.id === 3)).result.error.code).toBe('BUSY');
    const viewer = await f.engineSocket(f.viewer.id);
    const closed = new Promise<number>((resolve) => viewer.socket.on('close', resolve));
    viewer.socket.send(call(1, 'mibs.list', ['x'.repeat(5 * MB)]));
    expect(await closed).toBe(1009);
  });

  it('masks results and events for readers, and records who called from where', async () => {
    const f = await setup();
    for (const [identity, expected] of [
      [f.viewer, '********'],
      [f.operator, 'hush-hush'],
    ] as const) {
      const { socket, until } = await f.engineSocket(identity.id);
      await until((message) => message.type === 'ready');
      socket.send(call(1, 'traps.list'));
      const result = await until((message) => message.id === 1);
      expect(result.result.value[0].community).toBe(expected);
      f.emit({ channel: 'traps', kind: 'trap', payload: { version: 1, community: 'hush-hush' } });
      const event = await until((message) => message.type === 'event');
      expect(event.event.payload.community).toBe(expected);
    }
    const operator = await f.engineSocket(f.operator.id);
    operator.socket.send(call(5, 'agents.test', ['a']));
    await operator.until((message) => message.id === 5);
    const audit = f.store.listAuditEvents().find((event) => event.action === 'engine.agents.test')!;
    expect(audit.ipAddress).toBe('192.0.2.7');
    expect(audit.requestId).toMatch(/:5$/);
  });
});

describe('event stream', () => {
  it('survives any frame and keeps answering', async () => {
    const f = await setup();
    const { socket, until } = await f.eventSocket();
    for (const frame of frames.filter((item) => item.length < 4_096)) socket.send(frame);
    socket.send(JSON.stringify({ type: 'subscribe', topics: ['traps'] }));
    expect(await until((message) => message.type === 'subscribed')).toBeDefined();
  });
});
