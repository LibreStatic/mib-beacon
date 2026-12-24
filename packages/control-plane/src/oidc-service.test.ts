import { randomBytes } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';

import { createFakeIssuer } from './fake-issuer';
import { OIDC_CALLBACK_PATH, OidcService, type OidcProviderSettings } from './oidc-service';
import { SessionService } from './sessions';
import { ControlPlaneStore } from './store';

const stores: ControlPlaneStore[] = [];
afterEach(() => stores.splice(0).forEach((store) => store.close()));

function setup() {
  const store = new ControlPlaneStore();
  stores.push(store);
  const issuer = createFakeIssuer();
  const sessions = new SessionService(store);
  const service = new OidcService(store, {
    encryptionKey: randomBytes(32),
    sessions,
    fetch: issuer.fetch as never,
  });
  const tenant = store.createTenant({ slug: 'acme', name: 'Acme' });
  const settings: OidcProviderSettings = {
    name: 'Corp',
    issuer: issuer.issuer,
    clientId: issuer.clientId,
    redirectUri: `https://appliance.test${OIDC_CALLBACK_PATH}`,
    scopes: ['profile'],
    groupsClaim: 'groups',
    grants: [
      { group: 'netops', tenantId: tenant.id, role: 'operator' },
      { group: 'netadmins', tenantId: tenant.id, role: 'tenant-admin' },
    ],
  };
  return { store, issuer, sessions, service, tenant, settings };
}

async function activated() {
  const context = setup();
  const created = context.service.createProvider(context.settings, 'client-secret-value');
  await context.service.testProvider(created.id);
  context.service.activate(created.id);
  return { ...context, providerId: created.id };
}

async function signIn(
  context: Awaited<ReturnType<typeof activated>>,
  claims: { sub: string } & Record<string, unknown>,
  options: {
    link?: string | null;
    sessionIdentityId?: string;
    browserState?: string;
    mutate?: (query: URLSearchParams) => void;
  } = {},
) {
  const flow = await context.service.start(context.providerId, options.link ?? null);
  const query = context.issuer.authorize(flow.url, claims);
  options.mutate?.(query);
  return context.service.complete({
    query,
    browserState: options.browserState ?? flow.state,
    sessionIdentityId: options.sessionIdentityId ?? options.link ?? null,
    ipAddress: null,
    requestId: null,
  });
}

describe('OidcService', () => {
  it('stages changes and activates only settings that passed discovery', async () => {
    const { service, settings, store, issuer } = setup();
    const created = service.createProvider(settings, 'client-secret-value');
    expect(service.signInOptions()).toEqual([]);
    expect(() => service.activate(created.id)).toThrow(/Test the provider/);
    issuer.state.down = true;
    await expect(service.testProvider(created.id)).rejects.toThrow();
    expect(() => service.activate(created.id)).toThrow(/Test the provider/);
    issuer.state.down = false;
    expect((await service.testProvider(created.id)).draftTested).toBe(true);
    expect(service.activate(created.id).confirmed?.name).toBe('Corp');
    expect(service.signInOptions()).toEqual([{ id: created.id, name: 'Corp' }]);
    // The secret is stored sealed and never returned.
    const record = store.getOidcProvider(created.id)!;
    expect(JSON.stringify(record)).not.toContain('client-secret-value');
    expect(service.getProvider(created.id)).toMatchObject({ hasClientSecret: true });
    // An untested edit keeps the confirmed settings in force.
    service.updateDraft(created.id, { ...settings, name: 'Renamed' }, undefined);
    expect(service.signInOptions()[0]!.name).toBe('Corp');
    expect(() => service.activate(created.id)).toThrow(/Test the provider/);
    expect(() =>
      service.updateDraft(created.id, { ...settings, issuer: 'https://other.test' }, undefined),
    ).toThrow(/issuer/);
    expect(() =>
      service.createProvider({ ...settings, issuer: 'http://plain.test' }, null),
    ).toThrow(/HTTPS/);
  });

  it('runs the code flow with PKCE, state, and nonce and applies exact group mappings', async () => {
    const context = await activated();
    const flow = await context.service.start(context.providerId);
    const url = new URL(flow.url);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('scope')).toBe('openid profile');
    expect(url.searchParams.get('nonce')).toBeTruthy();

    const nobody = await signIn(context, { sub: 'stranger', groups: ['netops-interns'] });
    expect(context.store.listMemberships(context.tenant.id)).toEqual([]);
    expect(nobody.identity).toMatchObject({ kind: 'oidc', applianceAdmin: false });
    expect(context.issuer.state.lastSecret).toBe('client-secret-value');

    const operator = await signIn(context, { sub: 'olga', groups: ['netops'] });
    expect(context.store.getMembership(context.tenant.id, operator.identity.id)).toMatchObject({
      role: 'operator',
      enabled: true,
    });
    // The same subject keeps its account; losing the group removes the mapped role.
    const again = await signIn(context, { sub: 'olga', groups: [] });
    expect(again.identity.id).toBe(operator.identity.id);
    expect(context.store.getMembership(context.tenant.id, operator.identity.id)?.enabled).toBe(
      false,
    );
    // The removal also ended the session that had the role.
    expect(context.sessions.validate(operator.token)).toBeNull();
  });

  it('keeps manual memberships and accepts rotated signing keys', async () => {
    const context = await activated();
    const first = await signIn(context, { sub: 'maria', groups: [] });
    context.store.upsertMembership({
      tenantId: context.tenant.id,
      identityId: first.identity.id,
      role: 'viewer',
    });
    context.issuer.rotateKey();
    await signIn(context, { sub: 'maria', groups: ['netadmins'] });
    expect(context.store.getMembership(context.tenant.id, first.identity.id)?.role).toBe('viewer');
  });

  it.each([
    ['another issuer', { iss: 'https://evil.test' }],
    ['another audience', { aud: 'someone-else' }],
    ['another nonce', { nonce: 'replayed' }],
    ['an expired token', { exp: 1 }],
    ['a stale issue time', { iat: 1 }],
    ['a missing subject', { sub: '' }],
  ])('rejects an ID token with %s', async (_label, overrides) => {
    const context = await activated();
    context.issuer.state.overrides = overrides;
    await expect(signIn(context, { sub: 'x' })).rejects.toMatchObject({
      name: 'OidcSecurityError',
    });
    expect(context.store.listIdentities()).toEqual([]);
  });

  it('rejects a bad signature, forged state, replay, issuer mix-up, and disabled provider', async () => {
    const context = await activated();
    context.issuer.state.forgeSignature = true;
    await expect(signIn(context, { sub: 'x' })).rejects.toMatchObject({ code: 'token_rejected' });
    context.issuer.state.forgeSignature = false;

    await expect(signIn(context, { sub: 'x' }, { browserState: 'other' })).rejects.toMatchObject({
      code: 'invalid_state',
    });
    await expect(
      signIn(context, { sub: 'x' }, { mutate: (query) => query.set('state', 'forged') }),
    ).rejects.toMatchObject({ code: 'invalid_state' });
    await expect(
      signIn(context, { sub: 'x' }, { mutate: (query) => query.set('iss', 'https://evil.test') }),
    ).rejects.toMatchObject({ code: 'token_rejected' });

    const flow = await context.service.start(context.providerId);
    const query = context.issuer.authorize(flow.url, { sub: 'once' });
    const input = { query, browserState: flow.state, ipAddress: null, requestId: null };
    await context.service.complete(input);
    await expect(context.service.complete(input)).rejects.toMatchObject({ code: 'invalid_state' });

    const pending = await context.service.start(context.providerId);
    context.service.setEnabled(context.providerId, false);
    await expect(
      context.service.complete({
        query: context.issuer.authorize(pending.url, { sub: 'y' }),
        browserState: pending.state,
        ipAddress: null,
        requestId: null,
      }),
    ).rejects.toMatchObject({ code: 'provider_disabled' });
    await expect(context.service.start(context.providerId)).rejects.toMatchObject({
      code: 'provider_disabled',
    });
    expect(context.service.signInOptions()).toEqual([]);
  });

  it('links accounts only explicitly, once, and never by name', async () => {
    const context = await activated();
    const local = context.store.createIdentity({ username: 'alice', displayName: 'Alice' });
    const other = context.store.createIdentity({ username: 'bob', displayName: 'Bob' });
    const stranger = await signIn(context, { sub: 'ext-1', preferred_username: 'alice' });
    expect(stranger.identity.id).not.toBe(local.id);

    await expect(
      signIn(context, { sub: 'ext-2' }, { link: local.id, sessionIdentityId: other.id }),
    ).rejects.toMatchObject({ code: 'invalid_state' });
    const linked = await signIn(context, { sub: 'ext-2' }, { link: local.id });
    expect(linked).toMatchObject({ linked: true, identity: { id: local.id, kind: 'local' } });
    expect((await signIn(context, { sub: 'ext-2' })).identity.id).toBe(local.id);
    await expect(signIn(context, { sub: 'ext-2' }, { link: other.id })).rejects.toMatchObject({
      code: 'duplicate',
    });

    context.store.setIdentityEnabled(local.id, false);
    await expect(signIn(context, { sub: 'ext-2' })).rejects.toMatchObject({
      code: 'identity_disabled',
    });
  });
});
