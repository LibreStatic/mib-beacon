import { describe, expect, it } from 'vitest';
import { AuditService, sanitizeAuditMetadata } from './audit';
import { ControlPlaneStore } from './store';

describe('AuditService', () => {
  it('redacts secrets, bounds content, and handles circular metadata', () => {
    const circular: Record<string, unknown> = { safe: 'x'.repeat(2_000), password: 'do-not-store' };
    circular.self = circular;
    const metadata = sanitizeAuditMetadata(circular);
    expect(metadata.password).toBe('[REDACTED]');
    expect(metadata.safe).toHaveLength(1_000);
    expect(metadata.self).toBe('[CIRCULAR]');
  });

  it('filters audit views by tenant and enforces a bounded limit', () => {
    const store = new ControlPlaneStore();
    try {
      const tenantA = store.createTenant({ slug: 'a', name: 'A' });
      const tenantB = store.createTenant({ slug: 'b', name: 'B' });
      const audit = new AuditService(store);
      for (const tenantId of [tenantA.id, tenantB.id, tenantA.id]) audit.record({ actorIdentityId: null, authKind: 'anonymous', tenantId, action: 'test', targetType: null, targetId: null, outcome: 'success', ipAddress: null, requestId: null, metadata: { token: 'secret' } });
      expect(audit.list({ tenantId: tenantA.id, limit: 500 })).toHaveLength(2);
      expect(audit.list({ tenantId: tenantA.id })[0]?.metadata).toEqual({ token: '[REDACTED]' });
      expect(audit.list({ limit: 0 })).toHaveLength(1);
    } finally { store.close(); }
  });
});
