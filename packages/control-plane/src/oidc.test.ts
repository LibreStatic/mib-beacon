import { describe, expect, it } from 'vitest';
import { OidcProviderDisabledError, OidcSecurityError, OidcTransactionManager, mapOidcClaims, validateOidcClaims } from './oidc';

const provider = { id: 'entra', issuer: 'https://issuer.example', clientId: 'client', redirectUri: 'https://app.example/oidc/callback', authorizationEndpoint: 'https://issuer.example/authorize', enabled: true } as const;
const claims = (overrides: Record<string, unknown> = {}) => ({ iss: provider.issuer, sub: 'user-1', aud: provider.clientId, nonce: 'nonce', iat: 1_000, exp: 1_600, groups: ['readers', 'unknown'], ...overrides });

describe('OIDC safety primitive', () => {
  it('creates exact-redirect Authorization Code + S256 PKCE requests', () => {
    const manager = new OidcTransactionManager(provider, { now: () => 1_000_000 });
    const request = manager.createAuthorizationRequest();
    const url = new URL(request.url);
    expect(url.searchParams.get('redirect_uri')).toBe(provider.redirectUri);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('scope')).toBe('openid');
    expect(url.searchParams.has('client_secret')).toBe(false);
    expect(request.state).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('rejects mix-up, state replay, nonce mismatch, expiry, and disabled providers', () => {
    let now = 1_000_000;
    const manager = new OidcTransactionManager(provider, { now: () => now, ttlMs: 2_000 });
    const request = manager.createAuthorizationRequest();
    expect(() => manager.consumeAuthorizationCallback({ code: 'c', state: 'other', redirectUri: provider.redirectUri })).toThrowError(/state/i);
    expect(() => manager.consumeAuthorizationCallback({ code: 'c', state: request.state, redirectUri: 'https://evil.example/callback' })).toThrowError(/redirect/i);
    const consumed = manager.consumeAuthorizationCallback({ code: 'c', state: request.state, redirectUri: provider.redirectUri });
    expect(consumed.verifier).toBeTruthy();
    expect(consumed.nonce).toBeTruthy();
    expect(() => manager.consumeAuthorizationCallback({ code: 'c', state: request.state, redirectUri: provider.redirectUri })).toThrowError(/state/i);
    const expired = manager.createAuthorizationRequest();
    now += 2_000;
    expect(() => manager.consumeAuthorizationCallback({ code: 'c', state: expired.state, redirectUri: provider.redirectUri })).toThrowError(/expired/i);
    const disabled = new OidcTransactionManager({ ...provider, enabled: false });
    expect(() => disabled.createAuthorizationRequest()).toThrowError(OidcProviderDisabledError);
  });

  it('strictly validates issuer, audience, nonce, iat, exp, and azp', () => {
    const expected = { issuer: provider.issuer, clientId: provider.clientId, nonce: 'nonce', now: 1_000_000 };
    expect(validateOidcClaims(claims(), expected).sub).toBe('user-1');
    for (const override of [{ iss: 'https://other.example' }, { aud: 'other' }, { nonce: 'other' }, { iat: 1_100 }, { exp: 900 }]) {
      expect(() => validateOidcClaims(claims(override), expected)).toThrow(OidcSecurityError);
    }
    expect(() => validateOidcClaims(claims({ aud: ['client', 'other'] }), expected)).toThrow(/azp/i);
    expect(validateOidcClaims(claims({ aud: ['client', 'other'], azp: 'client' }), expected).azp).toBe('client');
  });

  it('maps only explicitly configured groups and never grants unknown membership', () => {
    const validated = validateOidcClaims(claims(), { issuer: provider.issuer, clientId: provider.clientId, nonce: 'nonce', now: 1_000_000 });
    expect(mapOidcClaims(validated, { roleByGroup: { readers: ['viewer'] }, tenantByGroup: { readers: ['tenant-a'] }, usernameClaim: 'email' })).toEqual({ subject: 'user-1', groups: ['readers', 'unknown'], roles: ['viewer'], tenantIds: ['tenant-a'] });
  });
});
