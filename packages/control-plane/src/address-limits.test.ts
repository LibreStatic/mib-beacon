import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { AuthService } from './auth-service';
import { ControlPlaneStore } from './store';

const PASSWORD = 'correct horse battery staple';
const attacker = '2001:db8:1:1::bad';

async function setup() {
  let now = 1_000_000;
  const store = new ControlPlaneStore();
  const auth = new AuthService(store, {
    encryptionKey: randomBytes(32),
    sleep: async () => undefined,
    now: () => now,
  });
  const identity = await auth.createLocalIdentity({
    username: 'alice',
    displayName: 'Alice',
    password: PASSWORD,
  });
  const login = (ipAddress: string, username = 'alice', password = PASSWORD) =>
    auth.login({ username, password, ipAddress });
  return { auth, identity, login, pass: (ms: number) => (now += ms) };
}

describe('one IPv6 host against its network', () => {
  it('is refused itself, without refusing its neighbours or their confirmations', async () => {
    const f = await setup();
    for (let index = 0; index < 30; index += 1)
      await f.login(attacker, `nobody${index}`, 'wrong password value');
    expect(await f.login(attacker)).toEqual({ ok: false, reason: 'rate_limited' });
    expect((await f.login('2001:db8:1:1::a11ce')).ok).toBe(true);
    expect(await f.auth.reauthenticate(f.identity.id, PASSWORD, attacker)).toBe('ok');
  }, 120_000);

  it('cannot stop a host that signed in before by rotating addresses', async () => {
    const f = await setup();
    expect((await f.login('2001:db8:1:1::a11ce')).ok).toBe(true);
    for (let index = 0; index < 301; index += 1)
      await f.login(`2001:db8:1:1::${(index + 1).toString(16)}:1`, `nobody${index}`, 'wrong value');
    expect(await f.login('2001:db8:1:1::999', 'x', 'wrong value')).toMatchObject({
      reason: 'rate_limited',
    });
    expect((await f.login('2001:db8:1:1::a11ce')).ok).toBe(true);
  }, 120_000);
});
