import { describe, expect, it } from 'vitest';
import { AuthorizationService, PERMISSIONS } from './authorization';
import { ServiceAccountService } from './service-accounts';
import { ControlPlaneStore } from './store';

describe('ServiceAccountService', () => {
  it('shows a token once, stores Argon2id hash plus prefix, and enforces scope subset', async () => {
    const store = new ControlPlaneStore();
    try {
      const issuer = store.createIdentity({ username: 'admin@example.com', displayName: 'Admin' });
      const tenant = store.createTenant({ slug: 'acme', name: 'Acme' });
      store.upsertMembership({ tenantId: tenant.id, identityId: issuer.id, role: 'tenant-admin' });
      const service = new ServiceAccountService(store, new AuthorizationService(store), () => 1_700_000_000_000);
      const created = await service.create({ issuerIdentityId: issuer.id, tenantId: tenant.id, name: 'Exporter', scopes: [PERMISSIONS.readTenantData] });
      expect(created.token).toMatch(/^mib_sa_/);
      expect(created.account.tokenHash).toMatch(/^\$argon2id\$/);
      expect(created.account.tokenHash).not.toContain(created.token);
      expect(store.listServiceAccounts()).toHaveLength(1);
      await expect(service.create({ issuerIdentityId: issuer.id, tenantId: tenant.id, name: 'Too broad', scopes: [PERMISSIONS.runArbitraryActions] })).rejects.toThrow(/exceed/);
    } finally { store.close(); }
  });

  it('lets an appliance administrator issue accounts for a tenant without a membership', async () => {
    const store = new ControlPlaneStore();
    try {
      const admin = store.createIdentity({ username: 'root@example.com', displayName: 'Root', applianceAdmin: true });
      const tenant = store.createTenant({ slug: 'acme', name: 'Acme' });
      const service = new ServiceAccountService(store, new AuthorizationService(store));
      await expect(service.create({ issuerIdentityId: admin.id, tenantId: tenant.id, name: 'Exporter', scopes: [PERMISSIONS.readTenantData] })).resolves.toHaveProperty('token');
    } finally { store.close(); }
  });

  it('validates expiry, rejects query-string tokens, and supports authenticate/revoke/rotation', async () => {
    let now = 1_700_000_000_000;
    const store = new ControlPlaneStore();
    try {
      const issuer = store.createIdentity({ username: 'admin@example.com', displayName: 'Admin' });
      const tenant = store.createTenant({ slug: 'acme', name: 'Acme' });
      store.upsertMembership({ tenantId: tenant.id, identityId: issuer.id, role: 'tenant-admin' });
      const service = new ServiceAccountService(store, new AuthorizationService(store), () => now);
      await expect(service.create({ issuerIdentityId: issuer.id, tenantId: tenant.id, name: 'Expired', scopes: [PERMISSIONS.readTenantData], expiresAt: now })).rejects.toThrow(/future/);
      const created = await service.create({ issuerIdentityId: issuer.id, tenantId: tenant.id, name: 'Reader', scopes: [PERMISSIONS.readTenantData], expiresAt: now + 10_000 });
      expect(await service.authenticate(created.token)).toMatchObject({ id: created.account.id });
      expect(await service.authorize(created.token, PERMISSIONS.readTenantData)).toBe(true);
      expect(await service.authorize(created.token, PERMISSIONS.manageAgents)).toBe(false);
      await expect(service.authenticate({ token: created.token, source: 'query-string' })).rejects.toThrow(/query/);
      const rotated = await service.rotate({ issuerIdentityId: issuer.id, accountId: created.account.id });
      expect(await service.authenticate(created.token)).toBeNull();
      expect(await service.authenticate(rotated.token)).toMatchObject({ id: rotated.account.id });
      expect(service.revoke({ issuerIdentityId: issuer.id, accountId: rotated.account.id })).toBe(true);
      expect(await service.authenticate(rotated.token)).toBeNull();
      const expiring = await service.create({ issuerIdentityId: issuer.id, tenantId: tenant.id, name: 'Soon', scopes: [PERMISSIONS.readTenantData], expiresAt: now + 1_000 });
      now += 1_000;
      expect(await service.authenticate(expiring.token)).toBeNull();
      expect(store.listAuditEvents().map((event) => event.action)).toEqual(expect.arrayContaining(['service-account.create', 'service-account.rotate', 'service-account.revoke']));
    } finally { store.close(); }
  });
});
