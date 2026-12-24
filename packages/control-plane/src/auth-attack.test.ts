/** Sign-in under attack, and session lifetime. */
import argon2 from 'argon2';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { rateAddress } from './address';
import { AuthService } from './auth-service';
import { SessionService } from './sessions';
import { ControlPlaneStore } from './store';
import { totpCode } from './totp';

const key = Buffer.alloc(32, 1);
const password = 'correct horse battery staple';
const wrong = 'wrong password value';

async function setup(options: { sleep?: () => Promise<void> } = {}) {
  let now = 1_800_000_000_000;
  const store = new ControlPlaneStore(':memory:', () => now);
  const auth = new AuthService(store, {
    encryptionKey: key,
    now: () => now,
    sleep: options.sleep ?? (async () => {}),
  });
  const admin = await auth.createLocalIdentity({
    username: 'admin',
    displayName: 'Admin',
    password,
  });
  const login = (ipAddress: string, extra: Partial<Parameters<AuthService['login']>[0]> = {}) =>
    auth.login({ username: 'admin', password, ipAddress, ...extra });
  return { store, auth, admin, login, pass: (ms: number) => (now += ms), now: () => now };
}

describe('sign-in under attack', () => {
  afterEach(() => vi.restoreAllMocks());

  it('frees the verification slot before serving the penalty', async () => {
    // Penalties never end here, as if every attacker were still waiting.
    let hang = true;
    const f = await setup({
      sleep: () => (hang ? new Promise<void>(() => {}) : Promise.resolve()),
    });
    for (let index = 0; index < 10; index += 1)
      void f.login(`192.0.2.${index}`, { username: `other${index}`, password: wrong });
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    hang = false;
    expect((await f.login('198.51.100.1')).ok).toBe(true);
  }, 60_000);

  it('counts an IPv6 /64 as one address', async () => {
    expect(rateAddress('2001:db8:1:2:aaaa::1')).toBe(rateAddress('2001:DB8:1:2::9'));
    expect(rateAddress('::ffff:192.0.2.1')).toBe('192.0.2.1');
    const f = await setup();
    for (let index = 0; index < 5; index += 1) {
      await f.login(`2001:db8:1:2::${index + 1}`, { password: wrong });
      f.pass(6_000);
    }
    expect(await f.login('2001:db8:1:2::99')).toEqual({ ok: false, reason: 'rate_limited' });
  }, 60_000);

  it('keeps break-glass access from the host while the network is flooded', async () => {
    const f = await setup();
    for (let index = 0; index < 60; index += 1)
      await f.login(`203.0.113.${index}`, { password: wrong });
    expect(await f.login('203.0.113.250', { password: wrong })).toBeDefined();
    const verify = vi.spyOn(argon2, 'verify').mockImplementation(() => new Promise(() => {}));
    for (let index = 0; index < 8; index += 1) void f.login(`10.0.${index}.1`, { username: 'x' });
    verify.mockRestore();
    expect((await f.login('127.0.0.1')).ok).toBe(true);
  }, 60_000);

  it('admits nothing more until the window ends', async () => {
    const f = await setup();
    for (let index = 0; index < 5; index += 1) {
      await f.login('192.0.2.1', { password: wrong });
      f.pass(5_000);
    }
    f.pass(60_000);
    expect(await f.login('192.0.2.1')).toEqual({ ok: false, reason: 'rate_limited' });
    f.pass(15 * 60_000);
    expect((await f.login('192.0.2.1')).ok).toBe(true);
  }, 60_000);

  it('limits second-factor guesses per account, from any number of addresses', async () => {
    const f = await setup();
    const { secret } = f.auth.configureTotp(f.admin.id);
    let evaluated = 0;
    for (let index = 0; index < 30; index += 1) {
      const result = await f.login(`192.0.2.${index}`, { totpCode: '000000' });
      if (!result.ok && result.reason === 'invalid_credentials') evaluated += 1;
    }
    expect(evaluated).toBeLessThanOrEqual(10);
    const host = await f.login('::1', { totpCode: totpCode(secret, f.now()) });
    expect(host.ok).toBe(true);
  }, 60_000);

  it('does not add an audit row for every refused attempt', async () => {
    const f = await setup();
    for (let index = 0; index < 400; index += 1) await f.login('192.0.2.1', { password: wrong });
    expect(f.store.listAuditEvents().length).toBeLessThan(12);
  }, 60_000);
});

describe('session lifetime', () => {
  it('is not extended by rotating the session', async () => {
    const f = await setup();
    const sessions = new SessionService(f.store, { now: f.now });
    let token = sessions.create({ identityId: f.admin.id }).token;
    const limit = sessions.validate(token)!.absoluteExpiresAt;
    for (let hour = 0; hour < 7 * 24 - 10; hour += 10) {
      f.pass(10 * 60 * 60_000);
      const rotated = sessions.rotate(token)!;
      expect(rotated.session.absoluteExpiresAt).toBe(limit);
      token = rotated.token;
    }
    f.pass(11 * 60 * 60_000);
    expect(sessions.validate(token)).toBeNull();
  });
});
