/** One test per finding of the authentication review; each failed before its fix. */
import { createHash } from 'node:crypto';
import net from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { PERMISSIONS } from '@mibbeacon/control-plane';

import { createApiFixture, ORIGIN, PASSWORD } from './test-fixture';

const open: { close(): void }[] = [];
afterEach(() => open.splice(0).forEach((item) => item.close()));
const fixture = async () => {
  const created = await createApiFixture();
  open.push(created);
  return created;
};
type Fixture = Awaited<ReturnType<typeof createApiFixture>>;
const match = (headers: Record<string, string>, revision: number) => ({
  ...headers,
  'if-match': String(revision),
});
const key = (headers: Record<string, string>, value: string) => ({
  ...headers,
  'idempotency-key': value,
});

/** Bytes as sent, since fetch would refuse to produce a malformed request. */
function rawRequest(url: string, payload: string | Buffer): Promise<string> {
  const { hostname, port } = new URL(url);
  return new Promise((resolve) => {
    let answer = '';
    const socket = net.connect(Number(port), hostname, () => socket.end(payload));
    socket.on('data', (chunk) => (answer += chunk));
    socket.on('close', () => resolve(answer));
    socket.on('error', () => resolve(answer));
    socket.setTimeout(2_000, () => socket.destroy());
  });
}
const upgrade = (target: string) =>
  `GET ${target} HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n` +
  'Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: AAAAAAAAAAAAAAAAAAAAAA==\r\n\r\n';
const alive = async (f: Fixture) =>
  expect((await f.request('GET', '/api/v1/health')).status).toBe(200);

describe('malformed input', () => {
  it('survives upgrade targets that are not URLs', async () => {
    const f = await fixture();
    for (const target of ['//', '//[', '///api/v1/events', 'http://[', '/%', '/api/v1/events?%'])
      await rawRequest(f.url, upgrade(target));
    await alive(f);
  });

  it('answers or drops anything thrown at the HTTP router', async () => {
    const f = await fixture();
    const root = f.browser(f.users.root.id).headers;
    let seed = 7;
    const next = (bound: number) => (seed = (seed * 48_271) % 2_147_483_647) % bound;
    const pick = <T>(items: readonly T[]) => items[next(items.length)]!;
    const paths = [
      '//',
      '/api/v1/',
      '/api/v1/users',
      '/api/v1/users/%00',
      `/api/v1/tenants/${f.acme.id}/traps?cursor=${Buffer.from('-1').toString('base64url')}`,
      `/api/v1/tenants/${f.acme.id}/operations/x?cursor=%ff`,
      '/api/v1/auth/login',
      '/api/v1/auth/oidc/callback?state=%',
      '/api/v1/admin/backups/..',
      '/metrics',
    ];
    const bodies = ['', 'null', '[]', '1', '{', '{"username":{}}', '{"__proto__":1}', '\u0000'];
    for (let round = 0; round < 250; round += 1) {
      const body = pick(bodies);
      const headers = [
        `Host: ${pick(['x', '[', 'a b', ''])}`,
        `Cookie: ${pick([root.cookie!, '%=%', 'mib_session=%E0', 'a'])}`,
        `Authorization: ${pick(['Bearer x', 'Bearer ', 'Basic y'])}`,
        `Content-Type: ${pick(['application/json', 'text/plain'])}`,
        `Content-Length: ${pick([String(Buffer.byteLength(body)), '-1', '99999'])}`,
        `X-Request-Id: ${pick(['ok', 'bad id', 'é'])}`,
      ];
      await rawRequest(
        f.url,
        `${pick(['GET', 'POST', 'PATCH', 'DELETE', 'PUT'])} ${pick(paths)} HTTP/1.1\r\n` +
          `${headers.join('\r\n')}\r\nConnection: close\r\n\r\n${body}`,
      );
    }
    await alive(f);
    const cursor = Buffer.from('-1').toString('base64url');
    expect(
      (
        await f.request('GET', `/api/v1/tenants/${f.acme.id}/traps?cursor=${cursor}`, {
          headers: root,
        })
      ).status,
    ).toBe(400);
  }, 120_000);
});

describe('membership changes', () => {
  it("do not let a tenant administrator end another person's sessions", async () => {
    const f = await fixture();
    const admin = f.browser(f.users.admin.id).headers;
    const victim = f.browser(f.users.root.id);
    const members = `/api/v1/tenants/${f.acme.id}/members`;
    await f.request('POST', members, {
      headers: key(admin, 'add'),
      body: { username: 'root', role: 'viewer' },
    });
    const path = `${members}/${f.users.root.id}`;
    let revision = 1;
    for (const body of [{}, { role: 'operator' }, { enabled: false }]) {
      const response = await f.request('PATCH', path, { headers: match(admin, revision), body });
      revision = response.body.revision;
      expect(f.sessions.validate(victim.token)).not.toBeNull();
    }
    // A change that changes nothing does not even count as one.
    expect(revision).toBe(3);
  });

  it('keep an administrator on a tenant, whoever asks', async () => {
    const f = await fixture();
    const root = f.browser(f.users.root.id).headers;
    const path = `/api/v1/tenants/${f.acme.id}/members/${f.users.admin.id}`;
    const response = await f.request('DELETE', path, { headers: match(root, 1) });
    expect(response.body.error.code).toBe('last_tenant_admin');
  });

  it('slows an administrator who probes for usernames', async () => {
    const f = await fixture();
    const admin = f.browser(f.users.admin.id).headers;
    const add = (name: string) =>
      f.request('POST', `/api/v1/tenants/${f.acme.id}/members`, {
        headers: key(admin, name),
        body: { username: name, role: 'viewer' },
      });
    for (let index = 0; index < 20; index += 1) expect((await add(`no${index}`)).status).toBe(404);
    expect((await add('outsider')).status).toBe(429);
  });
});

describe('device credentials', () => {
  const trap = {
    id: 'trap-1',
    version: 1,
    community: 'private-community',
    securityName: 'private-community',
    rawPduHex: '30 1a 02 01 01 04 07 70 72 69 76 61 74 65',
    varbinds: [{ oid: '1.3.6.1.6.3.18.1.4.0', value: 'private-community' }],
  };
  const captured = {
    id: 'p1',
    direction: 'tx',
    // SEQUENCE { version 1, community "secret", PDU }
    rawHex: '30 0d 02 01 01 04 06 73 65 63 72 65 74 a0 00',
  };

  async function withData() {
    const f = await fixture();
    const inner = f.engine.gateway.call.bind(f.engine.gateway);
    const asked: unknown[][] = [];
    f.engine.gateway.call = async (tenantId, method, args, options) => {
      asked.push([method, ...args]);
      if (method === 'traps.query') return [trap];
      if (method === 'packets.export.create') return { id: 'pcapng-masked-1', byteLength: 1 };
      if (method === 'packets.export.readChunk') return { base64: '', done: true };
      if (method === 'traps.rules.list')
        return [{ id: 'r', headers: { a: 'b' }, packet: captured }];
      return inner(tenantId, method, args, options);
    };
    return { f, asked };
  }

  it('are masked for viewers and read-only tokens, not for those who manage agents', async () => {
    const { f, asked } = await withData();
    const base = `/api/v1/tenants/${f.acme.id}`;
    const viewer = f.browser(f.users.viewer.id).headers;
    const token = await f.serviceToken(f.acme.id, [PERMISSIONS.readTenantData]);
    for (const headers of [viewer, token.headers]) {
      const traps = await f.request('GET', `${base}/traps`, { headers });
      expect(JSON.stringify(traps.body)).not.toContain('private-community');
      const rules = await f.request('GET', `${base}/trap-rules`, { headers });
      expect(rules.body.items[0].headers).toEqual({ a: '********' });
      expect(rules.body.items[0].packet.rawHex).not.toContain('73 65 63 72 65 74');
      expect(rules.body.items[0].packet.rawHex).toContain('2a 2a 2a 2a 2a 2a');
    }
    await f.request('POST', `${base}/exports/packets`, {
      headers: key(viewer, 'export'),
      body: {},
    });
    expect(asked).toContainEqual(['packets.export.create', { maskCommunities: true }]);
    // The export of someone who manages agents is not readable by guessing its id.
    const chunk = (id: string) =>
      f.request('GET', `${base}/exports/packets/${id}`, { headers: viewer });
    expect((await chunk('pcapng-1-0')).status).toBe(404);
    expect((await chunk('pcapng-masked-1')).status).toBe(200);
    const operator = f.browser(f.users.operator.id).headers;
    const full = await f.request('GET', `${base}/trap-rules`, { headers: operator });
    expect(full.body.items[0].packet.rawHex).toBe(captured.rawHex);
  });
});

describe('stored request fingerprints', () => {
  const body = { username: 'new', displayName: 'New', password: PASSWORD };
  const plain = createHash('sha256')
    .update(JSON.stringify([{}, body]))
    .digest('hex');
  const scopeOf = (f: Fixture) => `-|${f.users.root.id}|POST /api/v1/users`;
  const read = (f: Fixture, name: string, requestHash: string) =>
    f.store.claimIdempotencyKey({
      scope: scopeOf(f),
      key: name,
      requestHash,
      expiresAt: Date.now() + 60_000,
    }).state;

  it('are keyed, so the database alone does not confirm a password guess', async () => {
    const f = await fixture();
    const root = f.browser(f.users.root.id).headers;
    const created = await f.request('POST', '/api/v1/users', { headers: key(root, 'k'), body });
    expect(created.status).toBe(201);
    expect(read(f, 'k', plain)).toBe('mismatch');
    const replay = await f.request('POST', '/api/v1/users', { headers: key(root, 'k'), body });
    expect(replay.headers.get('idempotent-replayed')).toBe('true');
  });

  it('of an earlier release are rewritten and still replay', async () => {
    const first = await fixture();
    first.store.claimIdempotencyKey({
      scope: 'legacy',
      key: 'old',
      requestHash: plain,
      expiresAt: Date.now() + 60_000,
    });
    const seen: string[] = [];
    first.store.rekeyIdempotencyHashes((hash) => {
      seen.push(hash);
      return `h1:${hash}-keyed`;
    });
    expect(seen).toEqual([plain]);
    expect(
      first.store.claimIdempotencyKey({
        scope: 'legacy',
        key: 'old',
        requestHash: `h1:${plain}-keyed`,
        expiresAt: Date.now() + 60_000,
      }).state,
    ).toBe('pending');
  });
});

describe('linked sign-in accounts', () => {
  async function linked() {
    const f = await fixture();
    const provider = f.store.saveOidcProvider({
      issuer: 'https://id.test',
      clientId: 'c',
      encryptedClientSecret: null,
      config: {},
      enabled: true,
    });
    const link = f.store.linkExternalIdentity({
      providerId: provider.id,
      issuer: 'https://id.test',
      subject: 's',
      identityId: f.users.viewer.id,
    });
    return { f, provider, link };
  }

  it('need the password before linking', async () => {
    const { f, provider } = await linked();
    const viewer = f.browser(f.users.viewer.id).headers;
    const start = (body: object) =>
      f.request('POST', '/api/v1/me/external-identities', { headers: viewer, body });
    expect((await start({ providerId: provider.id })).status).toBe(400);
    const wrong = await start({ providerId: provider.id, password: 'wrong password value' });
    expect(wrong.body.error.code).toBe('invalid_password');
  });

  it('can be listed and removed by an appliance administrator only', async () => {
    const { f, link } = await linked();
    const root = f.browser(f.users.root.id).headers;
    const victim = f.browser(f.users.viewer.id);
    const path = `/api/v1/users/${f.users.viewer.id}/external-identities`;
    const admin = f.browser(f.users.admin.id).headers;
    expect((await f.request('GET', path, { headers: admin })).status).toBe(403);
    expect((await f.request('GET', path, { headers: root })).body.items).toHaveLength(1);
    expect((await f.request('DELETE', `${path}/${link.id}`, { headers: root })).status).toBe(204);
    expect(f.store.listExternalIdentities(f.users.viewer.id)).toEqual([]);
    expect(f.sessions.validate(victim.token)).toBeNull();
  });

  it('can be removed together with a password reset', async () => {
    const { f } = await linked();
    const root = f.browser(f.users.root.id).headers;
    const reset = await f.request('POST', `/api/v1/users/${f.users.viewer.id}/password`, {
      headers: root,
      body: { password: 'another long password', removeExternalIdentities: true },
    });
    expect(reset.status).toBe(204);
    expect(f.store.listExternalIdentities(f.users.viewer.id)).toEqual([]);
  });
});

describe('arbitrary actions', () => {
  it('are turned on by an appliance administrator, and off by anyone with settings', async () => {
    const f = await fixture();
    const path = `/api/v1/tenants/${f.acme.id}/automation/settings`;
    const patch = async (user: string, body: object) =>
      (await f.request('PATCH', path, { headers: f.browser(user).headers, body })).status;
    for (const body of [{ commandActionsEnabled: true }, { shellActionsEnabled: true }]) {
      expect(await patch(f.users.operator.id, body)).toBe(403);
      expect(await patch(f.users.admin.id, body)).toBe(403);
      expect(await patch(f.users.root.id, body)).not.toBe(403);
    }
    expect(await patch(f.users.operator.id, { shellActionsEnabled: false })).not.toBe(403);
  });
});

describe('service tokens', () => {
  it('serves a burst of valid requests and limits bad tokens with 429', async () => {
    const f = await fixture();
    const token = await f.serviceToken(f.acme.id, [PERMISSIONS.readTenantData]);
    const path = `/api/v1/tenants/${f.acme.id}/agents`;
    const get = async (headers: Record<string, string>) =>
      (await f.request('GET', path, { headers })).status;
    const burst = await Promise.all(Array.from({ length: 40 }, () => get(token.headers)));
    expect(new Set(burst)).toEqual(new Set([200]));
    const bad = { authorization: `Bearer mib_sa_${'A'.repeat(43)}` };
    const rejected = await Promise.all(Array.from({ length: 30 }, () => get(bad)));
    expect(rejected.filter((status) => status === 401)).toHaveLength(20);
    expect(rejected.filter((status) => status === 429)).toHaveLength(10);
    // A token that already worked is not locked out by its neighbours.
    expect(await get(token.headers)).toBe(200);
    f.store.revokeServiceAccount(token.account.id);
    expect(await get(token.headers)).toBe(429);
    expect(f.store.listAuditEvents().some((event) => event.action === 'auth.bearer')).toBe(true);
  }, 60_000);

  it('keeps the expiry when rotated', async () => {
    const f = await fixture();
    const expiresAt = Date.now() + 3_600_000;
    const created = await f.serviceAccounts.create({
      issuerIdentityId: f.users.root.id,
      tenantId: f.acme.id,
      name: 'expiring',
      scopes: [PERMISSIONS.readTenantData],
      expiresAt,
    });
    const rotated = await f.serviceAccounts.rotate({
      issuerIdentityId: f.users.root.id,
      accountId: created.account.id,
    });
    expect(rotated.account.expiresAt).toBe(expiresAt);
  });

  it('lets Prometheus read the metrics with that scope only', async () => {
    const f = await fixture();
    const token = await f.serviceToken(f.acme.id, [PERMISSIONS.readMetrics]);
    const metrics = (headers: Record<string, string>) => fetch(`${f.url}/metrics`, { headers });
    const ok = await metrics(token.headers);
    expect(ok.status).toBe(200);
    expect(await ok.text()).toContain('mibbeacon_appliance_ready');
    const other = await f.serviceToken(f.acme.id, [PERMISSIONS.readTenantData]);
    expect((await metrics(other.headers)).status).toBe(403);
    const agents = await f.request('GET', `/api/v1/tenants/${f.acme.id}/agents`, {
      headers: token.headers,
    });
    expect(agents.status).toBe(403);
    await expect(
      f.serviceAccounts.create({
        issuerIdentityId: f.users.admin.id,
        tenantId: f.acme.id,
        name: 'broad',
        scopes: [PERMISSIONS.readMetrics],
      }),
    ).rejects.toThrow(/exceed/);
  });
});

describe('sign-in audit', () => {
  it('records the request ID of sign-ins and sign-outs', async () => {
    const f = await fixture();
    const login = await fetch(`${f.url}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-request-id': 'sign-in-1' },
      body: JSON.stringify({ username: 'viewer', password: PASSWORD }),
    });
    expect(login.status).toBe(200);
    const session = f.browser(f.users.viewer.id);
    await fetch(`${f.url}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { ...session.headers, origin: ORIGIN, 'x-request-id': 'sign-out-1' },
    });
    const events = f.store.listAuditEvents();
    expect(events.find((event) => event.action === 'auth.login')?.requestId).toBe('sign-in-1');
    const logout = events.find((event) => event.action === 'auth.logout');
    expect(logout?.requestId).toBe('sign-out-1');
    expect(logout?.ipAddress).toBeTruthy();
  });
});
