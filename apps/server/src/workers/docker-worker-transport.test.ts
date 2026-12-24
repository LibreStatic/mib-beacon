import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { createWorkerHandshakeSession, openWorkerBootstrap } from './worker-handshake';
import { WorkerSocketServer } from './socket-transport';
import { createDockerWorkerTransportFactory } from './docker-worker-transport';
import { TenantWorkerRuntime } from './worker-main';
import { deriveTenantVolumeName } from './tenant-volume';
import type { NormalizedWorkerLaunchSpec } from './worker-launcher';

const tenantId = '00000000-0000-4000-8000-000000000001';
const imageDigest = `sha256:${'a'.repeat(64)}`;

const spec: NormalizedWorkerLaunchSpec = {
  tenantId,
  image: `registry.example/mibbeacon-worker@${imageDigest}`,
  imageDigest,
  environment: 'production',
  mounts: [{ source: deriveTenantVolumeName(tenantId), target: '/tenant', kind: 'tenant-volume' }],
};

describe('Docker worker transport factory', () => {
  it('connects, bootstraps, and returns only an authenticated socket transport', async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'mibbeacon-docker-transport-'));
    const socketPath = path.join(directory, 'worker.sock');
    const session = createWorkerHandshakeSession({
      tenantId,
      generation: 1,
      challenge: 'H'.repeat(32),
    });
    const runtime = new TenantWorkerRuntime({
      tenantId,
      generation: 1,
      authenticateBootstrap: (message) => openWorkerBootstrap(session, message),
      createEngine: () => ({ dispatch: async (method) => ({ method }), close: async () => {} }),
    });
    const workerServer = new WorkerSocketServer({
      socketPath,
      runtime,
      hello: {
        protocolVersion: 1,
        type: 'hello',
        tenantId,
        generation: 1,
        challenge: session.challenge,
        workerPublicKey: session.workerPublicKey,
      },
    });
    await workerServer.start();
    const deliveredKey = Buffer.alloc(32, 4);
    const keyProvider = vi.fn(() => deliveredKey);
    const factory = createDockerWorkerTransportFactory({
      socketPath: () => socketPath,
      tenantKey: keyProvider,
    });
    const transport = await factory.create(
      spec,
      { protocolVersion: 1, tenantId, generation: 1 },
      { id: 'container', tenantId, generation: 1 },
    );
    try {
      const result = await transport.request({
        protocolVersion: 1,
        type: 'request',
        tenantId,
        generation: 1,
        requestId: 'request-1',
        method: 'health.get',
        args: [],
      });
      expect(result).toMatchObject({ ok: true, requestId: 'request-1' });
      expect(keyProvider).toHaveBeenCalledTimes(1);
      expect(deliveredKey.equals(Buffer.alloc(32))).toBe(true);
    } finally {
      await transport.close?.();
      await workerServer.stop();
    }
  });

  it('rejects a mismatched launcher context before opening a socket', async () => {
    const keyProvider = vi.fn(() => Buffer.alloc(32));
    const factory = createDockerWorkerTransportFactory({
      socketPath: () => '/tmp/not-used.sock',
      tenantKey: keyProvider,
    });
    await expect(
      factory.create(
        spec,
        { protocolVersion: 1, tenantId, generation: 2 },
        { id: 'container', tenantId, generation: 1 },
      ),
    ).rejects.toMatchObject({ code: 'CONTEXT_MISMATCH' });
    expect(keyProvider).not.toHaveBeenCalled();
  });

  it('stops waiting as soon as the worker exits, and names the cause', async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'mibbeacon-docker-transport-'));
    const factory = createDockerWorkerTransportFactory({
      socketPath: () => path.join(directory, 'never-created.sock'),
      tenantKey: () => Buffer.alloc(32),
    });
    const startedAt = Date.now();
    await expect(
      factory.create(
        spec,
        { protocolVersion: 1, tenantId, generation: 1 },
        { id: 'container', tenantId, generation: 1, exited: Promise.resolve('exit 1') },
      ),
    ).rejects.toMatchObject({
      code: 'BOOTSTRAP_FAILED',
      message: expect.stringMatching(/^Docker worker bootstrap failed \([A-Z_]+\)\.$/),
    });
    expect(Date.now() - startedAt).toBeLessThan(5_000);
  });
});
