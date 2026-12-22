import { describe, expect, it, vi } from 'vitest';
import { createApplianceClient, secondFactor, tenantSlug } from './appliance-client';

const reply = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status });

describe('appliance client', () => {
  it('sends the CSRF cookie back on mutations', async () => {
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) => reply(200));
    const client = createApplianceClient({
      fetch: fetch as never,
      cookie: () => 'other=1; mib_csrf=abc',
    });
    await client.logout();
    expect(fetch.mock.calls[0]).toMatchObject([
      '/api/v1/auth/logout',
      { method: 'POST', credentials: 'same-origin', headers: { 'x-csrf-token': 'abc' } },
    ]);
  });

  it.each([
    [reply(200), 'ok'],
    [reply(401, { error: { code: 'factor_required' } }), 'factor_required'],
    [reply(401, { error: { code: 'invalid_credentials' } }), 'invalid_credentials'],
    [reply(429), 'rate_limited'],
    [reply(502), 'unreachable'],
  ])('maps a sign-in response to an outcome', async (response, outcome) => {
    const client = createApplianceClient({ fetch: async () => response, cookie: () => '' });
    await expect(client.login({ username: 'a', password: 'b' })).resolves.toBe(outcome);
  });

  it('treats a missing session as signed out', async () => {
    const client = createApplianceClient({ fetch: async () => reply(401), cookie: () => '' });
    await expect(client.session()).resolves.toBeNull();
  });

  it('tells TOTP codes from recovery codes and derives tenant slugs', () => {
    expect(secondFactor('123 456')).toEqual({ totpCode: '123456' });
    expect(secondFactor('abcd-efgh-ijkl')).toEqual({ recoveryCode: 'abcd-efgh-ijkl' });
    expect(secondFactor('  ')).toEqual({});
    expect(tenantSlug('Réseau Nord #2')).toBe('reseau-nord-2');
  });
});
