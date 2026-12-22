import { TenantEngineClient, type TenantEngineTransport } from './tenant-engine-client';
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

export interface WorkerTransportFactory {
  create(
    spec: NormalizedWorkerLaunchSpec,
    context: WorkerLaunchContext,
    handle: WorkerHandle,
  ): WorkerBoundTransport | Promise<WorkerBoundTransport>;
}

export interface WorkerBoundTransport extends TenantEngineTransport {
  /** Optional transport cleanup for sockets/process channels. */
  close?: () => void | Promise<void>;
}

export interface TenantWorkerIntegrationOptions extends Omit<SupervisorOptions, 'launcher'> {
  launcher: WorkerLauncher;
  transportFactory: WorkerTransportFactory;
  lifecycleStateStore?: WorkerLifecycleStateStore;
}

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
  const launcher = new BindingLauncher(options.launcher, options.transportFactory, bindings);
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

  return {
    supervisor,
    client,
    start: (spec, actor) => supervisor.start(spec, actor),
    stop: (tenantId, reason) => supervisor.stop(tenantId, reason),
    shutdown: (timeoutMs) => supervisor.shutdown(timeoutMs),
  };
}

class BindingLauncher implements WorkerLauncher {
  constructor(
    private readonly delegate: WorkerLauncher,
    private readonly factory: WorkerTransportFactory,
    private readonly bindings: Map<string, WorkerBoundTransport>,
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
