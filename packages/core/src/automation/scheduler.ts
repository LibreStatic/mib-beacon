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
}

/** One scheduler instance owns a bounded set of leases for one engine/tenant. */
export class AutomationScheduler {
  private running = false;
  private inFlight = 0;

  constructor(
    private readonly store: AutomationStore,
    private readonly executor: AutomationExecutor,
    private readonly options: AutomationSchedulerOptions,
  ) {}

  start(): void {
    this.running = true;
  }

  async tick(): Promise<number> {
    if (!this.running) return 0;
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
    this.running = false;
    // The store's lease expiry is the restart/reconciliation boundary; do not
    // mark an in-flight side effect as failed during graceful shutdown.
    while (this.inFlight > 0) await new Promise<void>((resolve) => setTimeout(resolve, 0));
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
    }
  }
}
