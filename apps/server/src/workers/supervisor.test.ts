import { describe, expect, it } from 'vitest';

import {
  Supervisor,
  SupervisorError,
} from './supervisor';
import {
  WorkerLaunchSpecError,
  type NormalizedWorkerLaunchSpec,
  type WorkerHandle,
  type WorkerLaunchContext,
  type WorkerLauncher,
  validateWorkerLaunchSpec,
} from './worker-launcher';

const tenantId = '00000000-0000-4000-8000-000000000001';
const otherTenantId = '00000000-0000-4000-8000-000000000002';
const image = 'registry.example/mibbeacon-worker@sha256:' + 'a'.repeat(64);

function spec(id = tenantId): NormalizedWorkerLaunchSpec {
  return {
    tenantId: id,
    image,
    environment: 'production',
    mounts: [{ source: `mibbeacon-tenant-${id.slice(-8)}`, target: '/tenant', kind: 'tenant-volume' }],
  };
}

class FakeLauncher implements WorkerLauncher {
  nextId = 0;
  launches: WorkerLaunchContext[] = [];
  drains: string[] = [];
  stops: string[] = [];
  hangingDrain = false;

  async launch(launchSpec: NormalizedWorkerLaunchSpec, context: WorkerLaunchContext): Promise<WorkerHandle> {
    this.launches.push(context);
    return { id: `worker-${++this.nextId}`, tenantId: launchSpec.tenantId, generation: context.generation };
  }

  async drain(handle: WorkerHandle): Promise<void> {
    this.drains.push(handle.id);
    if (this.hangingDrain) await new Promise<void>(() => undefined);
  }

  async stop(handle: WorkerHandle): Promise<void> { this.stops.push(handle.id); }
}

async function startSupervisor(launcher = new FakeLauncher(), options: Partial<ConstructorParameters<typeof Supervisor>[0]> = {}) {
  const supervisor = new Supervisor({ launcher, ...options });
  await supervisor.start(spec());
  return { supervisor, launcher };
}

describe('worker launch policy', () => {
  it('requires one pinned production image and one managed tenant volume', () => {
    expect(() => validateWorkerLaunchSpec({ ...spec(), mounts: [] })).toThrowError(WorkerLaunchSpecError);
    expect(() => validateWorkerLaunchSpec({ ...spec(), mounts: [{ source: '/host', target: '/tenant', kind: 'tenant-volume' }] })).toThrowError(/host|filesystem/i);
    expect(() => validateWorkerLaunchSpec({ ...spec(), mounts: [{ source: 'mibbeacon-tenant-x', target: '/tenant', kind: 'ipc' }] })).toThrowError(/tenant volume/i);
    expect(() => validateWorkerLaunchSpec({ ...spec(), image: 'registry.example/mibbeacon-worker:latest', imageDigest: undefined })).toThrowError(/digest/i);
    expect(() => validateWorkerLaunchSpec({ ...spec(), tenantId: otherTenantId, hostMounts: [{ source: '/host', target: '/tenant' }] })).toThrowError(/mount/i);
  });
});

describe('worker supervisor', () => {
  it('enforces active, pending, concurrent, and subscriber quotas', async () => {
    const { supervisor } = await startSupervisor(new FakeLauncher(), {
      maxPendingRequests: 1,
      maxConcurrentRequests: 1,
      maxSubscribers: 1,
    });
    const lease = supervisor.acquireRequest(tenantId);
    expect(() => supervisor.acquireRequest(tenantId)).toThrowError(SupervisorError);
    lease.release();
    supervisor.queueRequest(tenantId);
    expect(() => supervisor.queueRequest(tenantId)).toThrowError(/pending/i);
    supervisor.beginRequest(tenantId);
    supervisor.completeRequest(tenantId);
    supervisor.addSubscriber(tenantId, 'sub-1');
    expect(() => supervisor.addSubscriber(tenantId, 'sub-2')).toThrowError(/subscriber/i);
    supervisor.removeSubscriber(tenantId, 'sub-1');
    expect(() => supervisor.beginRequest(tenantId)).toThrowError(/pending/i);
  });

  it('applies crash backoff and quarantines after five crashes in the window', async () => {
    let now = 1_000;
    const scheduled: Array<{ callback: () => void; delay: number }> = [];
    const launcher = new FakeLauncher();
    const { supervisor } = await startSupervisor(launcher, {
      now: () => now,
      setTimeout: (callback, delay) => {
        scheduled.push({ callback, delay });
        return scheduled.length as unknown as ReturnType<typeof setTimeout>;
      },
      clearTimeout: () => undefined,
    });

    for (const expected of [1_000, 5_000, 30_000, 120_000]) {
      await supervisor.reportCrash(tenantId, 'crashed');
      const snapshot = supervisor.getWorker(tenantId)!;
      expect(snapshot.state).toBe('backoff');
      expect(snapshot.backoffMs).toBe(expected);
      now += expected;
      scheduled.at(-1)!.callback();
      await new Promise<void>((resolve) => setImmediate(resolve));
      if (expected !== 120_000) {
        const current = supervisor.getWorker(tenantId)!;
        expect(current.state).toBe('ready');
      }
    }
    await supervisor.reportCrash(tenantId, 'crashed');
    expect(supervisor.getWorker(tenantId)!.state).toBe('quarantined');
    await expect(supervisor.start(spec())).rejects.toThrowError(/quarantined/i);
    await expect(supervisor.retry(tenantId)).rejects.toThrowError(/admin/i);
    await supervisor.retry(tenantId, { applianceAdmin: true });
    expect(supervisor.getWorker(tenantId)!.state).toBe('ready');
  });

  it('returns forced and uncertain tenants when shutdown exceeds its deadline', async () => {
    const launcher = new FakeLauncher();
    launcher.hangingDrain = true;
    const { supervisor } = await startSupervisor(launcher, { shutdownTimeoutMs: 0 });
    const lease = supervisor.acquireRequest(tenantId);
    const result = await supervisor.shutdown(0);
    lease.release();
    expect(result.forcedTenantIds).toContain(tenantId);
    expect(result.uncertainTenantIds).toContain(tenantId);
    expect(result.stoppedTenantIds).toContain(tenantId);
  });

  it('rejects new starts once supervisor shutdown begins', async () => {
    const { supervisor } = await startSupervisor();
    await supervisor.shutdown();
    await expect(supervisor.start(spec(otherTenantId))).rejects.toMatchObject({ code: 'SUPERVISOR_CLOSED' });
  });
});
