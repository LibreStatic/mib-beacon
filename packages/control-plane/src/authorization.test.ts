import { describe, expect, it } from 'vitest';
import { AuthorizationError, AuthorizationService, PERMISSIONS, ROLE_PERMISSIONS, type Permission } from './authorization';
import { ControlPlaneStore, type ControlRole } from './store';

const roles: ControlRole[] = ['appliance-admin', 'tenant-admin', 'operator', 'viewer'];
const permissions = Object.values(PERMISSIONS) as Permission[];

describe('AuthorizationService', () => {
  it('enforces the locked role matrix for every role and named permission', () => {
    const store = new ControlPlaneStore();
    try {
      const identity = store.createIdentity({ username: 'user@example.com', displayName: 'User' });
      const tenant = store.createTenant({ slug: 'acme', name: 'Acme' });
      const authorization = new AuthorizationService(store);
      for (const role of roles) {
        store.upsertMembership({ tenantId: tenant.id, identityId: identity.id, role });
        for (const permission of permissions) {
          expect(authorization.can({ identityId: identity.id, tenantId: tenant.id }, permission).allowed)
            .toBe(ROLE_PERMISSIONS[role].includes(permission));
        }
      }
    } finally { store.close(); }
  });

  it('denies missing tenant context, cross-tenant access, and disabled subjects', () => {
    const store = new ControlPlaneStore();
    try {
      const identity = store.createIdentity({ username: 'user@example.com', displayName: 'User' });
      const otherIdentity = store.createIdentity({ username: 'other@example.com', displayName: 'Other' });
      const tenant = store.createTenant({ slug: 'acme', name: 'Acme' });
      const otherTenant = store.createTenant({ slug: 'other', name: 'Other' });
      store.upsertMembership({ tenantId: tenant.id, identityId: identity.id, role: 'viewer' });
      const authorization = new AuthorizationService(store);
      expect(authorization.can({ identityId: identity.id }, PERMISSIONS.readTenantData).reason).toBe('missing-tenant-context');
      expect(authorization.can({ identityId: identity.id, tenantId: otherTenant.id }, PERMISSIONS.readTenantData).reason).toBe('missing-membership');
      expect(authorization.can({ identityId: otherIdentity.id, tenantId: tenant.id }, PERMISSIONS.readTenantData).reason).toBe('missing-membership');
      store.setIdentityEnabled(identity.id, false);
      expect(authorization.can({ identityId: identity.id, tenantId: tenant.id }, PERMISSIONS.readTenantData).reason).toBe('disabled-identity');
      store.setIdentityEnabled(identity.id, true);
      store.upsertMembership({ tenantId: tenant.id, identityId: identity.id, role: 'viewer', enabled: false });
      expect(authorization.can({ identityId: identity.id, tenantId: tenant.id }, PERMISSIONS.readTenantData).reason).toBe('disabled-membership');
    } finally { store.close(); }
  });

  it('supports scoped subjects and emits redacted authorization audit', () => {
    const store = new ControlPlaneStore();
    try {
      const identity = store.createIdentity({ username: 'admin@example.com', displayName: 'Admin' });
      const tenant = store.createTenant({ slug: 'acme', name: 'Acme' });
      store.upsertMembership({ tenantId: tenant.id, identityId: identity.id, role: 'tenant-admin' });
      const authorization = new AuthorizationService(store);
      expect(authorization.can({ identityId: identity.id, tenantId: tenant.id, scopes: [PERMISSIONS.readTenantData] }, PERMISSIONS.manageAgents).reason).toBe('missing-scope');
      authorization.audit({ identityId: identity.id, tenantId: tenant.id }, PERMISSIONS.readTenantData, 'allowed', { token: 'secret' });
      expect(store.listAuditEvents()[0]?.metadata).toEqual({ token: '[REDACTED]' });
      expect(() => authorization.require({ identityId: identity.id, tenantId: tenant.id }, PERMISSIONS.runArbitraryActions)).toThrow(AuthorizationError);
    } finally { store.close(); }
  });

  it('lets the designated appliance-admin manage global settings and tenants without membership', () => {
    const store = new ControlPlaneStore();
    try {
      const identity = store.createIdentity({ username: 'breakglass@example.com', displayName: 'Break glass', applianceAdmin: true, breakGlass: true });
      const tenant = store.createTenant({ slug: 'acme', name: 'Acme' });
      const authorization = new AuthorizationService(store);
      expect(authorization.can({ identityId: identity.id }, PERMISSIONS.manageApplianceSettings).allowed).toBe(true);
      expect(authorization.can({ identityId: identity.id }, PERMISSIONS.manageTenants).allowed).toBe(true);
      expect(authorization.can({ identityId: identity.id, tenantId: tenant.id }, PERMISSIONS.manageAgents).allowed).toBe(true);
      expect(authorization.can({ identityId: identity.id }, PERMISSIONS.manageAgents).reason).toBe('missing-tenant-context');
      expect(authorization.can({ identityId: identity.id, tenantId: tenant.id, scopes: [PERMISSIONS.readTenantData] }, PERMISSIONS.manageAgents).reason).toBe('missing-scope');
    } finally { store.close(); }
  });
});
