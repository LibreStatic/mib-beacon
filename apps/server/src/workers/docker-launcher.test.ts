import { describe, expect, it, vi } from 'vitest';

import { buildDockerLaunchPlan, DockerWorkerLauncher } from './docker-launcher';
import { deriveTenantVolumeName } from './tenant-volume';
import type { NormalizedWorkerLaunchSpec } from './worker-launcher';

const tenantId = '00000000-0000-4000-8000-000000000001';
const imageDigest = 'sha256:' + 'a'.repeat(64);
const context = { protocolVersion: 1 as const, tenantId, generation: 1 };
const rootlessOptions = {
  workerImage: 'unused',
  network: 'mibbeacon-workers',
  ipcRoot: '/tmp/mibbeacon-worker-ipc',
  rootless: true as const,
  runtimeMode: 'rootless' as const,
};
const rootfulOptions = {
  workerImage: 'unused',
  network: 'mibbeacon-workers',
  ipcRoot: '/tmp/mibbeacon-worker-ipc',
  rootless: false as const,
  runtimeMode: 'rootful' as const,
  allowRootful: true as const,
};

function spec(overrides: Partial<NormalizedWorkerLaunchSpec> = {}): NormalizedWorkerLaunchSpec {
  return {
    tenantId,
    image: `registry.example/mibbeacon-worker@${imageDigest}`,
    imageDigest,
    environment: 'production',
    mounts: [
      { source: deriveTenantVolumeName(tenantId), target: '/tenant', kind: 'tenant-volume' },
    ],
    ...overrides,
  };
}

describe('Docker worker launcher', () => {
  it('builds a rootless-declared, non-root, read-only, limited single-volume plan', () => {
    const plan = buildDockerLaunchPlan(spec(), context, rootlessOptions);
    expect(plan.security).toMatchObject({
      runtime: 'docker',
      runtimeMode: 'rootless',
      rootless: true,
      rootful: false,
      rootlessCapability: 'required',
      rootfulAuthorization: 'not-applicable',
      isolation: 'requires-docker-rootless',
      user: '10001:10001',
      readOnlyRoot: true,
      capDrop: 'ALL',
      noNewPrivileges: true,
      pidsLimit: 128,
    });
    expect(plan.argv).toEqual(
      expect.arrayContaining([
        '--read-only',
        '--cap-drop=ALL',
        '--security-opt=no-new-privileges',
        '--pids-limit',
        '128',
        '--memory',
        '512m',
        '--cpus',
        '1',
      ]),
    );
    expect(plan.argv).toContain(`${deriveTenantVolumeName(tenantId)}:/tenant:rw`);
    expect(plan.argv).toContain(
      `type=bind,src=/tmp/mibbeacon-worker-ipc/${tenantId},dst=/run/mibbeacon,rw`,
    );
    expect(plan.argv.join(' ')).not.toMatch(
      /control\.db|runtime\.sock|docker\.sock|var\/run\/docker/i,
    );
  });

  it('accepts an explicitly authorized rootful Docker daemon without weakening worker hardening', () => {
    const plan = buildDockerLaunchPlan(spec(), context, rootfulOptions);
    expect(plan.security).toMatchObject({
      runtime: 'docker',
      runtimeMode: 'rootful',
      rootless: false,
      rootful: true,
      rootlessCapability: 'not-required',
      rootfulAuthorization: 'explicit',
      isolation: 'requires-docker-rootful',
      user: '10001:10001',
      readOnlyRoot: true,
      capDrop: 'ALL',
      noNewPrivileges: true,
      pidsLimit: 128,
    });
    expect(plan.argv).toEqual(
      expect.arrayContaining([
        '--user',
        '10001:10001',
        '--read-only',
        '--cap-drop=ALL',
        '--security-opt=no-new-privileges',
        '--pids-limit',
        '128',
        '--memory',
        '512m',
        '--cpus',
        '1',
      ]),
    );
    expect(plan.argv).toContain(`${deriveTenantVolumeName(tenantId)}:/tenant:rw`);
    expect(plan.argv).toContain(
      `type=bind,src=/tmp/mibbeacon-worker-ipc/${tenantId},dst=/run/mibbeacon,rw`,
    );
    expect(plan.argv.join(' ')).not.toMatch(
      /--privileged|control\.db|runtime\.sock|docker\.sock|var\/run\/docker/i,
    );
  });

  it('reuses launch-spec validation and rejects unsafe or mutable requests', () => {
    expect(() =>
      buildDockerLaunchPlan(
        spec({ image: 'registry.example/mibbeacon-worker:latest', imageDigest: undefined }),
        context,
        rootlessOptions,
      ),
    ).toThrowError(/digest/i);
    expect(() =>
      buildDockerLaunchPlan(
        spec({ mounts: [{ source: '/host', target: '/tenant', kind: 'tenant-volume' }] }),
        context,
        rootlessOptions,
      ),
    ).toThrowError(/host|volume/i);
    expect(
      () =>
        new DockerWorkerLauncher({ ...rootlessOptions, rootless: false, runtimeMode: 'rootful' }),
    ).toThrowError(/allowRootful/i);
    expect(() => new DockerWorkerLauncher({ ...rootlessOptions, allowRootful: true })).toThrowError(
      /rootful/i,
    );
    expect(
      () => new DockerWorkerLauncher({ ...rootfulOptions, runtimeMode: 'rootless' }),
    ).toThrowError(/runtimeMode/i);
    expect(() =>
      buildDockerLaunchPlan(spec(), context, {
        ...rootlessOptions,
        memoryLimit: '512m;--privileged',
      }),
    ).toThrowError(/memory/i);
  });

  it('keeps execution injectable while exposing the declared runtime mode', async () => {
    const execute = vi.fn(async () => ({ id: 'worker-1', tenantId, generation: 1 }));
    const launcher = new DockerWorkerLauncher({ ...rootfulOptions, execute });
    await expect(launcher.launch(spec(), context)).resolves.toMatchObject({ id: 'worker-1' });
    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({
        security: expect.objectContaining({
          runtimeMode: 'rootful',
          isolation: 'requires-docker-rootful',
          rootfulAuthorization: 'explicit',
        }),
      }),
    );
  });
});
