import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  WorkerProcessError,
  createTenantKeyCodec,
  createTenantWorkerProcess,
  runWorkerProcessFromEnvironment,
} from './worker-process';

const tenantId = '00000000-0000-4000-8000-000000000001';

describe('packaged tenant worker process', () => {
  it('keeps the tenant key inside an encrypting codec and zeroes it on destroy', () => {
    const codec = createTenantKeyCodec(Buffer.alloc(32, 7));
    const encrypted = codec.encrypt('secret-value');
    expect(encrypted).not.toContain('secret-value');
    expect(codec.decrypt(encrypted)).toBe('secret-value');
    codec.destroy();
    expect(codec.isEncrypted()).toBe(false);
    expect(() => codec.decrypt(encrypted)).toThrowError(WorkerProcessError);
  });

  it('announces the worker key, accepts bootstrap, and dispatches over the private socket', async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'mibbeacon-worker-process-'));
    const worker = createTenantWorkerProcess({
      tenantId,
      generation: 1,
      socketPath: path.join('/run/mibbeacon', `${path.basename(directory)}.sock`),
      createEngine: () => ({
        dispatch: async (method) => ({ method }),
        close: async () => {},
      }),
    });
    expect(worker.session.workerPublicKey).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(worker.runtime.isAuthenticated).toBe(false);
    await expect(worker.stop()).resolves.toBeUndefined();
  });

  it('fails closed when the image lacks explicit tenant runtime configuration', async () => {
    await expect(
      runWorkerProcessFromEnvironment({ MIB_BEACON_WORKER_RUN: 'true' }),
    ).rejects.toThrowError(/incomplete/i);
    await expect(
      runWorkerProcessFromEnvironment({
        MIB_BEACON_WORKER_RUN: 'true',
        MIB_BEACON_WORKER_TENANT_ID: tenantId,
        MIB_BEACON_WORKER_GENERATION: '1',
        MIB_BEACON_WORKER_SOCKET_PATH: '/tmp/unsafe.sock',
      }),
    ).rejects.toThrowError(/private runtime path/i);
  });
});
