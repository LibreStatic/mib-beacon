/** The only way curated API routes reach a tenant's engine. */
import type { TenantWorkerIntegration } from '../workers/integration';
import { TenantEngineClientError } from '../workers/tenant-engine-client';
import { ensureDestinationPolicy } from './destination-policy';
import { ApiError } from './router';

export interface TenantEngineGateway {
  /** Returns the engine value; engine and worker failures become API errors. */
  call(
    tenantId: string,
    method: string,
    args: readonly unknown[],
    options: { sideEffect: boolean },
  ): Promise<unknown>;
  /** Every engine event of one tenant, and the worker generation that produces them. */
  subscribe(
    tenantId: string,
    listener: (event: unknown) => void,
  ): Promise<{ generation: number; unsubscribe(): Promise<void> }>;
  /** The generation currently serving the tenant, or null when none is ready. */
  generation(tenantId: string): number | null;
}

export async function waitForWorker(
  workers: TenantWorkerIntegration,
  tenantId: string,
): Promise<number> {
  const deadline = Date.now() + 30_000;
  for (;;) {
    const worker = workers.supervisor.getWorker(tenantId);
    if (worker?.state === 'ready') return worker.generation;
    if (worker?.state !== 'starting' || Date.now() > deadline)
      throw new Error('Tenant worker is not ready.');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

const unavailable = () =>
  new ApiError(503, 'worker_unavailable', 'The tenant worker is not currently available.');

const ENGINE_STATUS: Readonly<Record<string, number>> = {
  NOT_FOUND: 404,
  CONFLICT: 409,
  INVALID_ARGUMENT: 400,
  INVALID_INPUT: 400,
};

export function createTenantEngineGateway(
  workers: TenantWorkerIntegration,
  startWorker: (tenantId: string) => Promise<unknown>,
): TenantEngineGateway {
  const ready = async (tenantId: string) => {
    try {
      await startWorker(tenantId);
      const generation = await waitForWorker(workers, tenantId);
      // Fails closed: no call runs under a policy the administrator has replaced.
      await ensureDestinationPolicy(workers, tenantId, generation);
      return generation;
    } catch {
      throw unavailable();
    }
  };
  return {
    async call(tenantId, method, args, { sideEffect }) {
      await ready(tenantId);
      let result: { ok: boolean; value?: unknown; error?: { code: string; message: string } };
      try {
        result = (await workers.client.call(
          { tenantIds: [tenantId] },
          tenantId,
          'engine.call',
          [method, args],
          { sideEffectful: sideEffect },
        )) as typeof result;
      } catch (error) {
        if (error instanceof TenantEngineClientError && error.code === 'UNCERTAIN')
          throw new ApiError(502, 'uncertain', error.message);
        throw unavailable();
      }
      if (!result.ok) {
        const code = result.error?.code ?? 'INTERNAL';
        throw new ApiError(
          ENGINE_STATUS[code] ?? 422,
          `engine_${code.toLowerCase()}`,
          result.error?.message ?? 'The engine rejected the request.',
        );
      }
      return result.value;
    },
    async subscribe(tenantId, listener) {
      const generation = await ready(tenantId);
      const subscription = await workers.client.subscribe(
        { tenantIds: [tenantId] },
        tenantId,
        'engine',
        listener,
      );
      return { generation, unsubscribe: () => subscription.unsubscribe() };
    },
    generation(tenantId) {
      const worker = workers.supervisor.getWorker(tenantId);
      return worker?.state === 'ready' ? worker.generation : null;
    },
  };
}
