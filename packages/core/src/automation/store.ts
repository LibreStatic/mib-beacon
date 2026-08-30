import type { StorageAdapter } from '@mibbeacon/transport';
import {
  AutomationStateConflictError,
  type AutomationEvent,
  type AutomationRun,
  type AutomationRunInput,
  type AutomationRunState,
  type AutomationProfile,
} from './types';

interface RunRow {
  id: string;
  trigger_json: string;
  action_id: string;
  action_kind: string;
  action_ordinal: number;
  snapshot_json: string;
  state: AutomationRunState;
  attempt: number;
  next_attempt_at: number;
  lease_owner: string | null;
  lease_expires_at: number | null;
  created_at: number;
  updated_at: number;
  error_code: string | null;
  error_message: string | null;
  retry_of_run_id: string | null;
  output_summary_json: string | null;
  revision: number;
}

interface EventRow {
  id: number;
  run_id: string;
  from_state: AutomationRunState | null;
  to_state: AutomationRunState;
  at: number;
  detail_json: string | null;
}

const TERMINAL: AutomationRunState[] = ['succeeded', 'failed', 'uncertain', 'cancelled'];
const TRANSITIONS: Record<AutomationRunState, AutomationRunState[]> = {
  queued: ['running', 'cancelled'],
  running: ['succeeded', 'failed', 'uncertain', 'cancelled'],
  succeeded: [],
  failed: [],
  uncertain: [],
  cancelled: [],
};

function id(prefix: string): string {
  const random = globalThis.crypto?.randomUUID?.();
  return `${prefix}-${random ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`;
}

function jsonObject(source: string | null): Record<string, unknown> | undefined {
  if (source === null) return undefined;
  try {
    const value = JSON.parse(source) as unknown;
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

function record(row: RunRow): AutomationRun {
  return {
    id: row.id,
    trigger: JSON.parse(row.trigger_json) as AutomationRun['trigger'],
    actionId: row.action_id,
    actionKind: row.action_kind,
    actionOrdinal: row.action_ordinal,
    snapshot: JSON.parse(row.snapshot_json) as Record<string, unknown>,
    state: row.state,
    attempt: row.attempt,
    nextAttemptAt: row.next_attempt_at,
    ...(row.lease_owner === null ? {} : { leaseOwner: row.lease_owner }),
    ...(row.lease_expires_at === null ? {} : { leaseExpiresAt: row.lease_expires_at }),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(row.error_code === null ? {} : { errorCode: row.error_code }),
    ...(row.error_message === null ? {} : { errorMessage: row.error_message }),
    ...(row.retry_of_run_id === null ? {} : { retryOfRunId: row.retry_of_run_id }),
    ...(row.output_summary_json === null
      ? {}
      : { outputSummary: jsonObject(row.output_summary_json) ?? {} }),
    revision: row.revision,
  };
}

function event(row: EventRow): AutomationEvent {
  return {
    id: row.id,
    runId: row.run_id,
    ...(row.from_state === null ? {} : { fromState: row.from_state }),
    toState: row.to_state,
    at: row.at,
    ...(row.detail_json === null ? {} : { detail: jsonObject(row.detail_json) ?? {} }),
  };
}

function redacted(value: unknown, key?: string): unknown {
  if (key && /(secret|password|token|community|authkey|privkey|credential)/i.test(key))
    return '[REDACTED]';
  if (Array.isArray(value)) return value.map((item) => redacted(item));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([childKey, child]) => [childKey, redacted(child, childKey)]),
    );
  }
  return value;
}

export class AutomationStore {
  constructor(
    private readonly db: StorageAdapter,
    private readonly now: () => number = Date.now,
  ) {}

  enqueue(input: AutomationRunInput): AutomationRun {
    const now = input.now ?? this.now();
    const runId = input.id ?? id('automation-run');
    this.db.run(
      `INSERT INTO automation_runs
       (id, trigger_json, action_id, action_kind, action_ordinal, snapshot_json, state,
        attempt, next_attempt_at, lease_owner, lease_expires_at, created_at, updated_at,
        error_code, error_message, retry_of_run_id, output_summary_json, revision)
       VALUES (?, ?, ?, ?, ?, ?, 'queued', 0, ?, NULL, NULL, ?, ?, NULL, NULL, ?, NULL, 0)`,
      [
        runId,
        JSON.stringify(input.trigger),
        input.actionId,
        input.actionKind,
        Math.max(0, Math.trunc(input.actionOrdinal)),
        JSON.stringify(redacted(input.snapshot)),
        input.nextAttemptAt ?? now,
        now,
        now,
        input.retryOfRunId ?? null,
      ],
    );
    this.appendEvent(runId, undefined, 'queued', now, { actionId: input.actionId });
    return this.require(runId);
  }

  get(id: string): AutomationRun | null {
    const row = this.db.get<RunRow>('SELECT * FROM automation_runs WHERE id = ?', [id]);
    return row ? record(row) : null;
  }

  list(limit = 100): AutomationRun[] {
    return this.db
      .all<RunRow>('SELECT * FROM automation_runs ORDER BY created_at DESC, id DESC LIMIT ?', [
        Math.max(0, Math.trunc(limit)),
      ])
      .map(record);
  }

  listProfiles(): AutomationProfile[] {
    return this.db
      .all<{
        id: string;
        kind: AutomationProfile['kind'];
        name: string;
        config_json: string;
        secret_ref: string | null;
        enabled: number;
        created_at: number;
        updated_at: number;
      }>('SELECT * FROM automation_profiles ORDER BY name COLLATE NOCASE')
      .map((row) => ({
        id: row.id,
        kind: row.kind,
        name: row.name,
        config: jsonObject(row.config_json) ?? {},
        ...(row.secret_ref === null ? {} : { secretRef: row.secret_ref }),
        enabled: row.enabled === 1,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
  }

  listDue(now = this.now(), limit = 20): AutomationRun[] {
    return this.db
      .all<RunRow>(
        `SELECT * FROM automation_runs
         WHERE state = 'queued' AND next_attempt_at <= ?
         ORDER BY next_attempt_at, action_ordinal, created_at, id LIMIT ?`,
        [now, Math.max(0, Math.trunc(limit))],
      )
      .map(record);
  }

  leaseDue(owner: string, leaseMs: number, now = this.now(), limit = 1): AutomationRun[] {
    const leased: AutomationRun[] = [];
    this.db.transaction(() => {
      for (const candidate of this.listDue(now, limit)) {
        const result = this.db.run(
          `UPDATE automation_runs
           SET state = 'running', attempt = attempt + 1, lease_owner = ?,
               lease_expires_at = ?, updated_at = ?, revision = revision + 1
           WHERE id = ? AND state = 'queued' AND revision = ?`,
          [owner, now + Math.max(1, leaseMs), now, candidate.id, candidate.revision],
        );
        if (result.changes !== 1) continue;
        this.appendEvent(candidate.id, 'queued', 'running', now, { owner });
        const current = this.require(candidate.id);
        leased.push(current);
      }
    });
    return leased;
  }

  expireLeases(now = this.now()): number {
    const rows = this.db.all<RunRow>(
      `SELECT * FROM automation_runs
       WHERE state = 'running' AND lease_expires_at IS NOT NULL AND lease_expires_at <= ?`,
      [now],
    );
    let count = 0;
    this.db.transaction(() => {
      for (const row of rows) {
        const result = this.db.run(
          `UPDATE automation_runs
           SET state = 'uncertain', lease_owner = NULL, lease_expires_at = NULL,
               updated_at = ?, error_code = ?, error_message = ?, revision = revision + 1
           WHERE id = ? AND state = 'running' AND revision = ?`,
          [
            now,
            'LEASE_EXPIRED',
            'Worker lease expired after execution began.',
            row.id,
            row.revision,
          ],
        );
        if (result.changes === 1) {
          count++;
          this.appendEvent(row.id, 'running', 'uncertain', now, { code: 'LEASE_EXPIRED' });
        }
      }
    });
    return count;
  }

  /**
   * Reconcile work owned by a scheduler that is stopping. A scheduler cannot
   * know whether an external side effect was accepted once its bounded drain
   * window ends, so its still-running leases become uncertain via CAS.
   */
  reconcileLeases(owner: string, now = this.now()): number {
    const rows = this.db.all<RunRow>(
      `SELECT * FROM automation_runs
       WHERE state = 'running' AND lease_owner = ?`,
      [owner],
    );
    let count = 0;
    this.db.transaction(() => {
      for (const row of rows) {
        const result = this.db.run(
          `UPDATE automation_runs
           SET state = 'uncertain', lease_owner = NULL, lease_expires_at = NULL,
               updated_at = ?, error_code = ?, error_message = ?, revision = revision + 1
           WHERE id = ? AND state = 'running' AND lease_owner = ? AND revision = ?`,
          [
            now,
            'SCHEDULER_STOPPED',
            'Scheduler stopped before the side-effect outcome was known.',
            row.id,
            owner,
            row.revision,
          ],
        );
        if (result.changes === 1) {
          count++;
          this.appendEvent(row.id, 'running', 'uncertain', now, {
            code: 'SCHEDULER_STOPPED',
            owner,
          });
        }
      }
    });
    return count;
  }

  transition(
    id: string,
    from: AutomationRunState,
    to: AutomationRunState,
    patch: {
      errorCode?: string;
      errorMessage?: string;
      outputSummary?: Record<string, unknown>;
      nextAttemptAt?: number;
      now?: number;
    } = {},
  ): AutomationRun {
    if (!TRANSITIONS[from].includes(to)) {
      throw new AutomationStateConflictError(`Illegal automation transition ${from} → ${to}.`);
    }
    const current = this.require(id);
    const now = patch.now ?? this.now();
    const result = this.db.run(
      `UPDATE automation_runs
       SET state = ?, updated_at = ?, lease_owner = NULL, lease_expires_at = NULL,
           error_code = ?, error_message = ?, output_summary_json = ?,
           next_attempt_at = COALESCE(?, next_attempt_at), revision = revision + 1
       WHERE id = ? AND state = ? AND revision = ?`,
      [
        to,
        now,
        patch.errorCode ?? null,
        patch.errorMessage ?? null,
        patch.outputSummary ? JSON.stringify(redacted(patch.outputSummary)) : null,
        patch.nextAttemptAt ?? null,
        id,
        from,
        current.revision,
      ],
    );
    if (result.changes !== 1) throw new AutomationStateConflictError();
    this.appendEvent(id, from, to, now, patch.errorCode ? { code: patch.errorCode } : undefined);
    return this.require(id);
  }

  cancel(id: string, now = this.now()): AutomationRun {
    return this.transition(
      id,
      this.require(id).state === 'queued' ? 'queued' : 'running',
      'cancelled',
      {
        now,
      },
    );
  }

  retry(id: string, now = this.now()): AutomationRun {
    const previous = this.require(id);
    if (!TERMINAL.includes(previous.state)) {
      throw new AutomationStateConflictError('Only terminal automation runs can be retried.');
    }
    return this.enqueue({
      trigger: previous.trigger,
      actionId: previous.actionId,
      actionKind: previous.actionKind,
      actionOrdinal: previous.actionOrdinal,
      snapshot: previous.snapshot,
      now,
      retryOfRunId: previous.id,
    });
  }

  events(runId: string): AutomationEvent[] {
    return this.db
      .all<EventRow>('SELECT * FROM automation_events WHERE run_id = ? ORDER BY id', [runId])
      .map(event);
  }

  auditExport(runId?: string): string {
    const runs = (
      runId
        ? [this.get(runId)].filter(Boolean)
        : this.db.all<RunRow>('SELECT * FROM automation_runs ORDER BY created_at, id').map(record)
    ) as AutomationRun[];
    const output = runs.map((run) => ({
      run: redacted(run),
      events: this.events(run.id).map((item) => redacted(item)),
    }));
    return JSON.stringify(output);
  }

  prune(before: number): number {
    const result = this.db.run(
      `DELETE FROM automation_runs WHERE updated_at < ? AND state IN ('succeeded', 'failed', 'uncertain', 'cancelled')`,
      [before],
    );
    return result.changes;
  }

  private require(id: string): AutomationRun {
    const run = this.get(id);
    if (!run) throw new Error(`Automation run not found: ${id}`);
    return run;
  }

  private appendEvent(
    runId: string,
    fromState: AutomationRunState | undefined,
    toState: AutomationRunState,
    at: number,
    detail?: Record<string, unknown>,
  ): void {
    this.db.run(
      `INSERT INTO automation_events (run_id, from_state, to_state, at, detail_json)
       VALUES (?, ?, ?, ?, ?)`,
      [runId, fromState ?? null, toState, at, detail ? JSON.stringify(redacted(detail)) : null],
    );
  }
}
