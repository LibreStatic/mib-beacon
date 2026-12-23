import { randomBytes } from 'node:crypto';
import { EventEmitter } from 'node:events';
import net from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';

import { BodyBudget, readBody } from './body';
import { createApiFixture } from './test-fixture';

type Fixture = Awaited<ReturnType<typeof createApiFixture>>;
const open: Fixture[] = [];
afterEach(() => open.splice(0).forEach((f) => f.close()));
async function fixture() {
  const f = await createApiFixture();
  open.push(f);
  return f;
}
const keyed = (headers: Record<string, string>, key = randomBytes(8).toString('hex')) => ({
  ...headers,
  'idempotency-key': key,
});

describe('large request bodies', () => {
  it('does not let declared but unsent bodies block other tenants', async () => {
    const f = await fixture();
    const viewer = f.browser(f.users.viewer.id).headers as Record<string, string>;
    const { port } = new URL(f.url);
    const sockets = Array.from({ length: 6 }, () => {
      const socket = net.connect(Number(port), '127.0.0.1');
      socket.on('error', () => undefined);
      socket.write(
        [
          `POST /api/v1/tenants/${f.acme.id}/mib-workspaces/x/preview HTTP/1.1`,
          'Host: x',
          ...Object.entries(viewer).map(([name, value]) => `${name}: ${value}`),
          'Content-Type: application/json',
          `Content-Length: ${16 * 1024 * 1024}`,
          '',
          '{',
        ].join('\r\n'),
      );
      return socket;
    });
    try {
      await new Promise((resolve) => setTimeout(resolve, 500));
      const outsider = f.browser(f.users.outsider.id).headers;
      const reply = await f.request('POST', `/api/v1/tenants/${f.globex.id}/mibs/imports`, {
        headers: keyed(outsider),
        body: { files: [{ name: 'a', text: 'x'.repeat(100_000) }] },
      });
      expect(reply.status).not.toBe(503);
    } finally {
      sockets.forEach((socket) => socket.destroy());
      // The refused bodies are audited before the fixture closes its database.
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  });

  it('limits what one account and one tenant can hold', () => {
    const budget = new BodyBudget({ totalBytes: 100, tenantBytes: 60, accountBytes: 40 });
    const first = budget.lease('a', 'one');
    expect(first.add(40)).toBe(true);
    expect(budget.lease('a', 'two').add(1)).toBe(false);
    expect(budget.lease('b', 'one').add(21)).toBe(false);
    expect(budget.lease('c', 'two').add(40)).toBe(true);
    first.release();
    expect(budget.lease('a', 'one').add(40)).toBe(true);
  });

  it('gives up on a body that stops arriving', async () => {
    const req = Object.assign(new EventEmitter(), {
      headers: { 'content-type': 'application/json' },
      resume: () => undefined,
    });
    const read = readBody(req as never, {
      limit: 1_000,
      freeBytes: 100,
      lease: { add: () => true },
      idleTimeoutMs: 20,
      timeoutMs: 1_000,
    });
    req.emit('data', Buffer.from('{'));
    await expect(read).rejects.toMatchObject({ status: 408 });
  });
});

describe('replies kept for Idempotency-Key', () => {
  const rows = (f: Fixture) =>
    (
      f.store as unknown as {
        db: { prepare(sql: string): { all(): { response_json: string | null }[] } };
      }
    ).db
      .prepare('SELECT response_json FROM idempotency_keys')
      .all()
      .map((row) => row.response_json ?? '');

  function answering(f: Fixture, reply: unknown) {
    const inner = f.engine.gateway.call.bind(f.engine.gateway);
    f.engine.gateway.call = async (tenantId, method, args, options) =>
      method === 'tools.compare.live' ? reply : inner(tenantId, method, args, options);
  }
  const compare = (f: Fixture, headers: Record<string, string>) =>
    f.request('POST', `/api/v1/tenants/${f.acme.id}/tools/compare`, {
      headers,
      body: { agentAId: 'a', agentBId: 'b', baseOid: '1.3' },
    });

  it('keeps device values out of the database in clear, and still replays them', async () => {
    const f = await fixture();
    answering(f, { rows: [{ oid: '1.3', value: 'value-read-from-device' }] });
    const headers = keyed(f.browser(f.users.operator.id).headers);
    const first = await compare(f, headers);
    expect(rows(f).join()).not.toContain('value-read-from-device');
    const again = await compare(f, headers);
    expect(again.headers.get('idempotent-replayed')).toBe('true');
    expect(again.body).toEqual(first.body);
  });

  it('does not keep a large reply, and does not run the request again', async () => {
    const f = await fixture();
    answering(f, { rows: [{ oid: '1.3', value: 'x'.repeat(1_000_000) }] });
    const headers = keyed(f.browser(f.users.operator.id).headers);
    expect((await compare(f, headers)).status).toBeLessThan(300);
    expect(rows(f).join().length).toBeLessThan(1_000);
    const calls = f.engine.calls.length;
    const again = await compare(f, headers);
    expect(again).toMatchObject({ status: 409, body: { error: { code: 'reply_not_kept' } } });
    expect(f.engine.calls).toHaveLength(calls);
  });
});

describe('audit growth', () => {
  it('combines the repeated refusals of one account without losing the first', async () => {
    const f = await fixture();
    const viewer = f.browser(f.users.viewer.id).headers;
    const before = f.store.count('audit_events');
    for (let index = 0; index < 100; index += 1)
      await f.request('POST', `/api/v1/tenants/${f.acme.id}/agents`, { headers: viewer, body: {} });
    expect(f.store.count('audit_events') - before).toBe(5);
    expect(f.store.listAuditEvents()[0]).toMatchObject({
      outcome: 'denied',
      actorIdentityId: f.users.viewer.id,
    });
  });
});

describe('account protection', () => {
  it('starts authenticator enrolment only with the current password', async () => {
    const f = await fixture();
    const headers = f.browser(f.users.viewer.id).headers;
    const bare = await f.request('POST', '/api/v1/me/totp', { headers, body: {} });
    expect(bare.status).toBe(400);
    const wrong = await f.request('POST', '/api/v1/me/totp', {
      headers,
      body: { currentPassword: 'not the current password' },
    });
    expect(wrong.body.error.code).toBe('invalid_password');
    expect(f.auth.totpStatus(f.users.viewer.id).enabled).toBe(false);
  });

  it('ends other sessions when a provider link is removed, and records which', async () => {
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
      subject: 'someone-else',
      identityId: f.users.viewer.id,
    });
    const other = f.browser(f.users.viewer.id);
    const current = f.browser(f.users.viewer.id);
    const removed = await f.request('DELETE', `/api/v1/me/external-identities/${link.id}`, {
      headers: current.headers,
    });
    expect(removed.status).toBe(204);
    expect((await f.request('GET', '/api/v1/me', { headers: other.headers })).status).toBe(401);
    expect((await f.request('GET', '/api/v1/me', { headers: current.headers })).status).toBe(200);
    expect(f.store.listAuditEvents().map((event) => event.targetId)).toContain(link.id);
  });
});
