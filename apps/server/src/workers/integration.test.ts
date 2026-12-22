import { describe, expect, it, vi } from 'vitest';

import { createTenantWorkerIntegration, type WorkerTransportFactory } from './integration';
import type { WorkerRequestMessage, WorkerResultMessage } from './protocol';
import type { NormalizedWorkerLaunchSpec, WorkerHandle, WorkerLaunchContext, WorkerLauncher } from './worker-launcher';

const tenantId = '00000000-0000-4000-8000-000000000001';
const image = 'registry.example/mibbeacon-worker@sha256:' + 'a'.repeat(64);
const spec: NormalizedWorkerLaunchSpec = {
  tenantId,
  image,
  environment: 'production',
  mounts: [{ source: 'mibbeacon-tenant-integration', target: '/tenant', kind: 'tenant-volume' }],
};

class Launcher implements WorkerLauncher {
  nextId = 0;
  readonly stops: string[] = [];

  async launch(value: NormalizedWorkerLaunchSpec, context: WorkerLaunchContext): Promise<WorkerHandle> {
    return { id: `worker-${++this.nextId}`, tenantId: value.tenantId, generation: context.generation };
  }

  async stop(handle: WorkerHandle): Promise<void> { this.stops.push(handle.id); }
}

function result(message: { requestId: string; generation: number }): WorkerResultMessage {
  return {
    protocolVersion: 1,
    type: 'result',
    tenantId,
    generation: message.generation,
    requestId: message.requestId,
    ok: true,
    result: { source: 'injected-transport' },
  };
}

describe('tenant worker integration seam', () => {
  it('routes the typed client through the launcher-bound injected transport', async () => {
    const launcher = new Launcher();
    const request = vi.fn(async (message: WorkerRequestMessage) => result(message));
    const factory: WorkerTransportFactory = {
      create: (_spec, context, handle) => {
        expect(handle.generation).toBe(context.generation);
        return { request };
      },
    };
    const integration = createTenantWorkerIntegration({ launcher, transportFactory: factory });

    await integration.start(spec);
    await expect(integration.client.call({ tenantIds: [tenantId] }, tenantId, 'health.get')).resolves.toEqual({ source: 'injected-transport' });
    expect(request).toHaveBeenCalledOnce();
  });

  it('removes a generation binding on stop instead of routing to stale worker state', async () => {
    const launcher = new Launcher();
    const request = vi.fn(async (message: WorkerRequestMessage) => result(message));
    const close = vi.fn();
    const integration = createTenantWorkerIntegration({ launcher, transportFactory: { create: () => ({ request, close }) } });

    await integration.start(spec);
    await integration.stop(tenantId);
    await expect(integration.client.call({ tenantIds: [tenantId] }, tenantId, 'health.get')).rejects.toMatchObject({ code: 'WORKER_NOT_READY' });
    expect(launcher.stops).toEqual(['worker-1']);
    expect(close).toHaveBeenCalledOnce();
  });

  it('persists lifecycle transitions through the injected control-plane contract', async () => {
    const launcher = new Launcher();
    const states: Array<{ tenantId: string; state: string; generation: number; reason?: string | null }> = [];
    const integration = createTenantWorkerIntegration({
      launcher,
      transportFactory: { create: () => ({ request: async (message: WorkerRequestMessage) => result(message) }) },
      lifecycleStateStore: {
        upsertWorkerLifecycleState: input => { states.push(input); return input; },
      },
    });

    await integration.start(spec);
    await integration.stop(tenantId);

    expect(states.map(state => state.state)).toEqual(['starting', 'ready', 'draining', 'stopped']);
    expect(states.at(-1)).toMatchObject({ tenantId, generation: 1, state: 'stopped', reason: null });
  });
});
