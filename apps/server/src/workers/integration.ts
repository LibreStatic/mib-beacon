import {
  TenantEngineClient,
  TenantEngineClientError,
  type TenantEngineTransport,
} from './tenant-engine-client';
import {
  Supervisor,
  type SupervisorActor,
  type SupervisorOptions,
  type ShutdownResult,
  type WorkerSnapshot,
} from './supervisor';
import type {
  NormalizedWorkerLaunchSpec,
  WorkerHandle,
  WorkerLaunchContext,
  WorkerLauncher,
  WorkerLifecycleState,
} from './worker-launcher';
import type {
  WorkerRequestMessage,
  WorkerResultMessage,
  WorkerSubscribeMessage,
  WorkerEventMessage,
  WorkerUnsubscribeMessage,
} from './protocol';

/** Client error codes meaning the worker never answered, as opposed to answering with an error. */
const LOST_ROUND_TRIP: ReadonlySet<string> = new Set(['TRANSPORT', 'ABORTED', 'UNCERTAIN']);

export interface WorkerTransportFactory {
  create(
    spec: NormalizedWorkerLaunchSpec,
    context: WorkerLaunchContext,
    handle: WorkerHandle,
  ): WorkerBoundTransport | Promise<WorkerBoundTransport>;
}

export interface WorkerBoundTransport extends TenantEngineTransport {
  /** Reports an unexpected loss of the worker connection. */
  onDisconnect?: (listener: () => void) => void;
  /** Optional transport cleanup for sockets/process channels. */
  close?: () => void | Promise<void>;
}

export interface TenantWorkerIntegrationOptions extends Omit<SupervisorOptions, 'launcher'> {
  launcher: WorkerLauncher;
  transportFactory: WorkerTransportFactory;
  lifecycleStateStore?: WorkerLifecycleStateStore;
  /** How often ready workers are probed; 0 disables the probe. */
  healthCheckIntervalMs?: number;
  healthCheckTimeoutMs?: number;
  /** Resident memory that logs a warning. The container memory limit is the hard cap. */
  rssWarningBytes?: number;
}

export const DEFAULT_HEALTH_CHECK_INTERVAL_MS = 30_000;
export const DEFAULT_HEALTH_CHECK_TIMEOUT_MS = 10_000;
export const DEFAULT_RSS_WARNING_BYTES = 512 * 1024 * 1024;

/** Minimal persistence contract; keeps the worker package independent of SQLite. */
export interface WorkerLifecycleStateStore {
  upsertWorkerLifecycleState(input: {
    tenantId: string;
    state: WorkerLifecycleState;
    generation: number;
    reason?: string | null;
  }): unknown;
}

export interface TenantWorkerIntegration {
  readonly supervisor: Supervisor;
  readonly client: TenantEngineClient;
  start(spec: unknown, actor?: SupervisorActor): Promise<WorkerSnapshot>;
  stop(tenantId: string, reason?: string): Promise<WorkerSnapshot>;
  shutdown(timeoutMs?: number): Promise<ShutdownResult>;
}

/**
 * Local composition seam for Plan14. It binds a launcher-produced handle to
 * an injected transport, then exposes only the typed client to API code.
 * Transport creation is deliberately external: this does not invent a
 * process, socket, container, or worker runtime.
 */
export function createTenantWorkerIntegration(
  options: TenantWorkerIntegrationOptions,
): TenantWorkerIntegration {
  const bindings = new Map<string, WorkerBoundTransport>();
  // Exit, lost connection, and failed probe all end here. Only the active generation counts.
  const reportLoss = (context: WorkerLaunchContext, reason: string) => {
    // Deferred so a loss during launch is seen after the supervisor marks the worker ready.
    setTimeout(() => {
      const worker = supervisor.getWorker(context.tenantId);
      if (worker?.generation !== context.generation) return;
      void supervisor.reportCrash(context.tenantId, reason).catch(() => undefined);
    }, 0);
  };
  const launcher = new BindingLauncher(
    options.launcher,
    options.transportFactory,
    bindings,
    reportLoss,
  );
  const onStateChange =
    options.lifecycleStateStore || options.onStateChange
      ? (snapshot: WorkerSnapshot) => {
          if (options.lifecycleStateStore)
            persistWorkerSnapshot(options.lifecycleStateStore, snapshot);
          options.onStateChange?.(snapshot);
        }
      : undefined;
  const supervisor = new Supervisor({ ...options, launcher, onStateChange });
  const transport = new RoutingTransport(bindings);
  const client = new TenantEngineClient(supervisor, transport);
  const interval = options.healthCheckIntervalMs ?? DEFAULT_HEALTH_CHECK_INTERVAL_MS;
  const probe = async (tenantId: string, generation: number) => {
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      options.healthCheckTimeoutMs ?? DEFAULT_HEALTH_CHECK_TIMEOUT_MS,
    );
    try {
      const health = (await client.call({ applianceAdmin: true }, tenantId, 'health.get', [], {
        signal: controller.signal,
      })) as { rssBytes?: number } | undefined;
      // Never stops a worker for this: it could be in the middle of a write.
      if ((health?.rssBytes ?? 0) > (options.rssWarningBytes ?? DEFAULT_RSS_WARNING_BYTES))
        console.warn(`Tenant ${tenantId} worker memory is above the warning level.`);
    } catch (error) {
      // A busy worker rejects on quota; only a failed round trip means it is gone.
      if (error instanceof TenantEngineClientError && LOST_ROUND_TRIP.has(error.code))
        reportLoss(
          { protocolVersion: 1, tenantId, generation },
          'worker health check failed',
        );
    } finally {
      clearTimeout(timer);
    }
  };
  const healthTimer =
    interval > 0
      ? setInterval(() => {
          for (const worker of supervisor.listWorkers())
            if (worker.state === 'ready') void probe(worker.tenantId, worker.generation);
        }, interval)
      : undefined;
  healthTimer?.unref?.();

  return {
    supervisor,
    client,
    start: (spec, actor) => supervisor.start(spec, actor),
    stop: (tenantId, reason) => supervisor.stop(tenantId, reason),
    shutdown: (timeoutMs) => {
      if (healthTimer) clearInterval(healthTimer);
      return supervisor.shutdown(timeoutMs);
    },
  };
}

class BindingLauncher implements WorkerLauncher {
  constructor(
    private readonly delegate: WorkerLauncher,
    private readonly factory: WorkerTransportFactory,
    private readonly bindings: Map<string, WorkerBoundTransport>,
    private readonly reportLoss: (context: WorkerLaunchContext, reason: string) => void,
  ) {}

  async launch(
    spec: NormalizedWorkerLaunchSpec,
    context: WorkerLaunchContext,
  ): Promise<WorkerHandle> {
    const handle = await this.delegate.launch(spec, context);
    if (
      handle.tenantId !== context.tenantId ||
      handle.generation !== context.generation ||
      !handle.id
    ) {
      throw new Error('Worker launcher returned an invalid handle.');
    }
    const key = bindingKey(context.tenantId, context.generation);
    try {
      const transport = await this.factory.create(spec, context, handle);
      if (!transport || typeof transport.request !== 'function')
        throw new Error('Worker transport factory returned an invalid transport.');
      if (this.bindings.has(key)) throw new Error('Worker transport binding already exists.');
      this.bindings.set(key, transport);
      transport.onDisconnect?.(() => this.reportLoss(context, 'worker connection lost'));
      void handle.exited?.then((reason) => this.reportLoss(context, reason));
    } catch (error) {
      await stopHandle(this.delegate, handle, 'transport binding failed');
      throw error;
    }
    return handle;
  }

  async drain(handle: WorkerHandle, deadlineAt: number): Promise<void> {
    if (this.delegate.drain) await this.delegate.drain(handle, deadlineAt);
    else if (handle.drain) await handle.drain(deadlineAt);
  }

  async stop(handle: WorkerHandle, reason: string): Promise<void> {
    try {
      await stopHandle(this.delegate, handle, reason);
    } finally {
      await this.bindings.get(bindingKey(handle.tenantId, handle.generation))?.close?.();
      this.bindings.delete(bindingKey(handle.tenantId, handle.generation));
    }
  }
}

class RoutingTransport implements TenantEngineTransport {
  constructor(private readonly bindings: Map<string, WorkerBoundTransport>) {}

  request(message: WorkerRequestMessage, signal?: AbortSignal): Promise<WorkerResultMessage> {
    return this.require(message.tenantId, message.generation).request(message, signal);
  }

  cancel(message: WorkerRequestMessage): void {
    void this.bindings.get(bindingKey(message.tenantId, message.generation))?.cancel?.(message);
  }

  async subscribe(
    message: WorkerSubscribeMessage,
    onEvent: (event: WorkerEventMessage) => void,
  ): Promise<void> {
    const transport = this.require(message.tenantId, message.generation);
    if (!transport.subscribe) throw new Error('Worker transport does not support subscriptions.');
    await transport.subscribe(message, onEvent);
  }

  async unsubscribe(message: WorkerUnsubscribeMessage): Promise<void> {
    await this.bindings
      .get(bindingKey(message.tenantId, message.generation))
      ?.unsubscribe?.(message);
  }

  private require(tenantId: string, generation: number): TenantEngineTransport {
    const transport = this.bindings.get(bindingKey(tenantId, generation));
    if (!transport) throw new Error('Tenant worker transport is not bound for this generation.');
    return transport;
  }
}

async function stopHandle(
  delegate: WorkerLauncher,
  handle: WorkerHandle,
  reason: string,
): Promise<void> {
  if (delegate.stop) await delegate.stop(handle, reason);
  else if (handle.stop) await handle.stop(reason);
}

function bindingKey(tenantId: string, generation: number): string {
  return `${tenantId}\0${generation}`;
}

function persistWorkerSnapshot(store: WorkerLifecycleStateStore, snapshot: WorkerSnapshot): void {
  store.upsertWorkerLifecycleState({
    tenantId: snapshot.tenantId,
    state: snapshot.state,
    generation: snapshot.generation,
    reason: snapshot.lastError ?? null,
  });
}
