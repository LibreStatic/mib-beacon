import { describe, expect, it } from 'vitest';

import type { ControlPlaneStore } from '@mibbeacon/control-plane';

import {
  createDockerTenantWorkerIntegration,
  createDockerTenantWorkerSpec,
  DockerTenantWorkerIntegrationError,
} from './docker-tenant-integration';
import { deriveTenantVolumeName } from './tenant-volume';

const tenantId = '00000000-0000-4000-8000-000000000001';
const image = `registry.example/mibbeacon-worker@sha256:${'a'.repeat(64)}`;

describe('Docker tenant worker composition', () => {
  it('creates a production spec with only the derived tenant volume', () => {
    expect(createDockerTenantWorkerSpec(tenantId, image)).toEqual({
      tenantId,
      image,
      imageDigest: `sha256:${'a'.repeat(64)}`,
      environment: 'production',
      mounts: [
        {
          source: deriveTenantVolumeName(tenantId),
          target: '/tenant',
          kind: 'tenant-volume',
        },
      ],
    });
  });

  it('requires a digest before composing a Docker integration', () => {
    const controlPlane = {} as ControlPlaneStore;
    expect(() =>
      createDockerTenantWorkerIntegration({
        controlPlane,
        tenantKeyMasterKey: Buffer.alloc(32),
        workerImage: 'mibbeacon-worker:local',
        network: 'mibbeacon-workers',
        ipcRoot: '/tmp/mibbeacon-worker-ipc',
        daemonTrust: 'rootful',
        allowRootful: true,
      }),
    ).toThrowError(DockerTenantWorkerIntegrationError);
  });

  it('composes the explicitly authorized rootful path without launching it eagerly', () => {
    const controlPlane = {} as ControlPlaneStore;
    const integration = createDockerTenantWorkerIntegration({
      controlPlane,
      tenantKeyMasterKey: Buffer.alloc(32),
      workerImage: image,
      network: 'mibbeacon-workers',
      ipcRoot: '/tmp/mibbeacon-worker-ipc',
      daemonTrust: 'rootful',
      allowRootful: true,
    });
    expect(integration.supervisor.size).toBe(0);
  });
});

