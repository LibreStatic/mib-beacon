import { WORKER_PROTOCOL_VERSION } from './protocol';
import {
  normalizeWorkerLaunchSpec,
  type NormalizedWorkerLaunchSpec,
  type WorkerHandle,
  type WorkerLaunchContext,
  type WorkerLauncher,
  type WorkerLifecycleState,
} from './worker-launcher';

export const DEFAULT_MAX_ACTIVE_WORKERS = 20;
export const DEFAULT_MAX_PENDING_REQUESTS = 100;
export const DEFAULT_MAX_CONCURRENT_REQUESTS = 16;
export const DEFAULT_MAX_SUBSCRIBERS = 50;
export const DEFAULT_DRAIN_TIMEOUT_MS = 5_000;
export const DEFAULT_SHUTDOWN_TIMEOUT_MS = 10_000;
export const CRASH_BACKOFF_MS = [1_000, 5_000, 30_000, 120_000] as const;
export const CRASH_WINDOW_MS = 10 * 60_000;
export const QUARANTINE_CRASH_LIMIT = 5;

export interface SupervisorActor {
  applianceAdmin?: boolean;
  /** Backup and upgrade may use one slot above the quota, or a full appliance could do neither. */
  maintenance?: boolean;
}

export interface SupervisorOptions {
  launcher: WorkerLauncher;
  maxActiveWorkers?: number;
  maxPendingRequests?: number;
  maxConcurrentRequests?: number;
  maxSubscribers?: number;
  drainTimeoutMs?: number;
  shutdownTimeoutMs?: number;
  now?: () => number;
  setTimeout?: (callback: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  clearTimeout?: (timer: ReturnType<typeof setTimeout>) => void;
  /** Last persisted generation, so state written after a restart is never treated as stale. */
  initialGeneration?: (tenantId: string) => number;
  /** Best-effort observer for durable lifecycle state and operational metrics. */
  onStateChange?: (snapshot: WorkerSnapshot) => void;
}

export interface WorkerSnapshot {
  tenantId: string;
  generation: number;
  state: WorkerLifecycleState;
  pendingRequests: number;
  concurrentRequests: number;
  subscriberCount: number;
  crashCount: number;
  crashTimes: readonly number[];
  backoffMs?: number;
  backoffUntil?: number;
  lastError?: string;
  handleId?: string;
}

export interface WorkerRequestLease {
  readonly tenantId: string;
  readonly generation: number;
  release(): void;
}

export interface ShutdownResult {
  forcedTenantIds: readonly string[];
  uncertainTenantIds: readonly string[];
  stoppedTenantIds: readonly string[];
}

export class SupervisorError extends Error {
  constructor(readonly code: SupervisorErrorCode, message: string) {
    super(message);
    this.name = 'SupervisorError';
  }
}

export type SupervisorErrorCode =
  | 'SUPERVISOR_CLOSED'
  | 'WORKER_NOT_FOUND'
  | 'WORKER_NOT_READY'
  | 'ACTIVE_WORKER_QUOTA'
  | 'PENDING_REQUEST_QUOTA'
  | 'CONCURRENT_REQUEST_QUOTA'
  | 'SUBSCRIBER_QUOTA'
  | 'REQUEST_NOT_PENDING'
  | 'REQUEST_NOT_ACTIVE'
  | 'DUPLICATE_SUBSCRIBER'
  | 'BACKOFF'
  | 'QUARANTINED'
  | 'ADMIN_REQUIRED'
  | 'INVALID_WORKER_HANDLE';

interface WorkerRecord {
  readonly spec: NormalizedWorkerLaunchSpec;
  generation: number;
  state: WorkerLifecycleState;
  handle?: WorkerHandle;
  pendingRequests: number;
  concurrentRequests: number;
  subscriptions: Set<string>;
  crashTimes: number[];
  backoffMs?: number;
  backoffUntil?: number;
  lastError?: string;
  retryTimer?: ReturnType<typeof setTimeout>;
  launchPromise?: Promise<WorkerSnapshot>;
}

/**
 * Dependency-free lifecycle/quota supervisor. It intentionally stops at the
 * launcher seam: Docker/OCI and direct child-process integration are supplied
 * by explicit launchers rather than embedded in lifecycle policy.
 */
export class Supervisor {
  private readonly workers = new Map<string, WorkerRecord>();
  private readonly launcher: WorkerLauncher;
  private readonly maxActiveWorkers: number;
  private readonly maxPendingRequests: number;
  private readonly maxConcurrentRequests: number;
  private readonly maxSubscribers: number;
  private readonly drainTimeoutMs: number;
  private readonly shutdownTimeoutMs: number;
  private readonly now: () => number;
  private readonly schedule: (callback: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  private readonly unschedule: (timer: ReturnType<typeof setTimeout>) => void;
  private readonly onStateChange?: (snapshot: WorkerSnapshot) => void;
  private readonly initialGeneration?: (tenantId: string) => number;
  private closed = false;

  constructor(options: SupervisorOptions) {
    this.launcher = options.launcher;
    this.maxActiveWorkers = positiveLimit(options.maxActiveWorkers ?? DEFAULT_MAX_ACTIVE_WORKERS, 'maxActiveWorkers');
    this.maxPendingRequests = positiveLimit(options.maxPendingRequests ?? DEFAULT_MAX_PENDING_REQUESTS, 'maxPendingRequests');
    this.maxConcurrentRequests = positiveLimit(options.maxConcurrentRequests ?? DEFAULT_MAX_CONCURRENT_REQUESTS, 'maxConcurrentRequests');
    this.maxSubscribers = positiveLimit(options.maxSubscribers ?? DEFAULT_MAX_SUBSCRIBERS, 'maxSubscribers');
    this.drainTimeoutMs = nonNegativeLimit(options.drainTimeoutMs ?? DEFAULT_DRAIN_TIMEOUT_MS, 'drainTimeoutMs');
    this.shutdownTimeoutMs = nonNegativeLimit(options.shutdownTimeoutMs ?? DEFAULT_SHUTDOWN_TIMEOUT_MS, 'shutdownTimeoutMs');
    this.now = options.now ?? (() => Date.now());
    this.schedule = options.setTimeout ?? ((callback, delayMs) => setTimeout(callback, delayMs));
    this.unschedule = options.clearTimeout ?? ((timer) => clearTimeout(timer));
    this.onStateChange = options.onStateChange;
    this.initialGeneration = options.initialGeneration;
  }

  get activeWorkerCount(): number {
    return [...this.workers.values()].filter((worker) => isActive(worker.state)).length;
  }

  get overQuota(): boolean {
    return this.activeWorkerCount > this.maxActiveWorkers;
  }

  get size(): number { return this.workers.size; }

  getWorker(tenantId: string): WorkerSnapshot | undefined {
    return this.snapshot(this.workers.get(tenantId));
  }

  listWorkers(): readonly WorkerSnapshot[] {
    return [...this.workers.values()].map((worker) => this.snapshot(worker));
  }

  async start(specValue: unknown, actor: SupervisorActor = {}): Promise<WorkerSnapshot> {
    const spec = normalizeWorkerLaunchSpec(specValue);
    return this.startNormalized(spec, actor);
  }

  async retry(tenantId: string, actor: SupervisorActor = {}): Promise<WorkerSnapshot> {
    const worker = this.requireWorker(tenantId);
    requireApplianceAdmin(actor);
    if (!['failed', 'backoff', 'quarantined'].includes(worker.state)) {
      throw new SupervisorError('WORKER_NOT_READY', `Worker ${tenantId} is not waiting for an administrative retry.`);
    }
    this.cancelRetry(worker);
    worker.crashTimes = [];
    worker.backoffMs = undefined;
    worker.backoffUntil = undefined;
    worker.lastError = undefined;
    worker.state = 'stopped';
    return this.startNormalized(worker.spec, actor);
  }

  async unquarantine(tenantId: string, actor: SupervisorActor = {}): Promise<WorkerSnapshot> {
    return this.retry(tenantId, actor);
  }

  /** Mark a worker failed without treating the condition as an automatic crash. */
  fail(tenantId: string, reason: string): WorkerSnapshot {
    const worker = this.requireWorker(tenantId);
    worker.state = 'failed';
    worker.lastError = sanitizeReason(reason);
    return this.publishState(worker);
  }

  async reportCrash(tenantId: string, reason = 'worker exited unexpectedly'): Promise<WorkerSnapshot> {
    const worker = this.requireWorker(tenantId);
    // A second report of the same death, or an exit that follows an intentional stop.
    if (this.closed || worker.state !== 'ready') return this.snapshot(worker);
    const handle = worker.handle;
    worker.handle = undefined;
    if (handle) void this.stopHandle(handle, reason).catch(() => undefined);
    worker.pendingRequests = 0;
    worker.concurrentRequests = 0;
    worker.subscriptions.clear();
    worker.state = 'failed';
    worker.lastError = sanitizeReason(reason);
    this.recordCrash(worker, this.now());
    return this.snapshot(worker);
  }

  queueRequest(tenantId: string): void {
    const worker = this.requireReadyWorker(tenantId);
    if (worker.pendingRequests >= this.maxPendingRequests) {
      throw new SupervisorError('PENDING_REQUEST_QUOTA', `Worker ${tenantId} has reached its pending request quota.`);
    }
    worker.pendingRequests += 1;
  }

  enqueueRequest(tenantId: string): void { this.queueRequest(tenantId); }

  beginRequest(tenantId: string): void {
    const worker = this.requireReadyWorker(tenantId);
    if (worker.pendingRequests === 0) throw new SupervisorError('REQUEST_NOT_PENDING', `Worker ${tenantId} has no pending request to start.`);
    if (worker.concurrentRequests >= this.maxConcurrentRequests) {
      throw new SupervisorError('CONCURRENT_REQUEST_QUOTA', `Worker ${tenantId} has reached its concurrent request quota.`);
    }
    worker.pendingRequests -= 1;
    worker.concurrentRequests += 1;
  }

  startRequest(tenantId: string): void { this.beginRequest(tenantId); }

  acquireRequest(tenantId: string): WorkerRequestLease {
    const worker = this.requireReadyWorker(tenantId);
    if (worker.concurrentRequests >= this.maxConcurrentRequests) {
      throw new SupervisorError('CONCURRENT_REQUEST_QUOTA', `Worker ${tenantId} has reached its concurrent request quota.`);
    }
    this.queueRequest(tenantId);
    this.beginRequest(tenantId);
    let released = false;
    return {
      tenantId,
      generation: worker.generation,
      release: () => {
        if (released) return;
        released = true;
        if (worker.concurrentRequests > 0) worker.concurrentRequests -= 1;
      },
    };
  }

  completeRequest(tenantId: string): void {
    const worker = this.requireWorker(tenantId);
    if (worker.concurrentRequests === 0) throw new SupervisorError('REQUEST_NOT_ACTIVE', `Worker ${tenantId} has no active request.`);
    worker.concurrentRequests -= 1;
  }

  finishRequest(tenantId: string): void { this.completeRequest(tenantId); }
  releaseRequest(tenantId: string): void { this.completeRequest(tenantId); }

  addSubscriber(tenantId: string, subscriptionId: string): void {
    const worker = this.requireReadyWorker(tenantId);
    if (!subscriptionId) throw new SupervisorError('INVALID_WORKER_HANDLE', 'A worker subscription ID is required.');
    if (worker.subscriptions.has(subscriptionId)) throw new SupervisorError('DUPLICATE_SUBSCRIBER', `Subscription ${subscriptionId} is already active.`);
    if (worker.subscriptions.size >= this.maxSubscribers) throw new SupervisorError('SUBSCRIBER_QUOTA', `Worker ${tenantId} has reached its subscriber quota.`);
    worker.subscriptions.add(subscriptionId);
  }

  subscribe(tenantId: string, subscriptionId: string): void { this.addSubscriber(tenantId, subscriptionId); }

  removeSubscriber(tenantId: string, subscriptionId: string): boolean {
    return this.requireWorker(tenantId).subscriptions.delete(subscriptionId);
  }

  unsubscribe(tenantId: string, subscriptionId: string): boolean { return this.removeSubscriber(tenantId, subscriptionId); }

  async drain(tenantId: string, timeoutMs = this.drainTimeoutMs): Promise<WorkerSnapshot> {
    const worker = this.requireWorker(tenantId);
    const deadlineAt = this.now() + nonNegativeLimit(timeoutMs, 'timeoutMs');
    await this.drainWorker(worker, deadlineAt);
    return this.snapshot(worker);
  }

  async stop(tenantId: string, reason = 'administrative stop'): Promise<WorkerSnapshot> {
    const worker = this.requireWorker(tenantId);
    this.cancelRetry(worker);
    if (!isActive(worker.state)) {
      worker.state = 'stopped';
      return this.publishState(worker);
    }
    await this.drainWorker(worker, this.now() + this.drainTimeoutMs, reason);
    return this.snapshot(worker);
  }

  async shutdown(timeoutMs = this.shutdownTimeoutMs): Promise<ShutdownResult> {
    if (this.closed) return { forcedTenantIds: [], uncertainTenantIds: [], stoppedTenantIds: [] };
    this.closed = true;
    const deadlineAt = this.now() + nonNegativeLimit(timeoutMs, 'timeoutMs');
    const active = [...this.workers.values()].filter((worker) => isActive(worker.state));
    const forced: string[] = [];
    const uncertain: string[] = [];
    await Promise.all(active.map(async (worker) => {
      const uncertainBefore = worker.pendingRequests > 0 || worker.concurrentRequests > 0;
      const wasForced = await this.drainWorker(worker, deadlineAt, 'supervisor shutdown');
      if (wasForced) forced.push(worker.spec.tenantId);
      if (wasForced && uncertainBefore) uncertain.push(worker.spec.tenantId);
    }));
    return {
      forcedTenantIds: forced,
      uncertainTenantIds: uncertain,
      stoppedTenantIds: active.map((worker) => worker.spec.tenantId),
    };
  }

  private async startNormalized(spec: NormalizedWorkerLaunchSpec, _actor: SupervisorActor): Promise<WorkerSnapshot> {
    if (this.closed) throw new SupervisorError('SUPERVISOR_CLOSED', 'Supervisor is shutting down and cannot start workers.');
    const existing = this.workers.get(spec.tenantId);
    if (existing) {
      if (existing.state === 'ready' || existing.state === 'starting') return this.snapshot(existing);
      if (existing.state === 'draining') throw new SupervisorError('WORKER_NOT_READY', `Worker ${spec.tenantId} is draining.`);
      if (existing.state === 'quarantined') throw new SupervisorError('QUARANTINED', `Worker ${spec.tenantId} is quarantined; an appliance admin must retry it.`);
      // Starting on demand never skips backoff, whatever the caller's role; an
      // administrator uses retry(), which resets the crash window first.
      if (existing.state === 'backoff' && existing.backoffUntil !== undefined && this.now() < existing.backoffUntil) {
        throw new SupervisorError('BACKOFF', `Worker ${spec.tenantId} is in crash backoff until ${existing.backoffUntil}.`);
      }
      if (existing.state === 'failed' && existing.crashTimes.length > 0) {
        throw new SupervisorError('BACKOFF', `Worker ${spec.tenantId} must be retried by the supervisor after a failure.`);
      }
      existing.state = 'stopped';
      existing.handle = undefined;
      existing.backoffMs = undefined;
      existing.backoffUntil = undefined;
      existing.lastError = undefined;
      return this.launch(existing, spec, _actor);
    }
    if (this.activeWorkerCount >= this.workerLimit(_actor)) {
      throw new SupervisorError('ACTIVE_WORKER_QUOTA', `Maximum active workers (${this.maxActiveWorkers}) has been reached.`);
    }
    const worker: WorkerRecord = {
      spec,
      generation: this.initialGeneration?.(spec.tenantId) ?? 0,
      state: 'stopped',
      pendingRequests: 0,
      concurrentRequests: 0,
      subscriptions: new Set(),
      crashTimes: [],
    };
    this.workers.set(spec.tenantId, worker);
    return this.launch(worker, spec, _actor);
  }

  private workerLimit(actor: SupervisorActor): number {
    return this.maxActiveWorkers + (actor.maintenance ? 1 : 0);
  }

  private launch(
    worker: WorkerRecord,
    spec: NormalizedWorkerLaunchSpec,
    actor: SupervisorActor,
  ): Promise<WorkerSnapshot> {
    if (isActive(worker.state)) throw new SupervisorError('WORKER_NOT_READY', `Worker ${spec.tenantId} is already active.`);
    if (this.activeWorkerCount >= this.workerLimit(actor)) throw new SupervisorError('ACTIVE_WORKER_QUOTA', `Maximum active workers (${this.maxActiveWorkers}) has been reached.`);
    worker.generation += 1;
    worker.subscriptions.clear();
    worker.state = 'starting';
    worker.lastError = undefined;
    this.publishState(worker);
    const context: WorkerLaunchContext = {
      protocolVersion: WORKER_PROTOCOL_VERSION,
      tenantId: spec.tenantId,
      generation: worker.generation,
    };
    const launchPromise = Promise.resolve()
      .then(() => this.launcher.launch(spec, context))
      .then(async (handle) => {
        if (handle.tenantId !== spec.tenantId || handle.generation !== worker.generation || !handle.id) {
          throw new SupervisorError('INVALID_WORKER_HANDLE', 'Worker launcher returned a handle for the wrong tenant or generation.');
        }
        worker.handle = handle;
        if (this.closed || worker.state !== 'starting') {
          await this.stopHandle(handle, 'supervisor shutdown during launch');
          worker.handle = undefined;
          worker.state = 'stopped';
          this.publishState(worker);
        } else {
          worker.state = 'ready';
          this.publishState(worker);
        }
        return this.snapshot(worker);
      })
      .catch((error: unknown) => {
        if (worker.state === 'stopped' && this.closed) throw error;
        worker.state = 'failed';
        worker.lastError = sanitizeReason(error instanceof Error ? error.message : String(error));
        this.recordCrash(worker, this.now());
        throw error;
      });
    worker.launchPromise = launchPromise;
    return launchPromise;
  }

  private recordCrash(worker: WorkerRecord, at: number): void {
    worker.crashTimes = worker.crashTimes.filter((time) => at - time <= CRASH_WINDOW_MS);
    worker.crashTimes.push(at);
    if (worker.crashTimes.length >= QUARANTINE_CRASH_LIMIT) {
      this.cancelRetry(worker);
      worker.state = 'quarantined';
      worker.backoffMs = undefined;
      worker.backoffUntil = undefined;
      this.publishState(worker);
      return;
    }
    worker.state = 'backoff';
    worker.backoffMs = CRASH_BACKOFF_MS[worker.crashTimes.length - 1] ?? CRASH_BACKOFF_MS.at(-1)!;
    worker.backoffUntil = at + worker.backoffMs;
    this.publishState(worker);
    this.cancelRetry(worker);
    worker.retryTimer = this.schedule(() => {
      worker.retryTimer = undefined;
      if (worker.state !== 'backoff' || this.closed) return;
      void this.startNormalized(worker.spec, {}).catch(() => undefined);
    }, worker.backoffMs);
  }

  private async drainWorker(worker: WorkerRecord, deadlineAt: number, reason = 'worker drain'): Promise<boolean> {
    this.cancelRetry(worker);
    const handle = worker.handle;
    if (!isActive(worker.state) && !handle) {
      worker.state = 'stopped';
      this.publishState(worker);
      return false;
    }
    worker.state = 'draining';
    this.publishState(worker);
    let forced = false;
    if (handle) {
      const drain = this.launcher.drain ? () => this.launcher.drain!(handle, deadlineAt) : handle.drain ? () => handle.drain!(deadlineAt) : undefined;
      if (drain && !(await this.runBounded(drain, deadlineAt))) forced = true;
      if (!(await this.runBounded(() => this.stopHandle(handle, reason), deadlineAt))) forced = true;
    }
    worker.handle = undefined;
    worker.state = 'stopped';
    worker.pendingRequests = 0;
    worker.concurrentRequests = 0;
    worker.subscriptions.clear();
    this.publishState(worker);
    return forced;
  }

  private async runBounded(operation: () => Promise<void>, deadlineAt: number): Promise<boolean> {
    const remaining = Math.max(0, deadlineAt - this.now());
    if (remaining === 0) return false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<'timeout'>((resolve) => {
      timer = this.schedule(() => resolve('timeout'), remaining);
    });
    const result = await Promise.race([
      Promise.resolve().then(operation).then(() => 'done' as const, () => 'error' as const),
      timeout,
    ]);
    if (timer !== undefined) this.unschedule(timer);
    return result === 'done';
  }

  private async stopHandle(handle: WorkerHandle, reason: string): Promise<void> {
    if (this.launcher.stop) {
      await this.launcher.stop(handle, reason);
    } else if (handle.stop) {
      await handle.stop(reason);
    }
  }

  private cancelRetry(worker: WorkerRecord): void {
    if (worker.retryTimer !== undefined) {
      this.unschedule(worker.retryTimer);
      worker.retryTimer = undefined;
    }
  }

  private requireWorker(tenantId: string): WorkerRecord {
    const worker = this.workers.get(tenantId);
    if (!worker) throw new SupervisorError('WORKER_NOT_FOUND', `Worker ${tenantId} is not registered.`);
    return worker;
  }

  private requireReadyWorker(tenantId: string): WorkerRecord {
    const worker = this.requireWorker(tenantId);
    if (worker.state !== 'ready') throw new SupervisorError('WORKER_NOT_READY', `Worker ${tenantId} is not ready.`);
    return worker;
  }

  private snapshot(worker: WorkerRecord): WorkerSnapshot;
  private snapshot(worker: undefined): undefined;
  private snapshot(worker: WorkerRecord | undefined): WorkerSnapshot | undefined;
  private snapshot(worker: WorkerRecord | undefined): WorkerSnapshot | undefined {
    if (!worker) return undefined;
    return {
      tenantId: worker.spec.tenantId,
      generation: worker.generation,
      state: worker.state,
      pendingRequests: worker.pendingRequests,
      concurrentRequests: worker.concurrentRequests,
      subscriberCount: worker.subscriptions.size,
      crashCount: worker.crashTimes.length,
      crashTimes: [...worker.crashTimes],
      ...(worker.backoffMs === undefined ? {} : { backoffMs: worker.backoffMs }),
      ...(worker.backoffUntil === undefined ? {} : { backoffUntil: worker.backoffUntil }),
      ...(worker.lastError === undefined ? {} : { lastError: worker.lastError }),
      ...(worker.handle === undefined ? {} : { handleId: worker.handle.id }),
    };
  }

  private publishState(worker: WorkerRecord): WorkerSnapshot {
    const snapshot = this.snapshot(worker);
    try { this.onStateChange?.(snapshot); } catch { /* Observers must not change lifecycle outcomes. */ }
    return snapshot;
  }
}

function requireApplianceAdmin(actor: SupervisorActor): void {
  if (actor.applianceAdmin !== true) throw new SupervisorError('ADMIN_REQUIRED', 'An appliance-admin flag is required for worker retry or unquarantine.');
}

function isActive(state: WorkerLifecycleState): boolean { return state === 'starting' || state === 'ready' || state === 'draining'; }
function positiveLimit(value: number, name: string): number { if (!Number.isSafeInteger(value) || value <= 0) throw new RangeError(`${name} must be a positive integer.`); return value; }
function nonNegativeLimit(value: number, name: string): number { if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(`${name} must be a non-negative integer.`); return value; }
function sanitizeReason(reason: string): string { return reason.replace(/[\r\n\t]+/g, ' ').slice(0, 512); }
