import { describe, expect, it } from 'vitest';

import { Supervisor } from './supervisor';
import { InProcessTenantWorkerTransport } from './in-process-transport';
import { TenantEngineClient } from './tenant-engine-client';
import type { NormalizedWorkerLaunchSpec, WorkerHandle, WorkerLaunchContext, WorkerLauncher } from './worker-launcher';
import type { TenantWorkerEngine } from './worker-main';

const tenantId = '00000000-0000-4000-8000-000000000001';
const image = 'registry.example/mibbeacon-worker@sha256:' + 'a'.repeat(64);
const spec: NormalizedWorkerLaunchSpec = {
  tenantId,
  image,
  environment: 'production',
  mounts: [{ source: 'mibbeacon-tenant-in-process', target: '/tenant', kind: 'tenant-volume' }],
};

class Launcher implements WorkerLauncher {
  async launch(value: NormalizedWorkerLaunchSpec, context: WorkerLaunchContext): Promise<WorkerHandle> {
    return { id: 'worker-1', tenantId: value.tenantId, generation: context.generation };
  }
}

class Engine implements TenantWorkerEngine {
  async dispatch(method: 'health.get' | 'mibs.list' | 'mibs.search' | 'resolver.resolve' | 'automation.run' | 'tools.run'): Promise<unknown> {
    return { method };
  }
  async close(): Promise<void> {}
}

async function setup() {
  const transport = new InProcessTenantWorkerTransport({
    tenantId,
    generation: 1,
    authenticateBootstrap: () => Buffer.alloc(32, 1),
    createEngine: () => new Engine(),
  });
  await transport.runtime.receive({ protocolVersion: 1, type: 'bootstrap', tenantId, generation: 1, challenge: 'test', keyEnvelope: 'sealed' });
  const supervisor = new Supervisor({ launcher: new Launcher() });
  await supervisor.start(spec);
  return new TenantEngineClient(supervisor, transport);
}

describe('in-process tenant worker transport', () => {
  it('connects the typed client to the authenticated runtime without raw process access', async () => {
    const client = await setup();
    await expect(client.call({ tenantIds: [tenantId] }, tenantId, 'health.get')).resolves.toEqual({ method: 'health.get' });
  });
});
