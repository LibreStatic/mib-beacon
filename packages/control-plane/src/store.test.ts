import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONTROL_PLANE_SCHEMA_VERSION } from './schema';
import { ControlPlaneStore, hashOpaqueToken, type ControlWorkerLifecycleState } from './store';

describe('control-plane store', () => {
  it('creates the isolated schema, seeds core records, and is restart-safe', () => {
    const directory = mkdtempSync(join(tmpdir(), 'mib-control-plane-'));
    const path = join(directory, 'control.sqlite');
    try {
      const first = new ControlPlaneStore(path, () => 1_700_000_000_000);
      expect(first.schemaVersion).toBe(CONTROL_PLANE_SCHEMA_VERSION);
      expect(first.count('password_credentials')).toBe(0);
      const identity = first.createIdentity({
        username: ' Admin@Example.COM ',
        displayName: 'Appliance Admin',
      });
      const tenant = first.createTenant({ slug: 'Acme-Prod', name: 'Acme Production' });
      const membership = first.upsertMembership({
        tenantId: tenant.id,
        identityId: identity.id,
        role: 'appliance-admin',
      });
      const keyEnvelope = first.setTenantKeyEnvelope({
        tenantId: tenant.id,
        keyVersion: 1,
        encryptedKey: '{"version":1}',
      });
      const lifecycle = first.upsertWorkerLifecycleState({
        tenantId: tenant.id,
        state: 'ready',
        generation: 2,
      });
      const audit = first.appendAudit({
        actorIdentityId: identity.id,
        authKind: 'local',
        tenantId: tenant.id,
        action: 'tenant.create',
        targetType: 'tenant',
        targetId: tenant.id,
        outcome: 'success',
        ipAddress: '127.0.0.1',
        requestId: 'req-1',
        metadata: { safe: true, password: 'must-not-persist' },
      });
      expect(identity.usernameNormalized).toBe('admin@example.com');
      expect(membership.role).toBe('appliance-admin');
      expect(keyEnvelope).toMatchObject({
        tenantId: tenant.id,
        keyVersion: 1,
        encryptedKey: '{"version":1}',
      });
      expect(lifecycle).toMatchObject({
        tenantId: tenant.id,
        state: 'ready',
        generation: 2,
        reason: null,
      });
      expect(audit.metadata).toEqual({ safe: true, password: '[REDACTED]' });
      first.close();

      const restarted = new ControlPlaneStore(path, () => 1_700_000_001_000);
      expect(restarted.schemaVersion).toBe(CONTROL_PLANE_SCHEMA_VERSION);
      expect(restarted.findIdentityByUsername('ADMIN@example.com')?.id).toBe(identity.id);
      expect(restarted.listTenants()).toHaveLength(1);
      expect(restarted.getMembership(tenant.id, identity.id)?.enabled).toBe(true);
      expect(restarted.getTenantKeyEnvelope(tenant.id)).toMatchObject({
        tenantId: tenant.id,
        keyVersion: 1,
        encryptedKey: '{"version":1}',
      });
      expect(restarted.getWorkerLifecycleState(tenant.id)).toMatchObject({
        tenantId: tenant.id,
        state: 'ready',
        generation: 2,
      });
      expect(restarted.count('audit_events')).toBe(1);
      restarted.close();
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('persists bounded worker lifecycle transitions and ignores stale generations', () => {
    const store = new ControlPlaneStore();
    try {
      const tenant = store.createTenant({ slug: 'worker-state', name: 'Worker State' });
      expect(store.getWorkerLifecycleState(tenant.id)).toBeNull();

      const starting = store.upsertWorkerLifecycleState({
        tenantId: tenant.id,
        state: 'starting',
        generation: 3,
        reason: 'launch requested',
      });
      expect(starting).toMatchObject({
        state: 'starting',
        generation: 3,
        reason: 'launch requested',
      });

      const ready = store.upsertWorkerLifecycleState({
        tenantId: tenant.id,
        state: 'ready',
        generation: 3,
      });
      expect(ready).toMatchObject({ state: 'ready', generation: 3, reason: null });
      expect(
        store.upsertWorkerLifecycleState({
          tenantId: tenant.id,
          state: 'failed',
          generation: 2,
          reason: 'stale crash',
        }),
      ).toEqual(ready);
      expect(store.listWorkerLifecycleStates()).toEqual([ready]);

      expect(() =>
        store.upsertWorkerLifecycleState({
          tenantId: tenant.id,
          state: 'invalid' as ControlWorkerLifecycleState,
        }),
      ).toThrow(/Invalid worker lifecycle state/);
      expect(() =>
        store.upsertWorkerLifecycleState({ tenantId: tenant.id, state: 'failed', generation: -1 }),
      ).toThrow(/generation/);
    } finally {
      store.close();
    }
  });

  it('keeps older tenant key envelopes from replacing a newer generation', () => {
    const store = new ControlPlaneStore();
    try {
      const tenant = store.createTenant({ slug: 'key-state', name: 'Key State' });
      const current = store.setTenantKeyEnvelope({
        tenantId: tenant.id,
        keyVersion: 2,
        encryptedKey: 'new',
      });
      expect(
        store.setTenantKeyEnvelope({ tenantId: tenant.id, keyVersion: 1, encryptedKey: 'old' }),
      ).toEqual(current);
      expect(store.getTenantKeyEnvelope(tenant.id)?.encryptedKey).toBe('new');
      expect(() =>
        store.setTenantKeyEnvelope({ tenantId: tenant.id, keyVersion: 0, encryptedKey: 'invalid' }),
      ).toThrow(/version/);
    } finally {
      store.close();
    }
  });

  it('keeps tenant engine data out of the control schema and hashes opaque tokens', () => {
    const store = new ControlPlaneStore();
    try {
      const tables = store.count('control_schema_migrations');
      expect(tables).toBe(CONTROL_PLANE_SCHEMA_VERSION);
      expect(hashOpaqueToken('session-secret')).toMatch(/^[a-f0-9]{64}$/);
      expect(hashOpaqueToken('session-secret')).not.toBe('session-secret');
      expect(() => store.count('users; DROP TABLE identities')).toThrow(/Invalid/);
    } finally {
      store.close();
    }
  });
});
