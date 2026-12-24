import { describe, expect, it } from 'vitest';
import { SessionService } from './sessions';
import { ControlPlaneStore } from './store';

describe('session service', () => {
  it('issues 32-byte opaque tokens and persists only their hash', () => {
    const store = new ControlPlaneStore();
    try {
      const identity = store.createIdentity({ username: 'admin', displayName: 'Admin' });
      const service = new SessionService(store, { now: () => 1_000, idleSessionMs: 100, absoluteSessionMs: 500 });
      const result = service.create({ identityId: identity.id });
      expect(Buffer.from(result.token, 'base64url')).toHaveLength(32);
      expect(result.session.tokenHash).not.toBe(result.token);
      expect(store.getSessionByToken(result.token)?.id).toBe(result.session.id);
    } finally { store.close(); }
  });

  it('touches idle expiry without extending the absolute deadline', () => {
    let now = 1_000;
    const store = new ControlPlaneStore(':memory:', () => now);
    try {
      const identity = store.createIdentity({ username: 'admin', displayName: 'Admin' });
      const service = new SessionService(store, { now: () => now, idleSessionMs: 200, absoluteSessionMs: 250 });
      const { token } = service.create({ identityId: identity.id });
      now = 1_080;
      expect(service.validate(token)?.idleExpiresAt).toBe(1_250);
      now = 1_149;
      expect(service.validate(token)?.absoluteExpiresAt).toBe(1_250);
      now = 1_250;
      expect(service.validate(token)).toBeNull();
    } finally { store.close(); }
  });

  it('enforces tenant binding and membership state', () => {
    const store = new ControlPlaneStore();
    try {
      const identity = store.createIdentity({ username: 'admin', displayName: 'Admin' });
      const tenant = store.createTenant({ slug: 'one', name: 'One' });
      store.upsertMembership({ tenantId: tenant.id, identityId: identity.id, role: 'viewer' });
      const service = new SessionService(store, { now: () => 1_000 });
      const { token } = service.create({ identityId: identity.id, tenantId: tenant.id });
      expect(service.validate(token, { tenantId: 'wrong' })).toBeNull();
      expect(service.validate(token, { tenantId: tenant.id })?.tenantId).toBe(tenant.id);
      store.upsertMembership({ tenantId: tenant.id, identityId: identity.id, role: 'viewer', enabled: false });
      expect(service.validate(token, { tenantId: tenant.id })).toBeNull();
    } finally { store.close(); }
  });

  it('rotates and revokes sessions, resisting fixation and replay', () => {
    const store = new ControlPlaneStore();
    try {
      const identity = store.createIdentity({ username: 'admin', displayName: 'Admin' });
      const service = new SessionService(store, { now: () => 1_000 });
      const first = service.create({ identityId: identity.id });
      const rotated = service.rotate(first.token);
      expect(rotated).not.toBeNull();
      expect(rotated?.token).not.toBe(first.token);
      expect(service.validate(first.token)).toBeNull();
      expect(service.validate(rotated!.token)?.identityId).toBe(identity.id);
      expect(service.revoke(rotated!.token)).toBe(true);
      expect(service.validate(rotated!.token)).toBeNull();
      const a = service.create({ identityId: identity.id });
      const b = service.create({ identityId: identity.id });
      expect(service.revokeAll(identity.id)).toBe(2);
      expect(service.validate(a.token)).toBeNull();
      expect(service.validate(b.token)).toBeNull();
    } finally { store.close(); }
  });
});
