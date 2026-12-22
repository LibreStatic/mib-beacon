import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ControlPlaneStore } from '@mibbeacon/control-plane';
import { createDockerTenantWorkerIntegration } from './docker-tenant-integration';

let directory: string | undefined;
afterEach(async () => {
  if (directory) await rm(directory, { recursive: true, force: true });
});

describe('unclean shutdown', () => {
  it('refuses an IPC root too long for a Unix socket address', () => {
    const controlPlane = new ControlPlaneStore();
    expect(() =>
      createDockerTenantWorkerIntegration({
        controlPlane,
        tenantKeyMasterKey: Buffer.alloc(32),
        workerImage: `registry.example/worker@sha256:${'a'.repeat(64)}`,
        network: 'mib',
        ipcRoot: `/srv/${'x'.repeat(60)}`,
        daemonTrust: 'rootless',
      }),
    ).toThrow(/at most 58 bytes/);
    controlPlane.close();
  });

  it('removes orphaned worker containers and resets persisted states', async () => {
    directory = await mkdtemp(path.join(os.tmpdir(), 'mib-reconcile-'));
    const log = path.join(directory, 'calls');
    const docker = path.join(directory, 'docker');
    await writeFile(
      docker,
      `#!/bin/sh\necho "$@" >> '${log}'\nif [ "$1" = ps ]; then echo orphan1; echo orphan2; fi\n`,
    );
    await chmod(docker, 0o700);
    const controlPlane = new ControlPlaneStore();
    const tenant = controlPlane.createTenant({ slug: 'lab', name: 'Lab' });
    controlPlane.upsertWorkerLifecycleState({ tenantId: tenant.id, state: 'ready', generation: 7 });
    const workers = createDockerTenantWorkerIntegration({
      controlPlane,
      tenantKeyMasterKey: Buffer.alloc(32),
      workerImage: `registry.example/worker@sha256:${'a'.repeat(64)}`,
      network: 'mib',
      ipcRoot: directory,
      daemonTrust: 'rootless',
      dockerBinary: docker,
      healthCheckIntervalMs: 0,
    });
    await workers.reconcile();
    const calls = await readFile(log, 'utf8');
    expect(calls).toContain('ps --all --quiet --filter label=io.mibbeacon.appliance=');
    expect(calls).toContain('rm --force orphan1');
    expect(calls).toContain('rm --force orphan2');
    expect(controlPlane.getWorkerLifecycleState(tenant.id)).toMatchObject({
      state: 'stopped',
      generation: 7,
    });
    controlPlane.close();
  });
});
