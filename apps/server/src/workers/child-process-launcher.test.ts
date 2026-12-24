import { describe, expect, it, vi } from 'vitest';
import type { ChildProcess, spawn as spawnFunction } from 'node:child_process';

import { ChildProcessLauncherError, ChildProcessWorkerLauncher } from './child-process-launcher';
import type { NormalizedWorkerLaunchSpec } from './worker-launcher';

const tenantId = '00000000-0000-4000-8000-000000000001';
const image = 'registry.example/mibbeacon-worker@sha256:' + 'a'.repeat(64);
const spec: NormalizedWorkerLaunchSpec = {
  tenantId,
  image,
  environment: 'development',
  mounts: [{ source: 'mibbeacon-tenant-opaque', target: '/tenant', kind: 'tenant-volume' }],
};

describe('child-process worker launcher', () => {
  it('fails closed unless unsafe single-tenant development mode is explicit', () => {
    expect(() => new ChildProcessWorkerLauncher({ workerEntry: '/worker.cjs' })).toThrowError(ChildProcessLauncherError);
    expect(() => new ChildProcessWorkerLauncher({ workerEntry: '/worker.cjs', unsafeSingleTenantDev: true, tenantCount: 2, production: false })).toThrowError(/single-tenant/i);
    expect(() => new ChildProcessWorkerLauncher({ workerEntry: '/worker.cjs', unsafeSingleTenantDev: true, tenantCount: 1, production: true })).toThrowError(/single-tenant/i);
  });

  it('spawns with a minimal non-secret environment and no tenant key or control mounts', async () => {
    const child = {
      pid: 123,
      connected: true,
      once: vi.fn((event: string, callback: () => void) => { if (event === 'exit') (child as { onExit?: () => void }).onExit = callback; return child; }),
      send: vi.fn((_message: string, callback: (error?: Error) => void) => callback()),
      kill: vi.fn(),
    } as unknown as ChildProcess & { onExit?: () => void };
    const spawnMock = vi.fn(() => child);
    const spawnProcess = spawnMock as unknown as typeof spawnFunction;
    const launcher = new ChildProcessWorkerLauncher({ workerEntry: '/worker.cjs', unsafeSingleTenantDev: true, tenantCount: 1, production: false, spawnProcess });
    const handle = await launcher.launch(spec, { protocolVersion: 1, tenantId, generation: 1 });
    expect(handle.tenantId).toBe(tenantId);
    expect(spawnMock).toHaveBeenCalledWith(process.execPath, ['/worker.cjs'], expect.objectContaining({ env: { NODE_ENV: 'production', PATH: expect.any(String), LANG: expect.any(String) }, stdio: ['ignore', 'ignore', 'ignore', 'ipc'] }));
    expect(JSON.stringify(spawnMock.mock.calls[0])).not.toMatch(/key|secret|token|control\.db|runtime\.sock/i);
  });
});
