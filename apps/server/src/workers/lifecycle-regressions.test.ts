import { lstat, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ENGINE_METHODS } from '@mibbeacon/core/bridge';
import { DENIED_ENGINE_METHODS, requiredPermissions } from '../events/engine-methods';
import { resolveDaemonTrust } from './daemon-probe';
import { createDockerCliExecutor } from './docker-runtime';
import { buildDockerLaunchPlan } from './docker-launcher';
import { createTenantWorkerIntegration, type WorkerBoundTransport } from './integration';
import { WorkerSocketServer, SocketTenantEngineTransport } from './socket-transport';
import { Supervisor } from './supervisor';
import { deriveTenantVolumeName } from './tenant-volume';
import { TenantWorkerRuntime } from './worker-main';

const tenantId = '00000000-0000-4000-8000-000000000001';
const image = `registry.example/worker@sha256:${'a'.repeat(64)}`;
const spec = {
  tenantId,
  image,
  imageDigest: `sha256:${'a'.repeat(64)}`,
  environment: 'production' as const,
  mounts: [
    { source: deriveTenantVolumeName(tenantId), target: '/tenant', kind: 'tenant-volume' as const },
  ],
};
const launcher = {
  launch: async (_spec: unknown, context: { tenantId: string; generation: number }) => ({
    id: `w${context.generation}`,
    tenantId: context.tenantId,
    generation: context.generation,
  }),
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

const cleanups: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});
async function directory() {
  const value = await mkdtemp(path.join(os.tmpdir(), 'mib-life-'));
  cleanups.push(() => rm(value, { recursive: true, force: true }));
  return value;
}

describe('worker lifecycle regressions', () => {
  it('waits for a socket that appears after the first connection attempt', async () => {
    const socketPath = path.join(await directory(), 'worker.sock');
    const client = new SocketTenantEngineTransport({ socketPath });
    const runtime = new TenantWorkerRuntime({
      tenantId,
      generation: 1,
      authenticateBootstrap: () => Buffer.alloc(32),
      createEngine: () => ({ dispatch: async () => null, close: async () => {} }),
    });
    const server = new WorkerSocketServer({
      socketPath,
      runtime,
      hello: {
        protocolVersion: 1,
        type: 'hello',
        tenantId,
        generation: 1,
        challenge: 'c',
        workerPublicKey: 'k',
      },
    });
    const hello = client.waitForHello(5_000);
    await new Promise((resolve) => setTimeout(resolve, 200));
    await server.start();
    cleanups.push(async () => {
      client.close();
      await server.stop();
    });
    await expect(hello).resolves.toMatchObject({ tenantId });
    expect((await lstat(socketPath)).mode & 0o777).toBe(0o660);
  });

  it('fails the handshake without an unhandled rejection when the socket never appears', async () => {
    const client = new SocketTenantEngineTransport({
      socketPath: path.join(await directory(), 'missing.sock'),
    });
    await expect(client.waitForHello(150)).rejects.toThrow(/ENOENT|timed out/);
    await settle();
  });

  it.each(['exit', 'disconnect', 'probe'] as const)(
    'restarts a worker whose death is reported by %s',
    async (signal) => {
      let exit!: (reason: string) => void;
      let disconnect!: () => void;
      let healthy = true;
      const integration = createTenantWorkerIntegration({
        healthCheckIntervalMs: signal === 'probe' ? 10 : 0,
        launcher: {
          launch: async (_spec, context) => ({
            ...(await launcher.launch(_spec, context)),
            exited: new Promise<string>((resolve) => {
              exit = resolve;
            }),
          }),
        },
        transportFactory: {
          create: () =>
            ({
              request: async (message) => {
                if (!healthy) throw new Error('gone');
                return { ...message, type: 'result' as const, ok: true, result: null };
              },
              onDisconnect: (listener: () => void) => {
                disconnect = listener;
              },
            }) as WorkerBoundTransport,
        },
      });
      cleanups.push(() => integration.shutdown());
      await integration.start(spec);
      if (signal === 'exit') exit('worker container exited with status 137');
      else if (signal === 'disconnect') disconnect();
      else healthy = false;
      await vi.waitFor(() =>
        expect(integration.supervisor.getWorker(tenantId)).toMatchObject({ state: 'backoff' }),
      );
    },
  );

  it('never lets a lazy start skip crash backoff, even for an appliance admin', async () => {
    const supervisor = new Supervisor({ launcher, initialGeneration: () => 41 });
    cleanups.push(() => supervisor.shutdown());
    expect((await supervisor.start(spec)).generation).toBe(42);
    await supervisor.reportCrash(tenantId);
    await expect(supervisor.start(spec, { applianceAdmin: true })).rejects.toMatchObject({
      code: 'BACKOFF',
    });
    await expect(supervisor.retry(tenantId, { applianceAdmin: true })).resolves.toMatchObject({
      state: 'ready',
    });
  });

  it('shares the IPC directory with the worker group and removes stale containers first', async () => {
    const root = await directory();
    const plan = buildDockerLaunchPlan(
      spec,
      { protocolVersion: 1, tenantId, generation: 1 },
      {
        workerImage: image,
        network: 'mib',
        networkPerTenant: true,
        applianceScope: 'scope',
        ipcRoot: root,
        rootless: true,
      },
    );
    expect(plan.argv).toContain(`mib-${tenantId}`);
    expect(plan.argv).toContain('io.mibbeacon.appliance=scope');
    const order: string[] = [];
    const executor = createDockerCliExecutor({
      daemonTrust: 'rootless',
      ipcGroupId: process.getgid!(),
      ensureTenantVolume: async () => {},
      resolveWorkerContext: () => ({ tenantId, generation: 1 }),
      prepareLaunch: async () => {
        order.push('prepare');
      },
      spawnProcess: (() => {
        order.push('run');
        throw new Error('no docker here');
      }) as never,
    });
    await expect(executor(plan)).rejects.toMatchObject({ code: 'DOCKER_SPAWN_FAILED' });
    expect(order).toEqual(['prepare', 'run']);
    expect((await lstat(`${root}/${tenantId}`)).mode & 0o7777).toBe(0o2770);
  });

  it('trusts the daemon report and refuses rootful without the opt-in', async () => {
    const daemon = (options: string[]) => async () => ({
      code: 0,
      stdout: JSON.stringify(options),
      stderr: '',
    });
    await expect(
      resolveDaemonTrust(daemon(['name=seccomp,profile=builtin', 'name=rootless']), false),
    ).resolves.toEqual({ trust: 'rootless', warnings: [] });
    await expect(resolveDaemonTrust(daemon(['name=seccomp']), false)).rejects.toThrow(/rootful/);
    const rootful = await resolveDaemonTrust(daemon(['name=seccomp']), true);
    expect(rootful.trust).toBe('rootful');
    expect(rootful.warnings.join()).toContain('root');
  });

  it('classifies every engine method and denies unknown ones', () => {
    for (const method of Object.keys(ENGINE_METHODS))
      expect(
        requiredPermissions(method, []) !== null || DENIED_ENGINE_METHODS.has(method),
        method,
      ).toBe(true);
    expect(requiredPermissions('anything.else', [])).toBeNull();
    expect(requiredPermissions('automation.profiles.save', [{ kind: 'shell-script' }])).toContain(
      'tenant.actions.arbitrary',
    );
  });
});
