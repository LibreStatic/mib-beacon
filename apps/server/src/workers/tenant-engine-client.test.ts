import { describe, expect, it, vi } from 'vitest';

import { type WorkerEventMessage, type WorkerRequestMessage, type WorkerResultMessage, type WorkerSubscribeMessage, type WorkerUnsubscribeMessage } from './protocol';
import { Supervisor } from './supervisor';
import { TenantEngineClient, TenantEngineClientError, type TenantEngineTransport } from './tenant-engine-client';
import type { NormalizedWorkerLaunchSpec, WorkerHandle, WorkerLaunchContext, WorkerLauncher } from './worker-launcher';

const tenantId = '00000000-0000-4000-8000-000000000001';
const image = 'registry.example/mibbeacon-worker@sha256:' + 'a'.repeat(64);
const spec: NormalizedWorkerLaunchSpec = {
  tenantId,
  image,
  environment: 'production',
  mounts: [{ source: 'mibbeacon-tenant-client', target: '/tenant', kind: 'tenant-volume' }],
};

class Launcher implements WorkerLauncher {
  async launch(value: NormalizedWorkerLaunchSpec, context: WorkerLaunchContext): Promise<WorkerHandle> {
    return { id: 'worker-1', tenantId: value.tenantId, generation: context.generation };
  }
}

async function clientWith(transport: TenantEngineTransport) {
  const supervisor = new Supervisor({ launcher: new Launcher() });
  await supervisor.start(spec);
  return new TenantEngineClient(supervisor, transport);
}

function result(overrides: Partial<WorkerResultMessage> = {}): WorkerResultMessage {
  return { protocolVersion: 1, type: 'result', tenantId, generation: 1, requestId: 'request', ok: true, result: 'ok', ...overrides };
}

describe('typed tenant engine client', () => {
  it('rejects cross-tenant calls before transport', async () => {
    const request = vi.fn();
    const client = await clientWith({ request });
    await expect(client.call({ tenantIds: [] }, tenantId, 'health.get')).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    expect(request).not.toHaveBeenCalled();
  });

  it('rejects stale results and returns uncertain for side-effectful transport failure', async () => {
    const stale = await clientWith({ request: async () => result({ tenantId: '00000000-0000-4000-8000-000000000002' }) });
    await expect(stale.call({ tenantIds: [tenantId] }, tenantId, 'mibs.list')).rejects.toMatchObject({ code: 'STALE_RESULT' });

    const uncertain = await clientWith({ request: async () => { throw new Error('worker died'); } });
    await expect(uncertain.call({ tenantIds: [tenantId] }, tenantId, 'tools.run', [], { sideEffectful: true })).rejects.toMatchObject({ code: 'UNCERTAIN' });
  });

  it('cancels an in-flight request on abort', async () => {
    let resolveRequest!: (value: WorkerResultMessage) => void;
    const cancel = vi.fn();
    const controller = new AbortController();
    const client = await clientWith({ request: () => new Promise(resolve => { resolveRequest = resolve; }), cancel });
    const call = client.call({ tenantIds: [tenantId] }, tenantId, 'health.get', [], { signal: controller.signal });
    controller.abort();
    await expect(call).rejects.toMatchObject({ code: 'ABORTED' });
    expect(cancel).toHaveBeenCalledOnce();
    resolveRequest(result());
  });

  it('reference-counts one worker subscription per tenant/channel and filters leaked events', async () => {
    const subscriptions: Array<(event: WorkerEventMessage) => void> = [];
    const subscribe = vi.fn(async (_message: WorkerSubscribeMessage, onEvent: (event: WorkerEventMessage) => void) => { subscriptions.push(onEvent); });
    const unsubscribe = vi.fn(async (_message: WorkerUnsubscribeMessage) => undefined);
    const client = await clientWith({ request: async (message: WorkerRequestMessage) => result({ requestId: message.requestId }), subscribe, unsubscribe });
    const first = vi.fn();
    const second = vi.fn();
    const one = await client.subscribe({ tenantIds: [tenantId] }, tenantId, 'health', first);
    const two = await client.subscribe({ tenantIds: [tenantId] }, tenantId, 'health', second);
    expect(subscribe).toHaveBeenCalledOnce();
    subscriptions[0]!({ protocolVersion: 1, type: 'event', tenantId, generation: 1, subscriptionId: subscribe.mock.calls[0]![0].subscriptionId, eventId: 'e1', channel: 'health', payload: 'healthy' });
    expect(first).toHaveBeenCalledWith('healthy', expect.anything());
    expect(second).toHaveBeenCalledWith('healthy', expect.anything());
    subscriptions[0]!({ protocolVersion: 1, type: 'event', tenantId: '00000000-0000-4000-8000-000000000002', generation: 1, subscriptionId: subscribe.mock.calls[0]![0].subscriptionId, eventId: 'e2', channel: 'health', payload: 'leak' });
    expect(first).toHaveBeenCalledTimes(1);
    await one.unsubscribe();
    expect(unsubscribe).not.toHaveBeenCalled();
    await two.unsubscribe();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it('exposes typed client errors rather than raw protocol exceptions', () => {
    expect(new TenantEngineClientError('STALE_RESULT', 'stale')).toBeInstanceOf(TenantEngineClientError);
  });
});
