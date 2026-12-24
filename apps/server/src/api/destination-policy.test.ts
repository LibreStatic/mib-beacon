import { ControlPlaneStore } from '@mibbeacon/control-plane';
import { afterEach, describe, expect, it } from 'vitest';

import type { TenantWorkerIntegration } from '../workers/integration';
import {
  bindDestinationPolicy,
  DESTINATION_POLICY_KEY,
  ensureDestinationPolicy,
} from './destination-policy';
import { createApiFixture } from './test-fixture';

type Fixture = Awaited<ReturnType<typeof createApiFixture>>;
const open: Fixture[] = [];
afterEach(() => open.splice(0).forEach((f) => f.close()));

describe('appliance network policy', () => {
  it('is changed only by an appliance administrator, over the current revision', async () => {
    const f = await createApiFixture();
    open.push(f);
    const path = '/api/v1/appliance/network-policy';
    const root = f.browser(f.users.root.id).headers as Record<string, string>;
    const tenantAdmin = f.browser(f.users.admin.id).headers;
    expect((await f.request('GET', path, { headers: tenantAdmin })).status).toBe(403);
    const before = await f.request('GET', path, { headers: root });
    expect(before.body).toEqual({ privateNetworks: 'allow', allowed: [], revision: 0 });
    const put = (revision: number, allowed: string[]) =>
      f.request('PUT', path, {
        headers: { ...root, 'if-match': `"${revision}"` },
        body: { privateNetworks: 'restrict', allowed },
      });
    expect((await put(0, ['10.0.0.0/40'])).status).toBe(400);
    expect((await put(0, ['10.0.0.0/8'])).body).toMatchObject({ revision: 1 });
    expect((await put(0, [])).body.error.code).toBe('revision_conflict');
  });

  it('reaches each worker generation before it is used, and again after a failure', async () => {
    const store = new ControlPlaneStore();
    const calls: unknown[] = [];
    let ok = false;
    const workers = {
      client: {
        call: async (_auth: unknown, _tenant: string, _method: string, args: unknown[]) => {
          calls.push(args);
          return { ok };
        },
      },
    } as unknown as TenantWorkerIntegration;
    bindDestinationPolicy(workers, store);
    await ensureDestinationPolicy(workers, 't', 1);
    expect(calls).toHaveLength(0);
    const policy = { privateNetworks: 'restrict', allowed: ['10.0.0.0/8'] };
    store.setApplianceSetting(DESTINATION_POLICY_KEY, policy, 0);
    await expect(ensureDestinationPolicy(workers, 't', 1)).rejects.toThrow('did not accept');
    ok = true;
    await ensureDestinationPolicy(workers, 't', 1);
    await ensureDestinationPolicy(workers, 't', 1);
    await ensureDestinationPolicy(workers, 't', 2);
    expect(calls).toHaveLength(3);
    expect(calls[0]).toEqual(['system.setDestinationPolicy', [policy]]);
  });
});
