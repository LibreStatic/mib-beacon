import { randomBytes } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { createFakeIssuer } from '../../../../packages/control-plane/src/fake-issuer';
import { encryptTotpSecret, totpCode } from '../../../../packages/control-plane/src/totp';

import { TenantEventHub } from '../events/tenant-events';
import { OperationRegistry } from './operations';
import { createApiFixture } from './test-fixture';

type Fixture = Awaited<ReturnType<typeof createApiFixture>>;
const open: Fixture[] = [];
afterEach(() => open.splice(0).forEach((f) => f.close()));
async function fixture(options?: Parameters<typeof createApiFixture>[0]) {
  const f = await createApiFixture(options);
  open.push(f);
  return f;
}
const once = (headers: Record<string, string>) => ({
  ...headers,
  'idempotency-key': randomBytes(8).toString('hex'),
});

describe('operations across a restart', () => {
  it('reports an interrupted read as failed, a write as uncertain, and keeps finished ones', async () => {
    const f = await fixture();
    const operator = f.browser(f.users.operator.id).headers;
    const base = `/api/v1/tenants/${f.acme.id}/operations`;
    const start = async (body: object) =>
      (await f.request('POST', base, { headers: once(operator), body })).body.id as string;
    const walk = await start({ type: 'walk', agentId: 'agent-1', baseOid: '1.3' });
    const set = await start({
      type: 'set',
      agentId: 'agent-1',
      varbinds: [{ oid: '1.3', type: 'Integer', value: '1' }],
    });
    const done = await start({ type: 'get', agentId: 'agent-1', oids: ['1.3'] });
    f.engine.emit(f.acme.id, {
      channel: 'ops',
      handleId: `handle-${f.engine.calls.length}`,
      kind: 'batch',
      payload: [1],
    });
    f.engine.emit(f.acme.id, {
      channel: 'ops',
      handleId: `handle-${f.engine.calls.length}`,
      kind: 'done',
      payload: {},
    });

    // What a new server process builds from the same control database.
    const restarted = new OperationRegistry(
      f.engine.gateway,
      new TenantEventHub(f.engine.gateway),
      f.store,
    );
    expect(restarted.get(f.acme.id, walk)).toMatchObject({
      state: 'failed',
      error: { code: 'SERVER_RESTARTED' },
    });
    expect(restarted.get(f.acme.id, set)).toMatchObject({ state: 'uncertain' });
    expect(restarted.get(f.acme.id, done)).toMatchObject({
      state: 'succeeded',
      resultCount: 1,
      results: [],
      resultsAvailable: false,
    });
    expect(() => restarted.get(f.globex.id, walk)).toThrow();
  });
});

describe('resources of plan 15', () => {
  it('sends a notification with a saved agent only', async () => {
    const f = await fixture();
    const headers = f.browser(f.users.operator.id).headers;
    const path = `/api/v1/tenants/${f.acme.id}/traps/send`;
    const body = { agentId: 'agent-1', kind: 'trap', trapOid: '1.3.6.1.4.1', varbinds: [] };
    const sent = await f.request('POST', path, { headers: once(headers), body });
    expect(sent.status).toBeLessThan(300);
    expect(f.engine.calls.at(-1)).toMatchObject({ tenantId: f.acme.id, method: 'traps.send' });
    const smuggled = await f.request('POST', path, {
      headers: once(headers),
      body: { ...body, target: { host: '10.0.0.1', community: 'x' } },
    });
    expect(smuggled.status).toBe(400);
    const viewer = await f.request('POST', path, {
      headers: once(f.browser(f.users.viewer.id).headers),
      body,
    });
    expect(viewer.status).toBe(403);
  });

  it('answers 503 for backups on a server without the maintenance service', async () => {
    const f = await fixture();
    const response = await f.request('GET', '/api/v1/admin/backups', {
      headers: f.browser(f.users.root.id).headers,
    });
    expect([response.status, response.body.error.code]).toEqual([503, 'unavailable']);
  });
});

describe('local second factor after provider sign-in', () => {
  async function linkedAdministrator() {
    const issuer = createFakeIssuer();
    const f = await fixture({ oidcFetch: issuer.fetch });
    const provider = f.oidc.createProvider(
      {
        name: 'Corp',
        issuer: issuer.issuer,
        clientId: issuer.clientId,
        redirectUri: 'https://appliance.test/api/v1/auth/oidc/callback',
        scopes: ['profile'],
        groupsClaim: 'groups',
        grants: [],
      },
      'secret',
    );
    await f.oidc.testProvider(provider.id);
    f.oidc.activate(provider.id);
    const secret = 'JBSWY3DPEHPK3PXP';
    f.store.setTotpFactor({
      identityId: f.users.root.id,
      encryptedSecret: encryptTotpSecret(secret, f.key, Date.now()).ciphertext,
      enabled: true,
      lastAcceptedStep: null,
    });
    f.store.linkExternalIdentity({
      providerId: provider.id,
      issuer: issuer.issuer,
      subject: 'root-subject',
      identityId: f.users.root.id,
    });
    const signIn = async () => {
      const flow = await f.oidc.start(provider.id);
      const query = issuer.authorize(flow.url, { sub: 'root-subject' });
      return fetch(`${f.url}/api/v1/auth/oidc/callback?${query}`, {
        redirect: 'manual',
        headers: { cookie: `mib_oidc=${flow.state}` },
      });
    };
    return { f, secret, provider, signIn };
  }

  it('gives an appliance administrator no session until the code is accepted', async () => {
    const { f, secret, signIn } = await linkedAdministrator();
    const callback = await signIn();
    expect(callback.headers.get('location')).toBe('/?second_factor=1');
    const cookies = callback.headers.getSetCookie();
    expect(cookies.join(';')).not.toContain('mib_session=');
    const pending = cookies.find((item) => item.startsWith('mib_oidc_factor='))!.split(';')[0]!;
    const confirm = (body: object, origin = 'https://appliance.test') =>
      f.request('POST', '/api/v1/auth/oidc/second-factor', {
        headers: { cookie: pending, origin },
        body,
      });
    const code = totpCode(secret, Date.now());
    expect((await confirm({ totpCode: code }, 'https://evil.test')).status).toBe(403);
    const accepted = await confirm({ totpCode: code });
    expect(accepted.status).toBe(204);
    expect(accepted.headers.getSetCookie().join(';')).toContain('mib_session=');
    // The challenge works once.
    expect((await confirm({ totpCode: code })).body.error.code).toBe('sign_in_expired');

    // A used time step cannot be replayed into a second sign-in.
    const second = await signIn();
    const next = second.headers
      .getSetCookie()
      .find((item) => item.startsWith('mib_oidc_factor='))!
      .split(';')[0]!;
    const replayed = await f.request('POST', '/api/v1/auth/oidc/second-factor', {
      headers: { cookie: next, origin: 'https://appliance.test' },
      body: { totpCode: code },
    });
    expect([replayed.status, replayed.body.error.code]).toEqual([401, 'invalid_code']);
  });

  it('skips the code only when the provider says so', async () => {
    const { f, provider, signIn } = await linkedAdministrator();
    const confirmed = f.oidc.getProvider(provider.id)!.confirmed!;
    expect(confirmed.localSecondFactor).toBe('admins');
    f.oidc.updateDraft(provider.id, { ...confirmed, localSecondFactor: 'off' }, undefined);
    await f.oidc.testProvider(provider.id);
    f.oidc.activate(provider.id);
    const callback = await signIn();
    expect(callback.headers.get('location')).toBe('/');
  });
});
