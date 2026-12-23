import { WebSocket } from 'ws';
import { afterEach, describe, expect, it } from 'vitest';
import { PERMISSIONS } from '@mibbeacon/control-plane';

import { createFakeIssuer } from '../../../../packages/control-plane/src/fake-issuer';
import { totpCode } from '../../../../packages/control-plane/src/totp';
import { ApiError } from './router';
import { ORIGIN, PASSWORD, createApiFixture } from './test-fixture';

type Fixture = Awaited<ReturnType<typeof createApiFixture>>;
const open: Fixture[] = [];
const fixture = async (options?: Parameters<typeof createApiFixture>[0]) => {
  const f = await createApiFixture(options);
  open.push(f);
  return f;
};
afterEach(() => open.splice(0).forEach((f) => f.close()));

const key = (headers: Record<string, string>, value: string) => ({
  ...headers,
  'idempotency-key': value,
});
const match = (headers: Record<string, string>, revision: unknown) => ({
  ...headers,
  'if-match': `"${String(revision)}"`,
});

describe('accounts and memberships', () => {
  it('creates an account once per idempotency key and gives it a role', async () => {
    const f = await fixture();
    const root = f.browser(f.users.root.id).headers;
    const body = { username: 'New.Person', displayName: 'New', password: PASSWORD };
    const created = await f.request('POST', '/api/v1/users', { headers: key(root, 'u1'), body });
    expect(created.status).toBe(201);
    expect(created.headers.get('etag')).toBe(`"${created.body.revision}"`);
    const replayed = await f.request('POST', '/api/v1/users', { headers: key(root, 'u1'), body });
    expect(replayed.body).toEqual(created.body);
    expect(replayed.headers.get('idempotent-replayed')).toBe('true');
    const reused = await f.request('POST', '/api/v1/users', {
      headers: key(root, 'u1'),
      body: { ...body, username: 'other' },
    });
    expect(reused.body.error.code).toBe('idempotency_mismatch');
    expect(
      (await f.request('POST', '/api/v1/users', { headers: root, body })).body.error.code,
    ).toBe('idempotency_key_required');
    expect(
      (await f.request('POST', '/api/v1/users', { headers: key(root, 'u2'), body })).status,
    ).toBe(409);
    expect(
      (
        await f.request('POST', '/api/v1/users', {
          headers: key(root, 'u3'),
          body: { ...body, username: 'weak', password: 'short' },
        })
      ).body.error.code,
    ).toBe('weak_password');

    const admin = f.browser(f.users.admin.id).headers;
    const members = `/api/v1/tenants/${f.acme.id}/members`;
    const added = await f.request('POST', members, {
      headers: key(admin, 'm1'),
      body: { username: 'new.person', role: 'viewer' },
    });
    expect(added.status).toBe(201);
    // Appliance administration can never be granted through a membership.
    expect(
      (
        await f.request('POST', members, {
          headers: key(admin, 'm2'),
          body: { username: 'outsider', role: 'appliance-admin' },
        })
      ).status,
    ).toBe(400);
  });

  it('guards member changes with revisions and keeps a tenant admin', async () => {
    const f = await fixture();
    const admin = f.browser(f.users.admin.id);
    const viewer = f.browser(f.users.viewer.id);
    const path = `/api/v1/tenants/${f.acme.id}/members/${f.users.viewer.id}`;
    const patch = (headers: Record<string, string>) =>
      f.request('PATCH', path, { headers, body: { role: 'operator' } });
    expect((await patch(admin.headers)).status).toBe(428);
    const stale = await patch(match(admin.headers, 99));
    expect(stale.status).toBe(409);
    expect(stale.body.error.details.current.role).toBe('viewer');
    const changed = await patch(match(admin.headers, stale.body.error.details.current.revision));
    expect(changed.body.role).toBe('operator');
    // Permissions are read per request: the session stays and the new role applies at once.
    expect(f.sessions.validate(viewer.token)).not.toBeNull();

    const self = `/api/v1/tenants/${f.acme.id}/members/${f.users.admin.id}`;
    const removed = await f.request('DELETE', self, { headers: match(admin.headers, 1) });
    expect(removed.body.error.code).toBe('last_tenant_admin');
  });

  it('never removes the last or the break-glass appliance administrator', async () => {
    const f = await fixture();
    const root = f.browser(f.users.root.id).headers;
    const path = `/api/v1/users/${f.users.root.id}`;
    for (const body of [{ enabled: false }, { applianceAdmin: false }]) {
      const response = await f.request('PATCH', path, { headers: match(root, 1), body });
      expect(response.body.error.code).toBe('break_glass');
    }
    const second = await f.request('POST', '/api/v1/users', {
      headers: key(root, 's'),
      body: { username: 'second', displayName: 'S', password: PASSWORD, applianceAdmin: true },
    });
    const transfer = (confirmation: string) =>
      f.request('POST', `${path}/break-glass-transfer`, {
        headers: root,
        body: { replacementUserId: second.body.id, confirmation },
      });
    expect((await transfer('wrong')).status).toBe(409);
    expect((await transfer('second')).body.enabled).toBe(false);
    // The protection moved to the replacement.
    expect(() => f.store.updateIdentity(second.body.id, { enabled: false })).toThrow(
      /break-glass/i,
    );
    // An ordinary administrator that is the only one left is protected too.
    const solo = f.store.createIdentity({
      username: 'x',
      displayName: 'x',
      applianceAdmin: true,
    });
    f.store.updateIdentity(solo.id, { enabled: false });
  });

  it('revokes access for a disabled tenant and a disabled account', async () => {
    const f = await fixture();
    const root = f.browser(f.users.root.id).headers;
    const operator = f.browser(f.users.operator.id);
    const token = await f.serviceToken(f.acme.id, [PERMISSIONS.readTenantData]);
    const agents = `/api/v1/tenants/${f.acme.id}/agents`;
    await f.request('PATCH', `/api/v1/admin/tenants/${f.acme.id}`, {
      headers: match(root, 1),
      body: { enabled: false },
    });
    expect((await f.request('GET', agents, { headers: operator.headers })).status).toBe(404);
    expect((await f.request('GET', agents, { headers: token.headers })).status).toBe(401);
    await f.request('PATCH', `/api/v1/users/${f.users.operator.id}`, {
      headers: match(root, 1),
      body: { enabled: false },
    });
    expect((await f.request('GET', '/api/v1/me', { headers: operator.headers })).status).toBe(401);
  });
});

describe('credentials', () => {
  it('shows a token once, stores only hashes, and isolates tenants', async () => {
    const f = await fixture();
    const admin = f.browser(f.users.admin.id);
    const base = `/api/v1/tenants/${f.acme.id}/service-accounts`;
    const request = {
      headers: key(admin.headers, 'sa'),
      body: { name: 'ci', scopes: ['tenant.data.read'] },
    };
    const created = await f.request('POST', base, request);
    const token = created.body.token as string;
    expect(token).toMatch(/^mib_sa_/);
    const replay = await f.request('POST', base, request);
    expect(replay.body.token).toBeNull();
    const stored = f.store.getServiceAccount(created.body.serviceAccount.id)!;
    expect(stored.tokenHash).toMatch(/^\$argon2id\$/);
    const database = JSON.stringify([
      f.store.listServiceAccounts(),
      f.store.listAuditEvents(),
      f.store.listActiveSessions(),
    ]);
    expect(database).not.toContain(token);
    expect(database).not.toContain(admin.token);
    expect(
      (await f.request('GET', base, { headers: admin.headers })).body.items[0],
    ).not.toHaveProperty('tokenHash');
    for (const scope of ['tenant.members.manage', 'tenant.actions.arbitrary'])
      expect(
        (
          await f.request('POST', base, {
            headers: key(admin.headers, scope),
            body: { name: 'broad', scopes: [scope] },
          })
        ).status,
      ).toBe(400);

    // Another tenant's administrator cannot reach it, even by its identifier.
    const outsider = f.browser(f.users.outsider.id).headers;
    const foreign = `/api/v1/tenants/${f.globex.id}/service-accounts/${stored.id}`;
    expect((await f.request('DELETE', foreign, { headers: outsider })).status).toBe(404);
    const bearer = { authorization: `Bearer ${token}` };
    const read = (tenant: string) =>
      f.request('GET', `/api/v1/tenants/${tenant}/agents`, { headers: bearer });
    expect((await read(f.acme.id)).status).toBe(200);
    expect((await read(f.globex.id)).status).toBe(404);
    expect(
      (
        await f.request('GET', `/api/v1/tenants/${f.acme.id}/agents?access_token=${token}`, {
          headers: bearer,
        })
      ).status,
    ).toBe(400);

    const rotated = await f.request('POST', `${base}/${stored.id}/rotate`, {
      headers: key(admin.headers, 'rotate'),
      body: {},
    });
    expect((await read(f.acme.id)).status).toBe(401);
    expect(rotated.body.token).not.toBe(token);
    // An appliance administrator needs no membership to issue a token.
    expect(
      (
        await f.request('POST', base, {
          headers: key(f.browser(f.users.root.id).headers, 'root'),
          body: { name: 'by-root', scopes: ['tenant.actions.run'] },
        })
      ).status,
    ).toBe(201);
  });

  it('enrols TOTP, revokes other sessions, and rate limits re-authentication', async () => {
    const f = await fixture();
    const other = f.browser(f.users.viewer.id);
    let current = f.browser(f.users.viewer.id);
    const bare = await f.request('POST', '/api/v1/me/totp', { headers: current.headers, body: {} });
    expect(bare.status).toBe(400);
    const begin = await f.request('POST', '/api/v1/me/totp', {
      headers: current.headers,
      body: { currentPassword: PASSWORD },
    });
    const confirmed = await f.request('POST', '/api/v1/me/totp/confirm', {
      headers: current.headers,
      body: { code: totpCode(begin.body.secret) },
    });
    expect(confirmed.body.recoveryCodes).toHaveLength(10);
    expect(f.sessions.validate(other.token)).toBeNull();
    // The enrolling session was rotated too.
    expect(f.sessions.validate(current.token)).toBeNull();
    expect(confirmed.headers.getSetCookie().join()).toContain('mib_session=');

    current = f.browser(f.users.viewer.id);
    const disable = (password: string) =>
      f.request('POST', '/api/v1/me/totp/disable', {
        headers: current.headers,
        body: { password },
      });
    expect((await disable('not the password')).body.error.code).toBe('invalid_password');
    const statuses = [];
    for (let attempt = 0; attempt < 8; attempt += 1)
      statuses.push((await disable('not the password')).status);
    expect(statuses).toContain(429);
    expect(f.auth.totpStatus(f.users.viewer.id).enabled).toBe(true);
    const root = f.browser(f.users.root.id).headers;
    expect(
      (await f.request('DELETE', `/api/v1/users/${f.users.viewer.id}/totp`, { headers: root }))
        .status,
    ).toBe(204);
    expect(f.auth.totpStatus(f.users.viewer.id).enabled).toBe(false);
  });

  it('changes a password only with the current one and lists and ends sessions', async () => {
    const f = await fixture();
    const elsewhere = f.browser(f.users.operator.id);
    const here = f.browser(f.users.operator.id);
    const sessions = await f.request('GET', '/api/v1/me/sessions?limit=1', {
      headers: here.headers,
    });
    expect(sessions.body.items).toHaveLength(1);
    expect(sessions.body.nextCursor).toBeTruthy();
    const change = await f.request('POST', '/api/v1/me/password', {
      headers: here.headers,
      body: { currentPassword: PASSWORD, newPassword: 'another long passphrase' },
    });
    expect(change.status).toBe(204);
    expect(f.sessions.validate(elsewhere.token)).toBeNull();
    const audit = await f.request('GET', '/api/v1/audit?limit=1', {
      headers: f.browser(f.users.root.id).headers,
    });
    expect(audit.body.items).toHaveLength(1);
    const next = await f.request('GET', `/api/v1/audit?limit=1&cursor=${audit.body.nextCursor}`, {
      headers: f.browser(f.users.root.id).headers,
    });
    expect(next.body.items[0].id).not.toBe(audit.body.items[0].id);
    expect(JSON.stringify([audit.body, next.body])).not.toContain('passphrase');
  });
});

describe('sign-in providers over HTTP', () => {
  it('configures a provider and signs a browser in through it', async () => {
    const issuer = createFakeIssuer();
    const f = await fixture({ oidcFetch: issuer.fetch });
    const root = f.browser(f.users.root.id).headers;
    const settings = {
      name: 'Corp',
      issuer: issuer.issuer,
      clientId: issuer.clientId,
      redirectUri: `${ORIGIN}/api/v1/auth/oidc/callback`,
      scopes: [],
      groupsClaim: 'groups',
      grants: [{ group: 'ops', tenantId: f.acme.id, role: 'viewer' }],
    };
    const created = await f.request('POST', '/api/v1/oidc-providers', {
      headers: key(root, 'p'),
      body: { settings, clientSecret: 'very-secret-value' },
    });
    expect(created.status).toBe(201);
    const path = `/api/v1/oidc-providers/${created.body.id}`;
    const early = await f.request('POST', `${path}/activate`, {
      headers: match(root, created.body.revision),
      body: {},
    });
    expect(early.body.error.code).toBe('not_tested');
    const tested = await f.request('POST', `${path}/test`, { headers: root, body: {} });
    const active = await f.request('POST', `${path}/activate`, {
      headers: match(root, tested.body.revision),
      body: {},
    });
    expect(active.body.confirmed.name).toBe('Corp');
    expect(JSON.stringify([created.body, active.body])).not.toContain('very-secret-value');
    expect((await f.request('GET', '/api/v1/auth/oidc/providers')).body.items).toHaveLength(1);

    const start = await f.request('GET', `/api/v1/auth/oidc/start?providerId=${created.body.id}`);
    expect(start.status).toBe(302);
    const stateCookie = start.headers.getSetCookie()[0]!;
    expect(stateCookie).toContain('HttpOnly');
    const query = issuer.authorize(start.headers.get('location')!, { sub: 'u1', groups: ['ops'] });
    const stolen = await f.request('GET', `/api/v1/auth/oidc/callback?${query}`);
    expect(stolen.headers.get('location')).toBe('/?signin_error=invalid_state');

    const again = await f.request('GET', `/api/v1/auth/oidc/start?providerId=${created.body.id}`);
    const ok = issuer.authorize(again.headers.get('location')!, { sub: 'u1', groups: ['ops'] });
    const done = await f.request('GET', `/api/v1/auth/oidc/callback?${ok}`, {
      headers: { cookie: again.headers.getSetCookie()[0]!.split(';')[0]! },
    });
    expect(done.headers.get('location')).toBe('/');
    const cookie = done.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ');
    const me = await f.request('GET', '/api/v1/me', { headers: { cookie } });
    expect(me.body.tenants.map((tenant: { slug: string }) => tenant.slug)).toEqual(['acme']);

    const statuses = [];
    for (let attempt = 0; attempt < 35; attempt += 1)
      statuses.push(
        (await f.request('GET', `/api/v1/auth/oidc/start?providerId=${created.body.id}`)).status,
      );
    expect(statuses).toContain(429);
  }, 60_000);
});

describe('tenant resources', () => {
  it('pages, revisions, and redacts engine resources', async () => {
    const f = await fixture();
    const operator = f.browser(f.users.operator.id).headers;
    const base = `/api/v1/tenants/${f.acme.id}`;
    for (const name of ['a', 'b', 'c'])
      await f.request('POST', `${base}/agents`, {
        headers: key(operator, name),
        body: { profile: { name, host: '192.0.2.1' } },
      });
    const first = await f.request('GET', `${base}/agents?limit=2`, { headers: operator });
    const second = await f.request(
      'GET',
      `${base}/agents?limit=2&cursor=${first.body.nextCursor}`,
      {
        headers: operator,
      },
    );
    expect([first.body.items.length, second.body.items.length, second.body.nextCursor]).toEqual([
      2,
      1,
      null,
    ]);
    const agent = first.body.items[0];
    const patch = () =>
      f.request('PATCH', `${base}/agents/${agent.id}`, {
        headers: match(operator, agent.revision),
        body: { profile: { name: 'renamed' } },
      });
    const [left, right] = await Promise.all([patch(), patch()]);
    expect([left.status, right.status].sort()).toEqual([200, 409]);
    const traps = await f.request('GET', `${base}/traps`, { headers: operator });
    expect(JSON.stringify(traps.body)).not.toContain('private-community');
    expect((await f.request('GET', `${base}/traps?limit=500`, { headers: operator })).status).toBe(
      400,
    );
    // Only an appliance administrator may enable code execution.
    const rule = {
      headers: key(operator, 'rule'),
      body: { name: 'r', actions: [{ kind: 'shell' }] },
    };
    expect((await f.request('POST', `${base}/trap-rules`, rule)).status).toBe(403);
    expect(
      (
        await f.request('POST', `${base}/trap-rules`, {
          ...rule,
          headers: key(f.browser(f.users.root.id).headers, 'rule'),
        })
      ).status,
    ).toBeLessThan(300);
  });

  it('tracks operations, replays starts, cancels, and reports uncertainty', async () => {
    const f = await fixture();
    const operator = f.browser(f.users.operator.id).headers;
    const base = `/api/v1/tenants/${f.acme.id}/operations`;
    const start = (name: string, body: object) =>
      f.request('POST', base, { headers: key(operator, name), body });
    const walk = { type: 'walk', agentId: 'agent-1', baseOid: '1.3.6.1' };
    const started = await start('w', walk);
    expect(started.status).toBe(202);
    expect(started.body).toMatchObject({
      state: 'running',
      statusUrl: `${base}/${started.body.id}`,
    });
    expect((await start('w', walk)).body.id).toBe(started.body.id);
    expect(f.engine.calls.filter((item) => item.method === 'ops.start')).toHaveLength(1);
    const handleId = `handle-${f.engine.calls.length}`;
    f.engine.emit(f.acme.id, { channel: 'ops', handleId, kind: 'batch', payload: [1, 2, 3] });
    f.engine.emit(f.acme.id, { channel: 'ops', handleId, kind: 'done', payload: { count: 3 } });
    const done = await f.request('GET', `${base}/${started.body.id}?limit=2`, {
      headers: operator,
    });
    expect(done.body).toMatchObject({ state: 'succeeded', resultCount: 3, results: [1, 2] });
    expect(done.body.nextCursor).toBeTruthy();
    const foreign = `/api/v1/tenants/${f.globex.id}/operations/${started.body.id}`;
    expect(
      (await f.request('GET', foreign, { headers: f.browser(f.users.outsider.id).headers })).status,
    ).toBe(404);

    const set = {
      type: 'set',
      agentId: 'agent-1',
      varbinds: [{ oid: '1.3', type: 'Integer', value: '1' }],
    };
    const writing = await start('s', set);
    const cancelled = await f.request('POST', `${base}/${writing.body.id}/cancel`, {
      headers: operator,
      body: {},
    });
    expect(cancelled.body.state).toBe('uncertain');

    f.engine.failures.set('ops.start', new ApiError(502, 'uncertain', 'unknown outcome'));
    expect((await start('lost', set)).body.state).toBe('uncertain');
    f.engine.failures.set('agents.create', new ApiError(502, 'uncertain', 'unknown outcome'));
    const create = () =>
      f.request('POST', `/api/v1/tenants/${f.acme.id}/agents`, {
        headers: key(operator, 'c'),
        body: { profile: { name: 'n' } },
      });
    expect((await create()).body.error.code).toBe('uncertain');
    f.engine.failures.delete('agents.create');
    // Repeating the key must not run the side effect again.
    expect((await create()).body.error.code).toBe('uncertain');
  });
});

describe('event stream', () => {
  const connect = (
    f: Fixture,
    tenantId: string,
    headers: Record<string, string>,
    csrf?: string,
  ) => {
    const socket = new WebSocket(
      `${f.url.replace('http', 'ws')}/api/v1/events?tenantId=${tenantId}`,
      csrf ? ['mibbeacon.events.v1', `mibbeacon.csrf.${csrf}`] : ['mibbeacon.events.v1'],
      { headers },
    );
    const messages: any[] = [];
    socket.on('message', (raw) => messages.push(JSON.parse(raw.toString())));
    const opened = new Promise<number>((resolve) => {
      socket.on('open', () => resolve(101));
      socket.on('unexpected-response', (_req, response) => resolve(response.statusCode ?? 0));
      socket.on('error', () => resolve(0));
    });
    const closed = new Promise<number>((resolve) => socket.on('close', resolve));
    return { socket, messages, opened, closed };
  };
  const until = async (condition: () => boolean) => {
    for (let attempt = 0; attempt < 200 && !condition(); attempt += 1)
      await new Promise((resolve) => setTimeout(resolve, 10));
    expect(condition()).toBe(true);
  };

  it('binds one tenant, checks origin and CSRF, redacts, and resumes by cursor', async () => {
    const f = await fixture();
    const viewer = f.browser(f.users.viewer.id);
    const cookie = { cookie: viewer.headers.cookie!, origin: ORIGIN };
    expect(await connect(f, f.globex.id, cookie, viewer.csrf).opened).toBe(404);
    expect(await connect(f, f.acme.id, cookie).opened).toBe(404);
    expect(
      await connect(f, f.acme.id, { ...cookie, origin: 'https://evil.test' }, viewer.csrf).opened,
    ).toBe(404);
    expect(await connect(f, f.acme.id, {}).opened).toBe(404);

    const first = connect(f, f.acme.id, cookie, viewer.csrf);
    await first.opened;
    first.socket.send(JSON.stringify({ type: 'subscribe', topics: ['packets'] }));
    await until(() => first.messages.some((message) => message.type === 'error'));
    first.socket.send(JSON.stringify({ type: 'subscribe', topics: ['traps'] }));
    await until(() => first.messages.some((message) => message.type === 'subscribed'));
    f.engine.emit(f.acme.id, { channel: 'logs', kind: 'entry', payload: { message: 'x' } });
    f.engine.emit(f.acme.id, {
      channel: 'traps',
      kind: 'trap',
      payload: { id: 't1', community: 'private-community', varbinds: [] },
    });
    await until(() => first.messages.some((message) => message.type === 'event'));
    const event = first.messages.find((message) => message.type === 'event').event;
    expect(event).toMatchObject({ tenantId: f.acme.id, topic: 'traps', resourceId: 't1' });
    expect(JSON.stringify(first.messages)).not.toContain('private-community');
    first.socket.close();
    f.engine.emit(f.acme.id, { channel: 'traps', kind: 'trap', payload: { id: 't2' } });

    const token = await f.serviceToken(f.acme.id, [PERMISSIONS.readTenantData]);
    const resumed = connect(f, f.acme.id, token.headers);
    await resumed.opened;
    resumed.socket.send(JSON.stringify({ type: 'subscribe', topics: ['traps'], cursor: event.id }));
    await until(() => resumed.messages.some((message) => message.event?.resourceId === 't2'));
    // Revocation closes the stream.
    f.store.revokeServiceAccount(token.account.id);
    expect(await resumed.closed).toBe(4401);

    for (let index = 0; index < 8; index += 1)
      f.engine.emit(f.acme.id, { channel: 'traps', kind: 'trap', payload: { id: `n${index}` } });
    const late = connect(f, f.acme.id, cookie, viewer.csrf);
    await late.opened;
    late.socket.send(JSON.stringify({ type: 'subscribe', topics: ['traps'], cursor: event.id }));
    await until(() => late.messages.some((message) => message.type === 'resync_required'));
    // A replaced worker ends the stream so the client resynchronizes.
    f.engine.generations.set(f.acme.id, 2);
    expect(await late.closed).toBe(4503);
  });

  it('disconnects a slow consumer instead of buffering without bound', async () => {
    const f = await fixture({ eventBufferedBytes: -1 });
    const viewer = f.browser(f.users.viewer.id);
    const slow = connect(
      f,
      f.acme.id,
      { cookie: viewer.headers.cookie!, origin: ORIGIN },
      viewer.csrf,
    );
    await slow.opened;
    slow.socket.send(JSON.stringify({ type: 'subscribe', topics: ['traps'] }));
    expect(await slow.closed).toBe(4408);
  });
});
