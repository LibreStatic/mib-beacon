/** What `MIB_BEACON_PREWARM_TENANTS` asks for. Empty means every enabled tenant. */
export type ResumeSetting = 'all' | 'none' | readonly string[];

export function parseResumeSetting(value: string | undefined): ResumeSetting {
  const ids = (value ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  if (ids.length === 0 || (ids.length === 1 && ids[0] === 'all')) return 'all';
  if (ids.length === 1 && ids[0] === 'none') return 'none';
  return ids;
}

export interface ResumeTenantsOptions {
  setting: ResumeSetting;
  /** Every enabled tenant. */
  tenantIds: readonly string[];
  maxActiveWorkers: number;
  start(tenantId: string): Promise<unknown>;
  /** A worker opens its engine, and with it polling and watches, only on the first call. */
  open(tenantId: string): Promise<unknown>;
  warn(message: string): void;
}

/**
 * Continues the background work of tenants after a server restart, without waiting for a
 * person to open them. One at a time, so a small host is not asked to start them together.
 */
export async function resumeTenants(options: ResumeTenantsOptions): Promise<void> {
  const { setting, tenantIds } = options;
  if (setting === 'none') return;
  if (setting === 'all' && tenantIds.length > options.maxActiveWorkers) {
    // Choosing some of them silently would keep the worker slots from the others.
    options.warn(
      `${tenantIds.length} tenants are enabled, but only ${options.maxActiveWorkers} workers may run. ` +
        'No tenant was started; list the tenants to start in MIB_BEACON_PREWARM_TENANTS.',
    );
    return;
  }
  const selected =
    setting === 'all' ? tenantIds : tenantIds.filter((tenantId) => setting.includes(tenantId));
  for (const tenantId of selected) {
    try {
      await options.start(tenantId);
      await options.open(tenantId);
    } catch {
      options.warn(`Tenant ${tenantId} could not be started with the server.`);
    }
  }
}
