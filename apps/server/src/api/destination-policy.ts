/**
 * The appliance's rule for outbound connections, kept in the control database and handed to
 * each tenant worker before its engine is used. Workers refuse loopback, link-local, and
 * metadata addresses on their own; this adds the restriction of private networks.
 */
import type { ControlPlaneStore } from '@mibbeacon/control-plane';
import type { DestinationPolicy } from '@mibbeacon/transport';
import type { TenantWorkerIntegration } from '../workers/integration';

export const DESTINATION_POLICY_KEY = 'network.destinationPolicy';
export const DEFAULT_DESTINATION_POLICY: DestinationPolicy = {
  privateNetworks: 'allow',
  allowed: [],
};

export function readDestinationPolicy(
  store: Pick<ControlPlaneStore, 'getApplianceSetting'>,
): DestinationPolicy & { revision: number } {
  const stored = store.getApplianceSetting(DESTINATION_POLICY_KEY);
  return {
    ...((stored?.value as DestinationPolicy | undefined) ?? DEFAULT_DESTINATION_POLICY),
    revision: stored?.revision ?? 0,
  };
}

const stores = new WeakMap<object, ControlPlaneStore>();
const applied = new WeakMap<object, Map<string, { version: string; done: Promise<void> }>>();

export function bindDestinationPolicy(
  workers: TenantWorkerIntegration,
  store: ControlPlaneStore,
): void {
  stores.set(workers, store);
}

/** Sends the policy once per worker generation and revision; a failure is retried. */
export async function ensureDestinationPolicy(
  workers: TenantWorkerIntegration,
  tenantId: string,
  generation: number,
): Promise<void> {
  const store = stores.get(workers);
  if (!store) return;
  const { revision, ...policy } = readDestinationPolicy(store);
  // Never set: the worker's own default is in force.
  if (!revision) return;
  let tenants = applied.get(workers);
  if (!tenants) applied.set(workers, (tenants = new Map()));
  const version = `${generation}:${revision}`;
  let entry = tenants.get(tenantId);
  if (entry?.version !== version) {
    const done = (async () => {
      const result = (await workers.client.call(
        { tenantIds: [tenantId] },
        tenantId,
        'engine.call',
        ['system.setDestinationPolicy', [policy]],
        { sideEffectful: true },
      )) as { ok: boolean };
      if (!result.ok) throw new Error('The tenant worker did not accept the network policy.');
    })();
    tenants.set(tenantId, (entry = { version, done }));
    done.catch(() => {
      if (tenants.get(tenantId)?.done === done) tenants.delete(tenantId);
    });
  }
  await entry.done;
}
