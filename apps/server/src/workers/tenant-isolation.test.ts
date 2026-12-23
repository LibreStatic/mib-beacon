/**
 * Three tenants with identically named resources, run concurrently through the public API
 * on the in-process worker runtime (plan 14 task 6.4). It proves isolation of data, keys,
 * events, crashes, and exports at the application layer. Process, mount, and filesystem
 * isolation is a property of the container runtime, which this runtime does not provide.
 */
import { createSocket } from 'node:dgram';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import {
  AuthService,
  AuthorizationService,
  ControlPlaneStore,
  PERMISSIONS,
  ServiceAccountService,
  SessionService,
  createTenantKeyEnvelope,
} from '@mibbeacon/control-plane';

import { createTenantEngineGateway } from '../api/engine-gateway';
import { createControlPlaneHttpHandler } from '../control-plane-http';
import { createPublicEventServer } from '../events/public-events';
import { TenantEventHub } from '../events/tenant-events';
import { createApplianceRuntime } from '../operations/runtime';
import { localTenantDirectory } from './local-tenant-integration';

const SLUGS = ['alpha', 'beta', 'gamma'] as const;
const ORIGIN = 'https://appliance.test';

interface Tenant {
  slug: string;
  id: string;
  canary: string;
  token: string;
  port: number;
  agentId: string;
  ruleId: string;
  events: unknown[];
  socket?: WebSocket;
}

let dataDir: string;
let store: ControlPlaneStore;
let url: string;
let tenants: Tenant[];
const closers: (() => unknown)[] = [];
let workers: Awaited<ReturnType<Awaited<ReturnType<typeof createApplianceRuntime>>['createWorkers']>>;

const freeUdpPort = () =>
  new Promise<number>((resolve) => {
    const socket = createSocket('udp4');
    socket.bind(0, '127.0.0.1', () => {
      const { port } = socket.address();
      socket.close(() => resolve(port));
    });
  });

async function api(tenant: Tenant, method: string, route: string, body?: unknown, extra = {}) {
  const response = await fetch(`${url}/api/v1/tenants${route}`, {
    method,
    headers: {
      authorization: `Bearer ${tenant.token}`,
      'idempotency-key': randomBytes(12).toString('hex'),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...extra,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return {
    status: response.status,
    text,
    body: (text ? JSON.parse(text) : null) as any,  };
}
const own = (tenant: Tenant, method: string, route: string, body?: unknown, extra = {}) =>
  api(tenant, method, `/${tenant.id}${route}`, body, extra);

async function until(check: () => Promise<boolean> | boolean, label: string) {
  const deadline = Date.now() + 30_000;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error(`Timed out: ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

/** Every other tenant's canary must be absent from what this tenant can see. */
function expectOnlyOwn(tenant: Tenant, seen: string) {
  for (const other of tenants)
    if (other !== tenant) {
      expect(seen).not.toContain(other.canary);
      expect(seen).not.toContain(other.id);
    }
}

beforeAll(async () => {
  dataDir = await mkdtemp(path.join(os.tmpdir(), 'mib-isolation-'));
  const masterKey = randomBytes(32);
  store = new ControlPlaneStore(path.join(dataDir, 'control.db'));
  const runtime = await createApplianceRuntime({}, dataDir);
  workers = await runtime.createWorkers(store, masterKey);
  const start = (tenantId: string) => workers.start(runtime.specFor(tenantId, 0));
  const authorization = new AuthorizationService(store);
  const serviceAccounts = new ServiceAccountService(store, authorization);
  const root = store.createIdentity({
    username: 'root',
    displayName: 'root',
    applianceAdmin: true,
  });
  const gateway = createTenantEngineGateway(workers, start);
  const hub = new TenantEventHub(gateway);
  const handler = createControlPlaneHttpHandler({
    store,
    auth: new AuthService(store, { encryptionKey: masterKey }),
    authorization,
    sessions: new SessionService(store),
    serviceAccounts,
    tenantKeyMasterKey: masterKey,
    csrfKey: masterKey,
    allowedOrigins: [ORIGIN],
    engineGateway: gateway,
    eventHub: hub,
  });
  const events = createPublicEventServer({ hub, authorize: handler.authorizeEvents });
  const server = http.createServer((req, res) => void handler(req, res));
  server.on('upgrade', (req, socket, head) => {
    if (!events.handleUpgrade(req, socket, head)) socket.destroy();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  closers.push(
    () => events.close(),
    () => hub.close(),
    () => {
      server.closeAllConnections();
      server.close();
    },
  );

  tenants = [];
  for (const slug of SLUGS) {
    const id = store.createTenant({ slug, name: slug }).id;
    store.setTenantKeyEnvelope({
      tenantId: id,
      keyVersion: 1,
      encryptedKey: createTenantKeyEnvelope(id, masterKey).envelope,
    });
    const { token } = await serviceAccounts.create({
      issuerIdentityId: root.id,
      tenantId: id,
      name: 'stress',
      scopes: [
        PERMISSIONS.readTenantData,
        PERMISSIONS.manageAgents,
        PERMISSIONS.manageRules,
        PERMISSIONS.manageTenantSettings,
        PERMISSIONS.runActions,
      ],
    });
    tenants.push({
      slug,
      id,
      token,
      canary: `canary-${slug}-${randomBytes(6).toString('hex')}`,
      port: await freeUdpPort(),
      agentId: '',
      ruleId: '',
      events: [],
    });
  }
}, 120_000);

afterAll(async () => {
  for (const tenant of tenants ?? []) tenant.socket?.terminate();
  for (const close of closers.splice(0)) await close();
  await workers?.shutdown();
  store?.close();
  await rm(dataDir, { recursive: true, force: true });
}, 120_000);

describe('three tenants with identically named resources', () => {
  it('creates, traps, and streams concurrently without crossing', async () => {
    await Promise.all(
      tenants.map(async (tenant) => {
        const agent = await own(tenant, 'POST', '/agents', {
          profile: { name: 'core-switch', host: '127.0.0.1', version: 'v2c' },
          secrets: { community: `community-${tenant.canary}` },
        });
        expect(agent.status).toBe(201);
        tenant.agentId = agent.body.id;
        const rule = await own(tenant, 'POST', '/trap-rules', {
          name: 'critical',
          enabled: true,
          priority: 10,
          condition: { varbindSubstrings: [tenant.canary] },
          actions: { severity: 'critical' },
        });
        expect(rule.status, rule.text).toBe(201);
        tenant.ruleId = rule.body.id;

        const socket = new WebSocket(
          `${url.replace('http', 'ws')}/api/v1/events?tenantId=${tenant.id}`,
          ['mibbeacon.events.v1'],
          { headers: { authorization: `Bearer ${tenant.token}` } },
        );
        tenant.socket = socket;
        const subscribed = new Promise<void>((resolve, reject) => {
          socket.on('error', reject);
          socket.on('message', (raw) => {
            const message = JSON.parse(raw.toString()) as { type: string; event?: unknown };
            if (message.type === 'subscribed') resolve();
            if (message.event) tenant.events.push(message.event);
          });
        });
        await new Promise((resolve) => socket.once('open', resolve));
        socket.send(JSON.stringify({ type: 'subscribe', topics: ['traps', 'operations'] }));
        await subscribed;

        const receiver = await own(tenant, 'POST', '/trap-receiver', {
          port: tenant.port,
          communities: [`community-${tenant.canary}`],
        });
        expect(receiver.status, receiver.text).toBeLessThan(300);
      }),
    );

    await Promise.all(
      tenants.flatMap((tenant) =>
        Array.from({ length: 5 }, () =>
          own(tenant, 'POST', '/traps/send', {
            agentId: tenant.agentId,
            kind: 'trap',
            trapOid: '1.3.6.1.4.1.8072.9999',
            port: tenant.port,
            varbinds: [{ oid: '1.3.6.1.4.1.8072.9999.1', type: 'OctetString', value: tenant.canary }],
          }).then((sent) => expect(sent.status, sent.text).toBeLessThan(300)),
        ),
      ),
    );

    for (const tenant of tenants) {
      await until(
        async () => (await own(tenant, 'GET', '/traps?limit=200')).body.items.length === 5,
        `traps of ${tenant.slug}`,
      );
      const traps = await own(tenant, 'GET', '/traps?limit=200');
      expect(traps.text).toContain(tenant.canary);
      expectOnlyOwn(tenant, traps.text);
      await until(() => tenant.events.length > 0, `events of ${tenant.slug}`);
      expect(tenant.events.every((event) => (event as { tenantId: string }).tenantId === tenant.id))
        .toBe(true);
      expectOnlyOwn(tenant, JSON.stringify(tenant.events));
      for (const route of ['/agents', '/trap-rules']) {
        const list = await own(tenant, 'GET', route);
        expect(list.body.items).toHaveLength(1);
        expectOnlyOwn(tenant, list.text);
      }
    }
  }, 120_000);

  it('refuses hostile requests that name another tenant', async () => {
    const [alpha, beta] = tenants as [Tenant, Tenant, Tenant];
    for (const route of ['/agents', '/traps', '/trap-rules', '/audit'])
      expect((await api(alpha, 'GET', `/${beta.id}${route}`)).status).toBeGreaterThanOrEqual(403);
    expect((await own(alpha, 'GET', `/agents/${beta.agentId}`)).status).toBe(404);
    expect((await own(alpha, 'POST', `/agents/${beta.agentId}/test`, {})).status).toBeGreaterThanOrEqual(
      400,
    );
    for (const route of [`/agents/${beta.agentId}`, `/trap-rules/${beta.ruleId}`])
      expect((await own(alpha, 'DELETE', route, undefined, { 'if-match': '"x"' })).status).toBe(404);
    // Arbitrary command execution is not granted by any tenant scope.
    const shell = await own(alpha, 'POST', '/trap-rules', {
      name: 'exfiltrate',
      enabled: true,
      condition: {},
      actions: {
        version: 2,
        actions: [
          { id: 'x', kind: 'shell', scriptId: `cat ../${beta.id}/credentials.json`, arguments: {} },
        ],
      },
    });
    expect(shell.status).toBe(403);

    const refused = await new Promise<number>((resolve) => {
      const socket = new WebSocket(
        `${url.replace('http', 'ws')}/api/v1/events?tenantId=${beta.id}`,
        ['mibbeacon.events.v1'],
        { headers: { authorization: `Bearer ${alpha.token}` } },
      );
      socket.on('open', () => resolve(101));
      socket.on('unexpected-response', (_request, response) => resolve(response.statusCode ?? 0));
      socket.on('error', () => resolve(0));
    });
    expect(refused).not.toBe(101);
    const after = await own(beta, 'GET', '/agents');
    expect(after.body.items.map((agent: { id: string }) => agent.id)).toEqual([beta.agentId]);
  }, 60_000);

  it('keeps the other tenants serving when one worker crashes, and restores only its data', async () => {
    const [alpha, ...others] = tenants as [Tenant, Tenant, Tenant];
    await workers.supervisor.reportCrash(alpha.id, 'isolation test');
    for (const tenant of others) {
      const agents = await own(tenant, 'GET', '/agents');
      expect(agents.status).toBe(200);
      expectOnlyOwn(tenant, agents.text);
    }
    await until(async () => (await own(alpha, 'GET', '/agents')).status === 200, 'alpha restart');
    const agents = await own(alpha, 'GET', '/agents');
    expect(agents.body.items.map((agent: { id: string }) => agent.id)).toEqual([alpha.agentId]);
    expectOnlyOwn(alpha, agents.text);
  }, 60_000);

  it('exports only its own data and keeps files and keys apart on disk', async () => {
    const artifacts = await Promise.all(
      tenants.map(async (tenant) => {
        const snapshot = await own(tenant, 'POST', '/snapshots', {
          name: 'baseline',
          agentName: 'core-switch',
          baseOid: '1.3.6.1',
          results: [{ oid: '1.3.6.1.1', type: 'OctetString', value: tenant.canary }],
        });
        expect(snapshot.status, snapshot.text).toBeLessThan(300);
        const packets = await own(tenant, 'POST', '/exports/packets', {});
        expect(packets.status, packets.text).toBeLessThan(300);
        return { tenant, snapshotId: snapshot.body.id as string, packetId: packets.body.id as string };
      }),
    );
    for (const { tenant, snapshotId, packetId } of artifacts) {
      const snapshot = await own(tenant, 'GET', `/snapshots/${snapshotId}`);
      expect(snapshot.text).toContain(tenant.canary);
      expectOnlyOwn(tenant, snapshot.text);
      const chunk = await own(tenant, 'GET', `/exports/packets/${packetId}`);
      expect(chunk.status, chunk.text).toBe(200);
      expectOnlyOwn(tenant, Buffer.from(chunk.body.base64, 'base64').toString('latin1'));
      for (const other of artifacts)
        if (other.tenant !== tenant) {
          expect((await own(tenant, 'GET', `/snapshots/${other.snapshotId}`)).status).toBe(404);
          expect(
            (await own(tenant, 'GET', `/exports/packets/${other.packetId}`)).status,
          ).toBeGreaterThanOrEqual(400);
        }
    }

    const envelopes = tenants.map((tenant) => store.getTenantKeyEnvelope(tenant.id)!.encryptedKey);
    expect(new Set(envelopes).size).toBe(tenants.length);
    for (const tenant of tenants) {
      const directory = localTenantDirectory(dataDir, tenant.id, 0);
      let contents = '';
      for (const entry of await readdir(directory, { recursive: true, withFileTypes: true }))
        if (entry.isFile())
          contents += (await readFile(path.join(entry.parentPath, entry.name))).toString('latin1');
      // Its own data is there, its credential is encrypted, and nobody else's is.
      expect(contents).toContain(tenant.canary);
      expect(contents).not.toContain(`community-${tenant.canary}` + '"');
      expectOnlyOwn(tenant, contents);
    }
  }, 60_000);
});
