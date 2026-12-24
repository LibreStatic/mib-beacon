import { describe, expect, it } from 'vitest';
import { ControlPlaneStore } from '@mibbeacon/control-plane';
import { buildApplianceReadiness, renderApplianceMetrics } from './health';

describe('appliance health aggregates', () => {
  it('reports lifecycle counts without exposing tenant identifiers', () => {
    const store = new ControlPlaneStore();
    try {
      const tenant = store.createTenant({ slug: 'secret-tenant', name: 'Secret Tenant' });
      const failedTenant = store.createTenant({ slug: 'failed-tenant', name: 'Failed Tenant' });
      store.upsertWorkerLifecycleState({ tenantId: tenant.id, state: 'ready', generation: 2 });
      store.upsertWorkerLifecycleState({
        tenantId: failedTenant.id,
        state: 'failed',
        generation: 1,
        reason: 'redacted',
      });
      const readiness = buildApplianceReadiness(store);
      expect(readiness).toMatchObject({
        apiVersion: 'v1',
        // A failed worker must not be reported as a fully ready appliance.
        status: 'degraded',
        checks: { controlPlane: 'ok', workers: { total: 2, byState: { ready: 1, failed: 1 } } },
      });
      expect(JSON.stringify(readiness)).not.toContain(tenant.id);
      expect(JSON.stringify(readiness)).not.toContain('secret-tenant');
      expect(JSON.stringify(readiness)).not.toContain('redacted');
      const metrics = renderApplianceMetrics(readiness);
      expect(metrics).toContain('mibbeacon_workers{state="ready"} 1');
      expect(metrics).not.toContain(tenant.id);
      expect(metrics).not.toContain('Secret Tenant');
    } finally {
      store.close();
    }
  });

  it('degrades or fails on disk, supervisor, and queue problems', () => {
    const store = new ControlPlaneStore();
    try {
      const healthy = { freeDiskBytes: 10 * 1024 ** 3, workers: [] };
      expect(buildApplianceReadiness(store, healthy).status).toBe('ready');
      expect(
        buildApplianceReadiness(store, { ...healthy, freeDiskBytes: 100 * 1024 ** 2 }).status,
      ).toBe('degraded');
      expect(buildApplianceReadiness(store, { ...healthy, freeDiskBytes: 0 }).status).toBe(
        'failed',
      );
      expect(buildApplianceReadiness(store, { ...healthy, workers: null }).status).toBe('failed');
      expect(
        buildApplianceReadiness(store, {
          ...healthy,
          workers: [{ pendingRequests: 100, concurrentRequests: 16 }],
        }).status,
      ).toBe('degraded');
    } finally {
      store.close();
    }
  });
});
