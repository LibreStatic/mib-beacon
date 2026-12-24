/**
 * Aggregate appliance diagnostics. Neither view carries tenant names, content, credentials,
 * or another tenant's identifiers.
 */
import type { ControlPlaneStore } from '@mibbeacon/control-plane';

const tally = <T>(items: readonly T[], keyOf: (item: T) => string) => {
  const result: Record<string, number> = {};
  for (const item of items) result[keyOf(item)] = (result[keyOf(item)] ?? 0) + 1;
  return result;
};

/** Cross-tenant counts for appliance administrators. */
export function collectApplianceDiagnostics(store: ControlPlaneStore) {
  const tenants = store.listTenants();
  const identities = store.listIdentities();
  return {
    scope: 'appliance' as const,
    schemaVersion: store.schemaVersion,
    tenants: { total: tenants.length, enabled: tenants.filter((item) => item.enabled).length },
    accounts: {
      total: identities.length,
      enabled: identities.filter((item) => item.enabled).length,
    },
    activeSessions: store.listActiveSessions().length,
    activeServiceAccounts: store.listServiceAccounts().filter((item) => item.revokedAt === null)
      .length,
    workers: tally(store.listWorkerLifecycleStates(), (item) => item.state),
  };
}

/** One tenant's counts, for its own members. */
export function collectTenantDiagnostics(store: ControlPlaneStore, tenantId: string) {
  return {
    scope: 'tenant' as const,
    members: tally(
      store.listMemberships(tenantId).filter((item) => item.enabled),
      (item) => item.role,
    ),
    activeServiceAccounts: store
      .listServiceAccounts(tenantId)
      .filter((item) => item.revokedAt === null).length,
    worker: store.getWorkerLifecycleState(tenantId)?.state ?? 'stopped',
  };
}
