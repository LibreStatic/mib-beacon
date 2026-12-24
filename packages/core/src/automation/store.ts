import type { SecretStore, StorageAdapter } from '@mibbeacon/transport';
import {
  AutomationStateConflictError,
  type AutomationEvent,
  type AutomationRun,
  type AutomationRunInput,
  type AutomationRunState,
  type AutomationProfileDraft,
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

interface ProfileRow {
  id: string;
  kind: AutomationProfile['kind'];
  name: string;
  config_json: string;
  secret_ref: string | null;
  enabled: number;
  created_at: number;
  updated_at: number;
}

const TERMINAL: AutomationRunState[] = ['succeeded', 'failed', 'uncertain', 'cancelled'];
const TRANSITIONS: Record<AutomationRunState, AutomationRunState[]> = {
  queued: ['running', 'cancelled', 'failed'],
  running: ['queued', 'succeeded', 'failed', 'uncertain', 'cancelled'],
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

export function sourceIdOf(trigger: AutomationRunInput['trigger']): string {
  return trigger.kind === 'trap-rule' ? trigger.ruleId : trigger.watchId;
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

/** The server a stored SMTP password is sent to, and whether TLS starts at once. */
function smtpDestination(config: unknown): string {
  const { host, port, secure } = (config ?? {}) as Record<string, unknown>;
  return JSON.stringify([String(host ?? '').trim().toLowerCase(), Number(port), Boolean(secure)]);
}

function idFor(prefix: string): string {
  const random = globalThis.crypto?.randomUUID?.();
  return `${prefix}-${random ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`;
}

function publicProfile(row: ProfileRow): AutomationProfile {
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    config: jsonObject(row.config_json) ?? {},
    ...(row.secret_ref === null ? {} : { credentialRequired: true }),
    enabled: row.enabled === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function publicProfileFromRecord(
  record: AutomationProfile & { secretRef?: string },
): AutomationProfile {
  const { secretRef: _secretRef, ...profile } = record;
  return profile;
}

export class AutomationStore {
  constructor(
    private readonly db: StorageAdapter,
    private readonly now: () => number = Date.now,
  ) {}

  /** Runs `work` in one transaction, for a trigger and its action runs. */
  atomically<T>(work: () => T): T {
    return this.db.transaction(work);
  }

  enqueue(input: AutomationRunInput): AutomationRun {
    return this.db.transaction(() => this.insert(input));
  }

  /** Records an action that could not be turned into work, so it stays visible. */
  recordFailure(input: AutomationRunInput, code: string, message: string): AutomationRun {
    return this.db.transaction(() => {
      const run = this.insert(input);
      return this.transition(run.id, 'queued', 'failed', {
        errorCode: code,
        errorMessage: message,
        now: input.now,
      });
    });
  }

  /** Runs created for one rule or watch since `since`; manual retries are not counted. */
  triggeredSince(sourceId: string, since: number): number {
    return (
      this.db.get<{ count: number }>(
        `SELECT COUNT(*) AS count FROM automation_runs
         WHERE source_id = ? AND created_at > ? AND retry_of_run_id IS NULL`,
        [sourceId, since],
      )?.count ?? 0
    );
  }

  /** Puts a run that certainly had no side effect back on the queue. */
  requeue(
    id: string,
    nextAttemptAt: number,
    patch: { errorCode?: string; errorMessage?: string; now?: number } = {},
  ): AutomationRun {
    return this.transition(id, 'running', 'queued', { ...patch, nextAttemptAt });
  }

  renewLease(id: string, owner: string, expiresAt: number): boolean {
    return (
      this.db.run(
        "UPDATE automation_runs SET lease_expires_at = ? WHERE id = ? AND state = 'running' AND lease_owner = ?",
        [expiresAt, id, owner],
      ).changes === 1
    );
  }

  private insert(input: AutomationRunInput): AutomationRun {
    const now = input.now ?? this.now();
    const runId = input.id ?? id('automation-run');
    this.db.run(
      `INSERT INTO automation_runs
       (id, trigger_json, action_id, action_kind, action_ordinal, snapshot_json, state,
        attempt, next_attempt_at, lease_owner, lease_expires_at, created_at, updated_at,
        error_code, error_message, retry_of_run_id, output_summary_json, revision, source_id)
       VALUES (?, ?, ?, ?, ?, ?, 'queued', 0, ?, NULL, NULL, ?, ?, NULL, NULL, ?, NULL, 0, ?)`,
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
        sourceIdOf(input.trigger),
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
      .all<ProfileRow>('SELECT * FROM automation_profiles ORDER BY name COLLATE NOCASE')
      .map((row) => publicProfile(row));
  }

  /** Internal lookup used by executors; the secret reference never crosses the API boundary. */
  getProfileRecord(id: string): (AutomationProfile & { secretRef?: string }) | null {
    const row = this.db.get<ProfileRow>('SELECT * FROM automation_profiles WHERE id = ?', [id]);
    if (!row) return null;
    return {
      ...publicProfile(row),
      ...(row.secret_ref === null ? {} : { secretRef: row.secret_ref }),
    };
  }

  async saveProfile(
    input: AutomationProfileDraft,
    secrets: SecretStore,
  ): Promise<AutomationProfile> {
    const name = input.name.trim();
    if (!name) throw new Error('Automation profile name is required.');
    if (!['smtp', 'command-template', 'shell-script', 'sound'].includes(input.kind)) {
      throw new Error(`Unsupported automation profile kind: ${input.kind}`);
    }
    if (!input.config || Array.isArray(input.config))
      throw new Error('Automation profile config must be an object.');
    if (input.clearSecret && input.secret !== undefined) {
      throw new Error('A profile update cannot set and clear its credential simultaneously.');
    }
    if (input.secret !== undefined && input.kind !== 'smtp') {
      throw new Error('Only SMTP profiles may contain a credential.');
    }
    if (input.secret !== undefined && !secrets.isEncrypted()) {
      throw new Error('Encrypted secret storage is required for automation credentials.');
    }
    const now = this.now();
    const id = input.id ?? idFor('automation-profile');
    const current = this.db.get<ProfileRow>('SELECT * FROM automation_profiles WHERE id = ?', [id]);
    if (
      current &&
      input.expectedUpdatedAt !== undefined &&
      current.updated_at !== input.expectedUpdatedAt
    ) {
      throw new AutomationStateConflictError(
        'Automation profile changed before this update completed.',
      );
    }
    if (input.kind === 'smtp' && !current && input.secret === undefined) {
      throw new Error('SMTP profiles require a password when created.');
    }
    // The stored password was entered for one server; another one needs it entered again.
    if (
      input.kind === 'smtp' &&
      current?.secret_ref &&
      input.secret === undefined &&
      !input.clearSecret &&
      smtpDestination(input.config) !== smtpDestination(JSON.parse(current.config_json))
    ) {
      throw new Error(
        'The mail server, port, or security of this profile changed. Enter its password again.',
      );
    }
    const ref = `automation/${id}/secret`;
    const previousSecret = current?.secret_ref ?? null;
    const nextSecret = input.clearSecret ? null : input.secret !== undefined ? ref : previousSecret;
    const persist = async (): Promise<AutomationProfile> => {
      const previousValue = previousSecret ? await secrets.get(previousSecret) : null;
      try {
        if (input.secret !== undefined) await secrets.set(ref, input.secret);
        if (input.clearSecret && previousSecret) await secrets.delete(previousSecret);
        const enabled = input.enabled ?? (current ? current.enabled === 1 : true);
        const result = current
          ? this.db.run(
              `UPDATE automation_profiles SET kind=?, name=?, config_json=?, secret_ref=?, enabled=?, updated_at=? WHERE id=? AND updated_at=?`,
              [
                input.kind,
                name,
                JSON.stringify(redacted(input.config)),
                nextSecret,
                enabled ? 1 : 0,
                now,
                id,
                current.updated_at,
              ],
            )
          : this.db.run(
              `INSERT INTO automation_profiles (id, kind, name, config_json, secret_ref, enabled, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                id,
                input.kind,
                name,
                JSON.stringify(redacted(input.config)),
                nextSecret,
                enabled ? 1 : 0,
                now,
                now,
              ],
            );
        if (current && result.changes !== 1) throw new AutomationStateConflictError();
        const saved = this.getProfileRecord(id);
        if (!saved) throw new Error('Automation profile was not persisted.');
        return publicProfileFromRecord(saved);
      } catch (error) {
        if (previousSecret) {
          if (previousValue === null) await secrets.delete(previousSecret);
          else await secrets.set(previousSecret, previousValue);
        } else if (input.secret !== undefined) {
          await secrets.delete(ref);
        }
        throw error;
      }
    };
    return persist();
  }

  async removeProfile(id: string, secrets: SecretStore): Promise<void> {
    const current = this.db.get<ProfileRow>('SELECT * FROM automation_profiles WHERE id = ?', [id]);
    if (!current) return;
    this.db.run('DELETE FROM automation_profiles WHERE id = ?', [id]);
    if (current.secret_ref) await secrets.delete(current.secret_ref);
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

  /** Work already being carried out cannot be taken back, so its outcome stays unknown. */
  cancel(id: string, now = this.now()): AutomationRun {
    if (this.require(id).state !== 'running')
      return this.transition(id, 'queued', 'cancelled', { now });
    return this.transition(id, 'running', 'uncertain', {
      errorCode: 'CANCELLED_WHILE_RUNNING',
      errorMessage: 'Cancelled while running; its effect may already have happened.',
      now,
    });
  }

  /**
   * Parks unfinished runs as uncertain, for data restored from a copy: they may have run
   * after the copy was taken. Retrying one sends it again.
   */
  holdUnfinishedRuns(now = this.now()): number {
    return this.db.transaction(() => {
      const rows = this.db.all<RunRow>(
        "SELECT * FROM automation_runs WHERE state IN ('queued', 'running')",
      );
      for (const row of rows) {
        this.db.run(
          `UPDATE automation_runs
           SET state = 'uncertain', lease_owner = NULL, lease_expires_at = NULL,
               updated_at = ?, error_code = ?, error_message = ?, revision = revision + 1
           WHERE id = ?`,
          [
            now,
            'RESTORED_COPY',
            'This run was still waiting in restored data and may already have been carried out. Retry it to send it again.',
            row.id,
          ],
        );
        this.appendEvent(row.id, row.state, 'uncertain', now, { code: 'RESTORED_COPY' });
      }
      return rows.length;
    });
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

  /** Deletes finished runs older than `before`, together with their events. */
  prune(before: number): number {
    return this.db.transaction(() => {
      const { changes } = this.db.run(
        `DELETE FROM automation_runs WHERE updated_at < ? AND state IN ('succeeded', 'failed', 'uncertain', 'cancelled')`,
        [before],
      );
      this.db.run(
        'DELETE FROM automation_events WHERE run_id NOT IN (SELECT id FROM automation_runs)',
      );
      return changes;
    });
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
