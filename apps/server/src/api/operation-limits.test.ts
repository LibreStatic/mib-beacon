import { ControlPlaneStore } from '@mibbeacon/control-plane';
import { describe, expect, it } from 'vitest';

import type { RawEngineEvent, TenantEventHub } from '../events/tenant-events';
import type { TenantEngineGateway } from './engine-gateway';
import { OperationRegistry, type ResultLimits } from './operations';

const KIB = 1024;

function setup(limits: Partial<ResultLimits>) {
  const store = new ControlPlaneStore();
  const listeners: ((event: RawEngineEvent | null) => void)[] = [];
  const cancelled: unknown[] = [];
  let handles = 0;
  const gateway = {
    async call(_tenant: string, method: string, args: unknown[]) {
      if (method === 'ops.cancel') return void cancelled.push(args[0]);
      return { handleId: `h${++handles}` };
    },
  } as unknown as TenantEngineGateway;
  const hub = {
    async observe(_tenant: string, listener: (event: RawEngineEvent | null) => void) {
      listeners.push(listener);
      return () => undefined;
    },
  } as unknown as TenantEventHub;
  const registry = new OperationRegistry(gateway, hub, store, limits);
  const tenant = (slug: string) => store.createTenant({ slug, name: slug }).id;
  const walk = async (tenantId: string, chunks: number, done = true) => {
    const record = await registry.start(tenantId, { kind: 'walk', agentId: 'a', baseOid: '1.3' });
    const listener = listeners.at(-1)!;
    const handleId = `h${handles}`;
    for (let index = 0; index < chunks; index += 1)
      listener({
        channel: 'ops',
        kind: 'batch',
        handleId,
        payload: [{ oid: `1.3.${index}`, value: 'z'.repeat(8 * KIB) }],
      } as RawEngineEvent);
    if (done) listener({ channel: 'ops', kind: 'done', handleId, payload: {} } as RawEngineEvent);
    return record;
  };
  return { registry, tenant, walk, cancelled, store };
}

describe('retained operation results', () => {
  it('cuts one walk at its byte limit, says so, and cancels it', async () => {
    const f = setup({ operationBytes: 100 * KIB });
    const record = await f.walk(f.tenant('a'), 50, false);
    expect(record.results.length).toBeLessThan(7);
    expect(record).toMatchObject({
      truncated: true,
      truncationReason: 'operation_size',
      state: 'succeeded',
    });
    expect(f.cancelled).toHaveLength(1);
  });

  it('frees the oldest finished results of a tenant at the tenant limit', async () => {
    const f = setup({ tenantBytes: 100 * KIB });
    const tenant = f.tenant('a');
    const first = await f.walk(tenant, 5);
    const second = await f.walk(tenant, 5);
    expect(first).toMatchObject({ results: [], resultsAvailable: false, resultCount: 5 });
    expect(second).toMatchObject({ resultCount: 5, truncated: false });
  });

  it('bounds the whole server and takes room from the largest holder first', async () => {
    const f = setup({ totalBytes: 150 * KIB });
    const big = await f.walk(f.tenant('a'), 6);
    const small = await f.walk(f.tenant('b'), 2);
    const next = await f.walk(f.tenant('c'), 4);
    expect(big.resultsAvailable).toBe(false);
    expect(small.results).toHaveLength(2);
    expect(next.results).toHaveLength(4);
    const held = [big, small, next].flatMap((record) => record.results).length * 16 * KIB;
    expect(held).toBeLessThanOrEqual(150 * KIB);
  });

  it('reserves the slot before starting, so parallel starts cannot pass the limit', async () => {
    const f = setup({});
    const tenant = f.tenant('a');
    const starts = await Promise.allSettled(
      Array.from({ length: 150 }, () =>
        f.registry.start(tenant, { kind: 'walk', agentId: 'a', baseOid: '1.3' }),
      ),
    );
    expect(starts.filter((item) => item.status === 'fulfilled')).toHaveLength(100);
    expect(f.registry.list(tenant)).toHaveLength(100);
  });
});
