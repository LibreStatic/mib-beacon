import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';

import { encodeWorkerMessage, type WorkerShutdownMessage } from './protocol';
import {
  normalizeWorkerLaunchSpec,
  type NormalizedWorkerLaunchSpec,
  type WorkerHandle,
  type WorkerLaunchContext,
  type WorkerLauncher,
} from './worker-launcher';

export interface ChildProcessLauncherOptions {
  readonly production?: boolean;
  readonly unsafeSingleTenantDev?: boolean;
  readonly tenantCount?: number;
  readonly workerEntry: string;
  readonly nodePath?: string;
  readonly cwd?: string;
  readonly spawnProcess?: typeof spawn;
  readonly stopTimeoutMs?: number;
}

export class ChildProcessLauncherError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = 'ChildProcessLauncherError';
  }
}

/**
 * Development-only launcher. Production must use the Podman launcher so a
 * child process cannot silently weaken the tenant boundary; production uses a
 * dedicated rootless Docker/OCI launcher instead.
 */
export class ChildProcessWorkerLauncher implements WorkerLauncher {
  private readonly options: Required<Pick<ChildProcessLauncherOptions, 'production' | 'unsafeSingleTenantDev' | 'tenantCount'>> & ChildProcessLauncherOptions;

  constructor(options: ChildProcessLauncherOptions) {
    this.options = {
      production: options.production ?? true,
      unsafeSingleTenantDev: options.unsafeSingleTenantDev ?? false,
      tenantCount: options.tenantCount ?? 0,
      ...options,
    };
    this.assertAllowed();
  }

  async launch(specValue: NormalizedWorkerLaunchSpec, context: WorkerLaunchContext): Promise<WorkerHandle> {
    this.assertAllowed();
    const spec = normalizeWorkerLaunchSpec(specValue);
    if (spec.tenantId !== context.tenantId) throw new ChildProcessLauncherError('TENANT_MISMATCH', 'Worker launch context does not match the tenant spec.');
    const child = (this.options.spawnProcess ?? spawn)(this.options.nodePath ?? process.execPath, [this.options.workerEntry], {
      cwd: this.options.cwd,
      env: safeWorkerEnvironment(),
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    });
    return createChildHandle(child, context, this.options.stopTimeoutMs ?? 2_000);
  }

  private assertAllowed(): void {
    if (this.options.production || !this.options.unsafeSingleTenantDev || this.options.tenantCount !== 1) {
      throw new ChildProcessLauncherError(
        'UNSAFE_CHILD_PROCESS',
        'Direct child-process workers require explicit unsafe single-tenant development mode.',
      );
    }
  }
}

function createChildHandle(child: ChildProcess, context: WorkerLaunchContext, stopTimeoutMs: number): WorkerHandle {
  const id = `child-${child.pid ?? randomUUID()}`;
  let exited = false;
  child.once('exit', () => { exited = true; });
  const send = (message: WorkerShutdownMessage): Promise<void> => new Promise((resolve, reject) => {
    if (exited || !child.connected || !child.send) { resolve(); return; }
    child.send(encodeWorkerMessage(message), (error) => error ? reject(error) : resolve());
  });
  return {
    id,
    tenantId: context.tenantId,
    generation: context.generation,
    stop: async (reason) => {
      if (exited) return;
      try {
        await send({
          protocolVersion: 1,
          type: 'shutdown',
          tenantId: context.tenantId,
          generation: context.generation,
          reason: reason.slice(0, 256),
        });
      } catch {
        // A dead IPC channel is handled by the bounded kill below.
      }
      await new Promise<void>((resolve) => {
        if (exited) { resolve(); return; }
        const timer = setTimeout(() => { child.kill('SIGTERM'); resolve(); }, stopTimeoutMs);
        child.once('exit', () => { clearTimeout(timer); resolve(); });
      });
    },
  };
}

function safeWorkerEnvironment(): NodeJS.ProcessEnv {
  return {
    NODE_ENV: 'production',
    PATH: process.env.PATH ?? '',
    LANG: process.env.LANG ?? 'C',
  };
}
