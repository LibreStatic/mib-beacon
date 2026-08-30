import type { AutomationRun } from './types';
import type { AutomationStore } from './store';

export interface AutomationExecutionResult {
  state: 'succeeded' | 'failed' | 'uncertain';
  errorCode?: string;
  errorMessage?: string;
  outputSummary?: Record<string, unknown>;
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
}

type AutomationSchedulerLifecycle = 'stopped' | 'running' | 'stopping';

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
    try {
      const result = await this.executor.execute(run);
      this.store.transition(run.id, 'running', result.state, {
        errorCode: result.errorCode,
        errorMessage: result.errorMessage,
        outputSummary: result.outputSummary,
        now: this.options.now?.() ?? Date.now(),
      });
    } catch (error) {
      try {
        this.store.transition(run.id, 'running', 'uncertain', {
          errorCode: 'EXECUTOR_UNKNOWN',
          errorMessage: error instanceof Error ? error.message : String(error),
          now: this.options.now?.() ?? Date.now(),
        });
      } catch {
        // A lease expiry or another worker won the CAS race; its state is authoritative.
      }
    } finally {
      this.inFlight -= 1;
      if (this.inFlight === 0) {
        for (const resolve of this.drainWaiters) resolve();
        this.drainWaiters.clear();
      }
    }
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
