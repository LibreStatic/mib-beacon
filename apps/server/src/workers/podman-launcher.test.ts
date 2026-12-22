import { describe, expect, it } from 'vitest';

import { buildPodmanLaunchPlan, PodmanLauncherError, PodmanWorkerLauncher } from './podman-launcher';
import { deriveTenantVolumeName } from './tenant-volume';
import type { NormalizedWorkerLaunchSpec } from './worker-launcher';

const tenantId = '00000000-0000-4000-8000-000000000001';
const imageDigest = 'sha256:' + 'a'.repeat(64);
const context = { protocolVersion: 1 as const, tenantId, generation: 1 };

function spec(overrides: Partial<NormalizedWorkerLaunchSpec> = {}): NormalizedWorkerLaunchSpec {
  return {
    tenantId,
    image: `registry.example/mibbeacon-worker@${imageDigest}`,
    imageDigest,
    environment: 'production',
    mounts: [{ source: deriveTenantVolumeName(tenantId), target: '/tenant', kind: 'tenant-volume' }],
    ...overrides,
  };
}

describe('Podman worker launcher', () => {
  it('builds a rootless, non-root, read-only, single-volume launch plan', () => {
    const plan = buildPodmanLaunchPlan(spec(), context, { workerImage: 'unused', runtimeSocket: '/run/user/1000/mibbeacon-podman.sock', network: 'mibbeacon-workers' });
    expect(plan.security).toMatchObject({ rootless: true, user: '10001:10001', readOnlyRoot: true, capDrop: 'ALL', noNewPrivileges: true });
    expect(plan.argv).toContain('--read-only');
    expect(plan.argv).toContain(`${deriveTenantVolumeName(tenantId)}:/tenant:rw`);
    expect(plan.argv.join(' ')).not.toMatch(/control\.db|runtime\.sock|docker\.sock/i);
  });

  it('rejects mutable images, host/sibling volumes, and runtime sockets', () => {
    expect(() => buildPodmanLaunchPlan(spec({ image: 'registry.example/mibbeacon-worker:latest', imageDigest: undefined }), context, { workerImage: 'unused', runtimeSocket: '/run/user/1000/mibbeacon-podman.sock', network: 'workers' })).toThrowError(/digest/i);
    expect(() => buildPodmanLaunchPlan(spec({ mounts: [{ source: '/host', target: '/tenant', kind: 'tenant-volume' }] }), context, { workerImage: 'unused', runtimeSocket: '/run/user/1000/mibbeacon-podman.sock', network: 'workers' })).toThrowError(/host|volume/i);
    expect(() => new PodmanWorkerLauncher({ workerImage: 'unused', runtimeSocket: '/run/podman/podman.sock', network: 'workers' })).toThrowError(PodmanLauncherError);
  });
});
