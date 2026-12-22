import { EventEmitter } from 'node:events';

import { describe, expect, it, vi } from 'vitest';

import { createDockerCliExecutor, DockerRuntimeError, runDockerLaunchPlan } from './docker-runtime';
import type { DockerLaunchPlan } from './docker-launcher';
import { deriveTenantVolumeName } from './tenant-volume';
import type { DockerDaemonTrust } from './docker-runtime';

const tenantId = '00000000-0000-4000-8000-000000000001';
const image = 'registry.example/mibbeacon-worker@sha256:' + 'a'.repeat(64);
const plan: DockerLaunchPlan = {
  argv: [
    'run',
    '--rm',
    '--detach',
    '--name',
    `mibbeacon-worker-${tenantId}`,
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
    '--network',
    'mibbeacon-workers',
    '--volume',
    `${deriveTenantVolumeName(tenantId)}:/tenant:rw`,
    '--mount',
    `type=bind,src=/tmp/mibbeacon-worker-ipc/${tenantId},dst=/run/mibbeacon`,
    '--env',
    'MIB_BEACON_WORKER_RUN=true',
    '--env',
    `MIB_BEACON_WORKER_TENANT_ID=${tenantId}`,
    '--env',
    'MIB_BEACON_WORKER_GENERATION=1',
    image,
  ],
  security: {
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
    memoryLimit: '512m',
    cpuLimit: '1',
    ipcSource: `/tmp/mibbeacon-worker-ipc/${tenantId}`,
    ipcTarget: '/run/mibbeacon',
  },
};

class FakeChild extends EventEmitter {
  readonly stdout = new EventEmitter();
  readonly stderr = new EventEmitter();
  readonly kill = vi.fn((_signal: NodeJS.Signals) => true);
}

function spawnSequence(children: FakeChild[]) {
  return vi.fn((_binary: string, _argv: readonly string[]) => {
    const child = children.shift();
    if (!child) throw new Error('unexpected docker call');
    return child;
  });
}

function complete(child: FakeChild, stdout = 'a'.repeat(64), code: number | null = 0): void {
  setImmediate(() => {
    if (stdout) child.stdout.emit('data', stdout);
    child.emit('close', code, null);
  });
}

function options(daemonTrust: DockerDaemonTrust = 'rootful') {
  return {
    daemonTrust,
    runTimeoutMs: 50,
    stopTimeoutMs: 30,
    cleanupTimeoutMs: 30,
    killGraceMs: 5,
  } as const;
}

describe('Docker CLI runtime', () => {
  it.each(['rootful', 'rootless'] as const)(
    'requires an explicit %s trust declaration and passes shell-free argv',
    async (daemonTrust) => {
      const selectedPlan: DockerLaunchPlan =
        daemonTrust === 'rootful'
          ? plan
          : {
              ...plan,
              security: {
                ...plan.security,
                runtimeMode: 'rootless',
                rootless: true,
                rootful: false,
                rootlessCapability: 'required',
                rootfulAuthorization: 'not-applicable',
                isolation: 'requires-docker-rootless',
              },
            };
      const child = new FakeChild();
      const spawnProcess = spawnSequence([child]);
      const promise = runDockerLaunchPlan(selectedPlan, { ...options(daemonTrust), spawnProcess });
      complete(child);

      await expect(promise).resolves.toEqual({ containerId: 'a'.repeat(64) });
      expect(spawnProcess).toHaveBeenCalledWith(
        'docker',
        selectedPlan.argv,
        expect.objectContaining({ shell: false, stdio: ['ignore', 'pipe', 'pipe'] }),
      );
      expect(JSON.stringify(spawnProcess.mock.calls[0])).not.toMatch(
        /docker\.sock|var\/run\/docker/i,
      );
    },
  );

  it('rejects an implicit trust mode and unsafe binary before spawning', async () => {
    await expect(
      runDockerLaunchPlan(plan, { ...options(), daemonTrust: undefined as never }),
    ).rejects.toMatchObject({ code: 'INVALID_OPTIONS' });
    await expect(
      runDockerLaunchPlan(plan, { ...options(), dockerBinary: '/tmp/docker;rm' }),
    ).rejects.toMatchObject({ code: 'INVALID_BINARY' });
  });

  it('rejects socket and privilege mounts in an otherwise plausible plan', async () => {
    const unsafe = {
      ...plan,
      argv: [...plan.argv.slice(0, -1), '--volume', '/var/run/docker.sock:/tenant:rw', image],
    };
    await expect(runDockerLaunchPlan(unsafe, options())).rejects.toMatchObject({
      code: 'INVALID_PLAN',
    });
    const privileged = { ...plan, argv: [...plan.argv.slice(0, -1), '--privileged', image] };
    await expect(runDockerLaunchPlan(privileged, options())).rejects.toMatchObject({
      code: 'INVALID_PLAN',
    });
  });

  it('parses only a single detached container ID', async () => {
    const child = new FakeChild();
    const promise = runDockerLaunchPlan(plan, {
      ...options(),
      spawnProcess: spawnSequence([child]),
    });
    complete(child, `${'a'.repeat(64)}\nextra`);
    await expect(promise).rejects.toMatchObject({ code: 'DOCKER_OUTPUT_INVALID' });
  });

  it('creates a WorkerHandle only with caller-supplied tenant/generation metadata', async () => {
    const child = new FakeChild();
    const spawnProcess = vi.fn(() => {
      setImmediate(() => complete(child));
      return child;
    });
    const executor = createDockerCliExecutor({
      ...options(),
      spawnProcess,
      ensureTenantVolume: async () => {},
      resolveWorkerContext: () => ({ tenantId, generation: 7 }),
    });
    const launch = executor(plan);
    const handle = await launch;
    expect(handle).toMatchObject({ id: 'a'.repeat(64), tenantId, generation: 7 });
  });

  it('creates and verifies the labeled tenant volume before starting a worker', async () => {
    const inspectMissing = new FakeChild();
    const createVolume = new FakeChild();
    const inspectCreated = new FakeChild();
    const runChild = new FakeChild();
    const children = [inspectMissing, createVolume, inspectCreated, runChild];
    const spawnProcess = vi.fn((_binary: string, argv: readonly string[]) => {
      const child = children.shift();
      if (!child) throw new Error('unexpected docker call');
      queueMicrotask(() => {
        if (argv[0] === 'volume' && argv[1] === 'inspect' && child === inspectMissing) {
          child.stderr.emit('data', 'Error: no such volume');
          child.emit('close', 1, null);
        } else if (argv[0] === 'volume' && argv[1] === 'inspect') {
          child.stdout.emit(
            'data',
            JSON.stringify({
              Name: argv.at(-1),
              Labels: {
                'io.mibbeacon.volume': 'tenant',
                'io.mibbeacon.tenant-id': tenantId,
              },
            }),
          );
          child.emit('close', 0, null);
        } else if (argv[0] === 'run') {
          child.stdout.emit('data', 'a'.repeat(64));
          child.emit('close', 0, null);
        } else {
          child.stdout.emit('data', 'mibbeacon-volume');
          child.emit('close', 0, null);
        }
      });
      return child;
    });
    const executor = createDockerCliExecutor({
      ...options(),
      spawnProcess,
      resolveWorkerContext: () => ({ tenantId, generation: 1 }),
    });

    await expect(executor(plan)).resolves.toMatchObject({ id: 'a'.repeat(64) });
    expect(spawnProcess).toHaveBeenNthCalledWith(
      2,
      'docker',
      [
        'volume',
        'create',
        '--label',
        'io.mibbeacon.volume=tenant',
        '--label',
        `io.mibbeacon.tenant-id=${tenantId}`,
        deriveTenantVolumeName(tenantId),
      ],
      expect.objectContaining({ shell: false }),
    );
  });

  it('bounds stop and always attempts forced cleanup', async () => {
    const runChild = new FakeChild();
    const stopChild = new FakeChild();
    const cleanupChild = new FakeChild();
    const children = [runChild, stopChild, cleanupChild];
    const spawnProcess = vi.fn((_binary: string, argv: readonly string[]) => {
      const child = children.shift();
      if (!child) throw new Error('unexpected docker call');
      queueMicrotask(() => complete(child, argv[0] === 'run' ? 'a'.repeat(64) : ''));
      return child;
    });
    const executor = createDockerCliExecutor({
      ...options(),
      spawnProcess,
      ensureTenantVolume: async () => {},
      resolveWorkerContext: () => ({ tenantId, generation: 1 }),
    });
    const launch = executor(plan);
    const handle = await launch;
    const stopping = handle.stop?.('test reason');

    await expect(stopping).resolves.toBeUndefined();
    expect(spawnProcess).toHaveBeenNthCalledWith(
      2,
      'docker',
      ['stop', '--time', '1', 'a'.repeat(64)],
      expect.objectContaining({ shell: false }),
    );
    expect(spawnProcess).toHaveBeenNthCalledWith(
      3,
      'docker',
      ['rm', '--force', 'a'.repeat(64)],
      expect.objectContaining({ shell: false }),
    );
  });

  it('accepts a cleanup that Docker is already performing', async () => {
    const children = [new FakeChild(), new FakeChild(), new FakeChild()];
    const spawnProcess = vi.fn((_binary: string, argv: readonly string[]) => {
      const child = children.shift();
      if (!child) throw new Error('unexpected docker call');
      queueMicrotask(() => {
        if (argv[0] !== 'rm') return complete(child, argv[0] === 'run' ? 'a'.repeat(64) : '');
        child.stderr.emit('data', 'removal of container abc is already in progress');
        complete(child, '', 1);
      });
      return child;
    });
    const executor = createDockerCliExecutor({
      ...options(),
      spawnProcess,
      ensureTenantVolume: async () => {},
      resolveWorkerContext: () => ({ tenantId, generation: 1 }),
    });
    const handle = await executor(plan);

    await expect(handle.stop?.('test reason')).resolves.toBeUndefined();
  });

  it('kills a hanging CLI process within the configured bound', async () => {
    const child = new FakeChild();
    const spawnProcess = spawnSequence([child]);
    const startedAt = Date.now();
    const promise = runDockerLaunchPlan(plan, {
      ...options(),
      runTimeoutMs: 10,
      killGraceMs: 5,
      spawnProcess,
    });
    await expect(promise).rejects.toMatchObject({ code: 'DOCKER_RUN_TIMEOUT' });
    expect(Date.now() - startedAt).toBeLessThan(250);
    expect(child.kill).toHaveBeenCalledWith('SIGTERM');
    expect(child.kill).toHaveBeenCalledWith('SIGKILL');
  });

  it('does not claim authenticated handshake or allow context mismatch', async () => {
    const child = new FakeChild();
    const executor = createDockerCliExecutor({
      ...options(),
      spawnProcess: spawnSequence([child]),
      ensureTenantVolume: async () => {},
      resolveWorkerContext: () => ({
        tenantId: '00000000-0000-4000-8000-000000000002',
        generation: 1,
      }),
    });
    await expect(executor(plan)).rejects.toMatchObject({ code: 'WORKER_CONTEXT_REQUIRED' });
    expect(child).not.toHaveProperty('spawned');
  });

  it('exposes a stable runtime error type', () => {
    expect(new DockerRuntimeError('INVALID_OPTIONS', 'test')).toBeInstanceOf(Error);
  });
});
