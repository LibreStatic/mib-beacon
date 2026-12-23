/**
 * Maintenance access to tenant data, always through the tenant's own worker. The control
 * plane never mounts a tenant volume.
 */
import type { TenantWorkerIntegration } from '../workers/integration';
import { MaintenanceError } from './errors';

export interface TenantDataSession {
  call<T = unknown>(operation: string, input?: Record<string, unknown>): Promise<T>;
  /** Stops the worker if this session started it and nobody else is using it. */
  close(): Promise<void>;
}

export interface TenantDataHost {
  open(tenantId: string, volumeRevision: number): Promise<TenantDataSession>;
  /** Removes a volume that is not the active one; a missing volume is not an error. */
  removeVolume(tenantId: string, volumeRevision: number): Promise<void>;
  volumeExists(tenantId: string, volumeRevision: number): Promise<boolean>;
  /** Releases what this host owns. */
  close(): Promise<void>;
}

export interface TenantDataHostOptions {
  readonly workers: TenantWorkerIntegration;
  readonly specFor: (tenantId: string, volumeRevision: number) => unknown;
  readonly removeVolume: (tenantId: string, volumeRevision: number) => Promise<void>;
  readonly volumeExists: (tenantId: string, volumeRevision: number) => Promise<boolean>;
  /** True for offline commands, which own the worker integration. */
  readonly owned?: boolean;
  /** Runs once before the first worker starts; a failure is retried on the next session. */
  readonly prepare?: () => Promise<void>;
  readonly callTimeoutMs?: number;
}

export function createTenantDataHost(options: TenantDataHostOptions): TenantDataHost {
  const { supervisor, client } = options.workers;
  let prepared: Promise<void> | undefined;
  const prepare = () =>
    (prepared ??= Promise.resolve(options.prepare?.()).catch((error: unknown) => {
      prepared = undefined;
      throw error;
    }));
  return {
    open: async (tenantId, volumeRevision) => {
      await prepare();
      const ready = () => supervisor.getWorker(tenantId)?.state === 'ready';
      let started = false;
      if (!ready()) {
        try {
          started = supervisor.getWorker(tenantId)?.state !== 'starting';
          await options.workers.start(options.specFor(tenantId, volumeRevision), {
            maintenance: true,
          });
          for (let waited = 0; !ready() && waited < 30_000; waited += 100) {
            if (supervisor.getWorker(tenantId)?.state !== 'starting') break;
            await new Promise((resolve) => setTimeout(resolve, 100));
          }
        } catch (error) {
          throw new MaintenanceError(
            'FAILED',
            `The worker for tenant ${tenantId} did not start: ${describe(error)}`,
          );
        }
        if (!ready())
          throw new MaintenanceError('FAILED', `The worker for tenant ${tenantId} is not ready.`);
      }
      const generation = supervisor.getWorker(tenantId)!.generation;
      return {
        call: async <T>(operation: string, input: Record<string, unknown> = {}) => {
          // A replacement worker would not know about the earlier chunks.
          if (supervisor.getWorker(tenantId)?.generation !== generation)
            throw new MaintenanceError('FAILED', `The worker for tenant ${tenantId} was lost.`);
          try {
            return (await client.call(
              { applianceAdmin: true },
              tenantId,
              'maintenance',
              [operation, input],
              { signal: AbortSignal.timeout(options.callTimeoutMs ?? 120_000) },
            )) as T;
          } catch (error) {
            const message = describe(error);
            throw new MaintenanceError(
              /ENOSPC|disk is full|database or disk is full/i.test(message) ? 'NO_SPACE' : 'FAILED',
              `Tenant ${tenantId}: ${message}`,
            );
          }
        },
        close: async () => {
          const worker = supervisor.getWorker(tenantId);
          if (!worker || worker.generation !== generation) return;
          const unused = !worker.subscriberCount && !worker.concurrentRequests;
          // The reserved slot is returned even if a request arrived in the meantime.
          if (options.owned || (started && (unused || supervisor.overQuota)))
            await supervisor.stop(tenantId, 'maintenance complete');
        },
      };
    },
    removeVolume: options.removeVolume,
    volumeExists: options.volumeExists,
    close: async () => {
      if (options.owned) await options.workers.shutdown();
    },
  };
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown error';
}
