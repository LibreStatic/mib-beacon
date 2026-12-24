import type { AutomationRun } from './types';
import type { AutomationStore } from './store';

export interface AutomationExecutionResult {
  state: 'succeeded' | 'failed' | 'uncertain';
  errorCode?: string;
  errorMessage?: string;
  outputSummary?: Record<string, unknown>;
  /** Set only when nothing was delivered and trying again is safe. */
  retryable?: boolean;
}

export interface AutomationExecutor {
  execute(run: AutomationRun): Promise<AutomationExecutionResult>;
}

export interface AutomationSchedulerOptions {
  owner: string;
  leaseMs?: number;
  concurrency?: number;
  now?: () => number;
  /** Maximum time to wait for executors before reconciling owned leases. */
  shutdownGraceMs?: number;
  /** Delay before each retry of a retryable failure; the last one repeats. */
  retryDelaysMs?: readonly number[];
  maxAttempts?: number;
  /** A run still executing after this is no longer renewed and becomes uncertain. */
  maxExecutionMs?: number;
  /** While true no queued run is started; runs already executing finish. */
  isPaused?: () => boolean;
  /** Called after every state change made by this scheduler. */
  onRun?: (run: AutomationRun) => void;
}

type AutomationSchedulerLifecycle = 'stopped' | 'running' | 'stopping';

const DEFAULT_MAX_EXECUTION_MS = 5 * 60_000;

/** One scheduler instance owns a bounded set of leases for one engine/tenant. */
export class AutomationScheduler {
  private lifecycle: AutomationSchedulerLifecycle = 'stopped';
  private inFlight = 0;
  private readonly drainWaiters = new Set<() => void>();
  private stopPromise: Promise<void> | undefined;

  constructor(
    private readonly store: AutomationStore,
    private readonly executor: AutomationExecutor,
    private readonly options: AutomationSchedulerOptions,
  ) {}

  start(): void {
    if (this.lifecycle === 'running') return;
    if (this.lifecycle === 'stopping') {
      throw new Error('Automation scheduler is still stopping.');
    }
    // A new engine instance may inherit leases from a crashed worker. Only
    // expired leases are reconciled here; live leases remain owned by their
    // original worker until their safety deadline.
    this.store.expireLeases(this.options.now?.() ?? Date.now());
    this.lifecycle = 'running';
  }

  async tick(): Promise<number> {
    if (this.lifecycle !== 'running') return 0;
    const now = this.options.now?.() ?? Date.now();
    this.store.expireLeases(now);
    if (this.options.isPaused?.()) return 0;
    const capacity = Math.max(0, (this.options.concurrency ?? 4) - this.inFlight);
    if (!capacity) return 0;
    const runs = this.store.leaseDue(
      this.options.owner,
      this.options.leaseMs ?? 30_000,
      now,
      capacity,
    );
    this.inFlight += runs.length;
    await Promise.all(runs.map((run) => this.executeOne(run)));
    return runs.length;
  }

  async stop(): Promise<void> {
    if (this.lifecycle === 'stopped') return;
    if (this.stopPromise) return this.stopPromise;

    this.lifecycle = 'stopping';
    this.stopPromise = (async () => {
      const drained = await this.waitForDrainOrTimeout(this.options.shutdownGraceMs ?? 5_000);
      if (!drained && this.inFlight > 0) {
        // Do not wait indefinitely for a transport that may never resolve.
        // executeOne's later CAS completion is intentionally rejected.
        this.store.reconcileLeases(this.options.owner, this.options.now?.() ?? Date.now());
      }
      this.lifecycle = 'stopped';
    })();
    try {
      await this.stopPromise;
    } finally {
      this.stopPromise = undefined;
    }
  }

  private async executeOne(run: AutomationRun): Promise<void> {
    const now = () => this.options.now?.() ?? Date.now();
    const leaseMs = this.options.leaseMs ?? 30_000;
    const started = Date.now();
    // Keep the lease while the executor is working, up to a hard limit.
    const heartbeat = setInterval(
      () => {
        if (Date.now() - started > (this.options.maxExecutionMs ?? DEFAULT_MAX_EXECUTION_MS))
          return;
        this.store.renewLease(run.id, this.options.owner, now() + leaseMs);
      },
      Math.max(10, Math.floor(leaseMs / 3)),
    );
    (heartbeat as unknown as { unref?: () => void }).unref?.();
    try {
      this.options.onRun?.(run);
      const result = await this.executeWithinLimit(run);
      const patch = {
        errorCode: result.errorCode,
        errorMessage: result.errorMessage,
        now: now(),
      };
      if (
        result.state === 'failed' &&
        result.retryable &&
        run.attempt < (this.options.maxAttempts ?? 3)
      ) {
        const delays = this.options.retryDelaysMs ?? [5_000, 30_000, 120_000];
        const delay = delays[Math.min(run.attempt, delays.length) - 1] ?? 0;
        this.announce(this.store.requeue(run.id, now() + delay, patch));
      } else {
        this.announce(
          this.store.transition(run.id, 'running', result.state, {
            ...patch,
            outputSummary: result.outputSummary,
          }),
        );
      }
    } catch (error) {
      try {
        this.announce(
          this.store.transition(run.id, 'running', 'uncertain', {
            errorCode: 'EXECUTOR_UNKNOWN',
            errorMessage: error instanceof Error ? error.message : String(error),
            now: now(),
          }),
        );
      } catch {
        // A lease expiry or another worker won the CAS race; its state is authoritative.
      }
    } finally {
      clearInterval(heartbeat);
      this.inFlight -= 1;
      if (this.inFlight === 0) {
        for (const resolve of this.drainWaiters) resolve();
        this.drainWaiters.clear();
      }
    }
  }

  /** An executor that never settles must not hold its slot for ever. */
  private async executeWithinLimit(run: AutomationRun): Promise<AutomationExecutionResult> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<AutomationExecutionResult>((resolve) => {
      timer = setTimeout(
        () =>
          resolve({
            state: 'uncertain',
            errorCode: 'EXECUTION_TIMEOUT',
            errorMessage: 'The action did not finish in time; its outcome is unknown.',
          }),
        this.options.maxExecutionMs ?? DEFAULT_MAX_EXECUTION_MS,
      );
    });
    try {
      return await Promise.race([this.executor.execute(run), limit]);
    } finally {
      clearTimeout(timer);
    }
  }

  // The state change must happen whether or not anyone listens, so it is never
  // written as an argument of an optional call.
  private announce(run: AutomationRun): void {
    this.options.onRun?.(run);
  }

  private waitForDrainOrTimeout(timeoutMs: number): Promise<boolean> {
    if (this.inFlight === 0) return Promise.resolve(true);
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (drained: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.drainWaiters.delete(onDrain);
        resolve(drained);
      };
      const onDrain = () => finish(true);
      this.drainWaiters.add(onDrain);
      const timer = setTimeout(() => finish(false), Math.max(0, timeoutMs));
    });
  }
}
