import {
  decodeWorkerMessage,
  WorkerProtocolError,
  WorkerProtocolState,
  type WorkerBootstrapMessage,
  type WorkerChannel,
  type WorkerEventMessage,
  type WorkerFatalMessage,
  type WorkerHealthMessage,
  type WorkerMessage,
  type WorkerMethod,
  type WorkerRequestMessage,
} from './protocol';

export const TENANT_WORKER_MOUNT_PATH = '/tenant' as const;
export const TENANT_WORKER_KEY_BYTES = 32;
export const DEFAULT_WORKER_DRAIN_GRACE_MS = 5_000;

export type TenantWorkerState = 'awaiting-bootstrap' | 'ready' | 'draining' | 'stopped' | 'failed';

export interface TenantWorkerEngine {
  dispatch(method: WorkerMethod, args: readonly unknown[], signal: AbortSignal): Promise<unknown>;
  subscribe?(channel: WorkerChannel, listener: (payload: unknown) => void): Promise<void | (() => void)> | void | (() => void);
  checkpoint?(): Promise<void>;
  close(): Promise<void>;
}

export interface WorkerEngineContext {
  readonly tenantId: string;
  readonly generation: number;
  readonly mountPath: typeof TENANT_WORKER_MOUNT_PATH;
  /** The factory must copy this key if the engine needs it after this call. */
  readonly tenantKey: Uint8Array;
}

export interface TenantWorkerRuntimeOptions {
  readonly tenantId: string;
  readonly generation: number;
  readonly mountPath?: string;
  /** Authenticates the IPC bootstrap and returns a caller-owned 32-byte key. */
  readonly authenticateBootstrap: (message: WorkerBootstrapMessage) => Promise<Uint8Array> | Uint8Array;
  /** Called only after bootstrap authentication succeeds. */
  readonly createEngine: (context: WorkerEngineContext) => Promise<TenantWorkerEngine> | TenantWorkerEngine;
  readonly checkpoint?: (engine: TenantWorkerEngine) => Promise<void>;
  readonly closeEngine?: (engine: TenantWorkerEngine) => Promise<void>;
  readonly emit?: (message: WorkerMessage) => void;
  readonly now?: () => number;
}

export class TenantWorkerRuntimeError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = 'TenantWorkerRuntimeError';
  }
}

interface ActiveRequest {
  readonly controller: AbortController;
  readonly promise: Promise<unknown>;
}

interface Subscription {
  readonly channel: WorkerChannel;
  readonly unsubscribe?: () => void | Promise<void>;
}

/**
 * Worker-side lifecycle boundary. It deliberately owns no transport or
 * filesystem discovery: the launcher supplies authenticated bootstrap bytes,
 * and the engine factory is the first callback allowed to touch /tenant.
 */
export class TenantWorkerRuntime {
  private readonly protocol: WorkerProtocolState;
  private readonly options: TenantWorkerRuntimeOptions;
  private readonly now: () => number;
  private engine: TenantWorkerEngine | undefined;
  private runtimeState: TenantWorkerState = 'awaiting-bootstrap';
  private readonly requests = new Map<string, ActiveRequest>();
  private readonly subscriptions = new Map<string, Subscription>();
  private closePromise: Promise<void> | undefined;
  private emitter: ((message: WorkerMessage) => void) | undefined;

  constructor(options: TenantWorkerRuntimeOptions) {
    if (options.mountPath !== undefined && options.mountPath !== TENANT_WORKER_MOUNT_PATH) {
      throw new TenantWorkerRuntimeError('INVALID_MOUNT', 'Tenant worker engine must use the isolated /tenant mount.');
    }
    this.options = options;
    this.emitter = options.emit;
    this.now = options.now ?? (() => Date.now());
    this.protocol = new WorkerProtocolState(options.tenantId, options.generation);
  }

  get state(): TenantWorkerState { return this.runtimeState; }
  get isAuthenticated(): boolean { return this.protocol.isAuthenticated; }
  get inFlightCount(): number { return this.requests.size; }
  get tenantId(): string { return this.options.tenantId; }
  get generation(): number { return this.options.generation; }

  setEmitter(emitter: ((message: WorkerMessage) => void) | undefined): void {
    this.emitter = emitter;
  }

  /** Cancellation seam used by an authenticated supervisor transport. */
  cancelRequest(requestId: string): boolean {
    const active = this.requests.get(requestId);
    if (!active) return false;
    active.controller.abort();
    return true;
  }

  async receive(message: WorkerMessage): Promise<readonly WorkerMessage[]> {
    if (message.type === 'bootstrap') return this.receiveBootstrap(message);
    this.protocol.acceptInbound(message);
    switch (message.type) {
      case 'request': return this.receiveRequest(message);
      case 'cancel':
        this.cancelRequest(message.requestId);
        return [];
      case 'subscribe': return this.receiveSubscribe(message.subscriptionId, message.channel);
      case 'unsubscribe': return this.receiveUnsubscribe(message.subscriptionId);
      case 'drain': return this.receiveDrain(message.deadlineAt);
      case 'shutdown': return this.receiveShutdown();
      default:
        throw new WorkerProtocolError('DIRECTION', `Worker message type ${message.type} is not valid from the supervisor.`);
    }
  }

  /** Decode a transport frame and turn runtime failures into a redacted fatal frame. */
  async receiveRaw(raw: string | Uint8Array, maxBytes?: number): Promise<readonly WorkerMessage[]> {
    try {
      return await this.receive(decodeWorkerMessage(raw, maxBytes));
    } catch (error) {
      return [this.fatalMessage('WORKER_RUNTIME', error)];
    }
  }

  fatalMessage(code: string, _error?: unknown): WorkerFatalMessage {
    const message: WorkerFatalMessage = {
      protocolVersion: 1,
      type: 'fatal',
      tenantId: this.options.tenantId,
      generation: this.options.generation,
      code: sanitizeToken(code),
      message: 'Tenant worker failed; details are intentionally redacted.',
    };
    this.runtimeState = 'failed';
    if (this.protocol.isAuthenticated) this.protocol.acceptOutbound(message);
    this.emitter?.(message);
    return message;
  }

  private async receiveBootstrap(message: WorkerBootstrapMessage): Promise<readonly WorkerMessage[]> {
    if (this.protocol.isAuthenticated) {
      this.protocol.acceptInbound(message);
      throw new WorkerProtocolError('ALREADY_AUTHENTICATED', 'Worker bootstrap was already accepted.');
    }
    let callerKey: Uint8Array | undefined;
    try {
      const authenticatedKey = await this.options.authenticateBootstrap(message);
      if (!(authenticatedKey instanceof Uint8Array) || authenticatedKey.byteLength !== TENANT_WORKER_KEY_BYTES) {
        throw new TenantWorkerRuntimeError('INVALID_BOOTSTRAP_KEY', 'Authenticated bootstrap did not provide a 32-byte tenant key.');
      }
      callerKey = authenticatedKey;
      this.protocol.acceptInbound(message);
      const engineKey = Buffer.from(callerKey);
      callerKey.fill(0);
      try {
        this.engine = await this.options.createEngine({
          tenantId: this.options.tenantId,
          generation: this.options.generation,
          mountPath: TENANT_WORKER_MOUNT_PATH,
          tenantKey: engineKey,
        });
      } finally {
        engineKey.fill(0);
      }
    } catch (error) {
      callerKey?.fill(0);
      this.runtimeState = 'failed';
      throw error;
    }
    this.runtimeState = 'ready';
    const ready: WorkerHealthMessage | WorkerMessage = {
      protocolVersion: 1,
      type: 'ready',
      tenantId: this.options.tenantId,
      generation: this.options.generation,
    };
    this.protocol.acceptOutbound(ready);
    this.emitter?.(ready);
    return [ready];
  }

  private async receiveRequest(message: WorkerRequestMessage): Promise<readonly WorkerMessage[]> {
    if (this.runtimeState !== 'ready' || !this.engine) {
      return [this.result(message, false, undefined, { code: 'WORKER_NOT_READY', message: 'Tenant worker is not ready.' })];
    }
    const controller = new AbortController();
    const promise = Promise.resolve().then(() => this.engine!.dispatch(message.method, message.args, controller.signal));
    this.requests.set(message.requestId, { controller, promise });
    try {
      return [this.result(message, true, await promise)];
    } catch (error) {
      return [this.result(message, false, undefined, { code: 'ENGINE_ERROR', message: sanitizeError(error) })];
    } finally {
      this.requests.delete(message.requestId);
    }
  }

  private async receiveSubscribe(subscriptionId: string, channel: WorkerChannel): Promise<readonly WorkerMessage[]> {
    if (this.runtimeState !== 'ready' || !this.engine?.subscribe) return [];
    const callback = (payload: unknown) => {
      const event: WorkerEventMessage = {
        protocolVersion: 1,
        type: 'event',
        tenantId: this.options.tenantId,
        generation: this.options.generation,
        subscriptionId,
        eventId: `${subscriptionId}-${this.now()}-${Math.random().toString(36).slice(2, 8)}`,
        channel,
        payload,
      };
      try {
        this.protocol.acceptOutbound(event);
        this.emitter?.(event);
      } catch {
        // A stale callback after unsubscribe is intentionally dropped.
      }
    };
    const cleanup = await this.engine.subscribe(channel, callback);
    this.subscriptions.set(subscriptionId, {
      channel,
      ...(typeof cleanup === 'function' ? { unsubscribe: cleanup } : {}),
    });
    return [];
  }

  private async receiveUnsubscribe(subscriptionId: string): Promise<readonly WorkerMessage[]> {
    const subscription = this.subscriptions.get(subscriptionId);
    this.subscriptions.delete(subscriptionId);
    if (subscription?.unsubscribe) await subscription.unsubscribe();
    return [];
  }

  private async receiveDrain(deadlineAt: number): Promise<readonly WorkerMessage[]> {
    if (this.runtimeState === 'stopped') return [];
    this.runtimeState = 'draining';
    for (const request of this.requests.values()) request.controller.abort();
    const deadline = Math.max(this.now(), Math.min(deadlineAt, this.now() + DEFAULT_WORKER_DRAIN_GRACE_MS));
    await this.runBounded(() => Promise.allSettled([...this.requests.values()].map(({ promise }) => promise)).then(() => undefined), deadline);
    const closeResult = await this.closeEngine(deadline);
    this.runtimeState = closeResult ? 'stopped' : 'failed';
    return [this.health('draining', closeResult ? 'drain-complete' : 'drain-timeout')];
  }

  private async receiveShutdown(): Promise<readonly WorkerMessage[]> {
    if (this.runtimeState === 'stopped') return [];
    this.runtimeState = 'draining';
    for (const request of this.requests.values()) request.controller.abort();
    await this.closeEngine(this.now() + DEFAULT_WORKER_DRAIN_GRACE_MS);
    this.runtimeState = 'stopped';
    return [this.health('draining', 'shutdown-complete')];
  }

  private async closeEngine(deadlineAt: number): Promise<boolean> {
    if (this.closePromise) {
      return this.runBounded(() => this.closePromise!, deadlineAt);
    }
    const engine = this.engine;
    if (!engine) return true;
    this.closePromise = (async () => {
      for (const subscription of this.subscriptions.values()) {
        if (subscription.unsubscribe) await subscription.unsubscribe();
      }
      this.subscriptions.clear();
      const checkpoint = this.options.checkpoint ?? (engine.checkpoint ? () => engine.checkpoint!() : undefined);
      if (checkpoint) await checkpoint(engine);
      if (this.options.closeEngine) await this.options.closeEngine(engine);
      else await engine.close();
    })();
    return this.runBounded(() => this.closePromise!, deadlineAt);
  }

  private result(
    request: WorkerRequestMessage,
    ok: boolean,
    value?: unknown,
    error?: { code: string; message: string },
  ): WorkerMessage {
    const result: WorkerMessage = {
      protocolVersion: 1,
      type: 'result',
      tenantId: this.options.tenantId,
      generation: this.options.generation,
      requestId: request.requestId,
      ok,
      ...(ok ? { result: value } : { error }),
    };
    this.protocol.acceptOutbound(result);
    this.emitter?.(result);
    return result;
  }

  private health(state: WorkerHealthMessage['state'], detail: string): WorkerHealthMessage {
    const message: WorkerHealthMessage = {
      protocolVersion: 1,
      type: 'health',
      tenantId: this.options.tenantId,
      generation: this.options.generation,
      state,
      detail,
    };
    this.protocol.acceptOutbound(message);
    this.emitter?.(message);
    return message;
  }

  private async runBounded(operation: () => Promise<void>, deadlineAt: number): Promise<boolean> {
    const remaining = Math.max(0, deadlineAt - this.now());
    if (remaining === 0) return false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<'timeout'>((resolve) => {
      timer = setTimeout(() => resolve('timeout'), remaining);
    });
    const result = await Promise.race([
      Promise.resolve().then(operation).then(() => 'done' as const, () => 'error' as const),
      timeout,
    ]);
    if (timer !== undefined) clearTimeout(timer);
    return result === 'done';
  }
}

function sanitizeError(error: unknown): string {
  return (error instanceof Error ? error.message : 'Engine request failed.')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/(?:password|secret|token|credential)\s*[:=]\s*[^\s,;]+/gi, '$1=[redacted]')
    .slice(0, 512);
}

function sanitizeToken(value: string): string {
  return value.replace(/[^a-z0-9_.-]/gi, '_').slice(0, 64) || 'WORKER_RUNTIME';
}
