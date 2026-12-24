import argon2 from 'argon2';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from './auth-service';
import { AuthorizationService } from './authorization';
import { ServiceAccountService } from './service-accounts';
import { ControlPlaneStore } from './store';

const key = Buffer.alloc(32, 1);

describe('authentication limits', () => {
  afterEach(() => vi.restoreAllMocks());

  it('rejects the excess of a concurrent burst before verifying passwords', async () => {
    const store = new ControlPlaneStore();
    const auth = new AuthService(store, { encryptionKey: key, sleep: async () => {} });
    await auth.createLocalIdentity({
      username: 'admin',
      displayName: 'Admin',
      password: 'correct horse battery staple',
    });
    const verify = vi.spyOn(argon2, 'verify');
    const results = await Promise.all(
      Array.from({ length: 200 }, () =>
        auth.login({ username: 'admin', password: 'wrong password value', ipAddress: '10.0.0.1' }),
      ),
    );
    const limited = results.filter((result) => !result.ok && result.reason === 'rate_limited');
    expect(limited).toHaveLength(195);
    expect(verify.mock.calls.length).toBeLessThanOrEqual(5);
    store.close();
  }, 60_000);

  it('refuses to disable the last enabled appliance administrator', () => {
    const store = new ControlPlaneStore();
    const only = store.createIdentity({
      username: 'admin',
      displayName: 'Admin',
      applianceAdmin: true,
    });
    expect(() => store.setIdentityEnabled(only.id, false)).toThrow(/last enabled/i);
    const other = store.createIdentity({
      username: 'second',
      displayName: 'Second',
      applianceAdmin: true,
    });
    store.setIdentityEnabled(other.id, false);
    expect(() => store.setIdentityEnabled(only.id, false)).toThrow(/last enabled/i);
    store.close();
  });

  it('verifies only the account matching the token prefix', async () => {
    const store = new ControlPlaneStore();
    const authorization = new AuthorizationService(store);
    const accounts = new ServiceAccountService(store, authorization);
    const admin = store.createIdentity({
      username: 'admin',
      displayName: 'Admin',
      applianceAdmin: true,
    });
    const tenant = store.createTenant({ slug: 'lab', name: 'Lab' });
    store.upsertMembership({ tenantId: tenant.id, identityId: admin.id, role: 'tenant-admin' });
    const created = [];
    for (let index = 0; index < 3; index += 1)
      created.push(
        await accounts.create({
          issuerIdentityId: admin.id,
          tenantId: tenant.id,
          name: `account-${index}`,
          scopes: ['tenant.data.read'],
        }),
      );
    const verify = vi.spyOn(argon2, 'verify');
    expect(await accounts.authenticate(`mib_sa_${'A'.repeat(43)}`)).toBeNull();
    expect(await accounts.authenticate('mib_sa_short')).toBeNull();
    expect(verify).not.toHaveBeenCalled();
    expect((await accounts.authenticate(created[2]!.token))?.id).toBe(created[2]!.account.id);
    expect(verify).toHaveBeenCalledTimes(1);
    store.close();
  }, 60_000);
});
