import { TransportError, httpStatusStage, type StorageAdapter } from '@mibbeacon/transport';
import { redactDiagnostics } from './diagnostics/redaction';

export type SourceHealthState =
  | 'never-checked'
  | 'queued'
  | 'checking'
  | 'healthy'
  | 'degraded'
  | 'failed'
  | 'uncertain'
  | 'disabled';

export type SourceHealthStage =
  | 'configuration'
  | 'connect'
  | 'tls-host-key'
  | 'authentication'
  | 'index-list'
  | 'validation'
  | 'rate-limit'
  | 'timeout'
  | 'cancellation'
  | 'unknown-after-disconnect';

export interface HealthClassificationInput {
  ok?: boolean;
  stage?: string;
  error?: unknown;
  cancelled?: boolean;
  timedOut?: boolean;
  disconnected?: boolean;
  httpStatus?: number;
}

export interface HealthClassification {
  state: Extract<SourceHealthState, 'healthy' | 'degraded' | 'failed' | 'uncertain'>;
  stage: SourceHealthStage;
  errorMessage?: string;
}

export interface ResolverSourceHealthRecord {
  runId: string;
  sourceId: string;
  state: SourceHealthState;
  stage: SourceHealthStage;
  latencyMs?: number;
  checkedAt?: number;
  nextDueAt?: number;
  responseMetadata: Record<string, unknown>;
  errorMessage?: string;
  revision: number;
}

export interface ResolverSourceHealthView {
  sourceId: string;
  confirmed?: ResolverSourceHealthRecord;
  current?: ResolverSourceHealthRecord;
}

/** Stage of a free-form message, for errors raised without a typed stage. */
function messageStage(value: string): SourceHealthStage | undefined {
  if (/tls|certificate|host[ -]?key|host denied|self[- ]signed|host verification/.test(value))
    return 'tls-host-key';
  if (/auth|\blogin\b|permission denied|\b40[137]\b/.test(value)) return 'authentication';
  if (/\b429\b|rate[- ]?limit|too many requests/.test(value)) return 'rate-limit';
  if (/timeout|timed out|etimedout/.test(value)) return 'timeout';
  if (/dns|connect|network|socket|enotfound|eai_again|fetch failed|econn|unreachable/.test(value))
    return 'connect';
  if (/configur|secret|credential reference/.test(value)) return 'configuration';
  if (/index|list|retrieve|fetch|not-found|not found|http \d{3}/.test(value)) return 'index-list';
  if (/valid/.test(value)) return 'validation';
  if (/cancel|abort/.test(value)) return 'cancellation';
  if (/disconnect|unknown/.test(value)) return 'unknown-after-disconnect';
  return undefined;
}

/** Stage names that sources and transports report directly. */
const NAMED_STAGES: Record<string, SourceHealthStage> = {
  configuration: 'configuration',
  connect: 'connect',
  'tls-host-key': 'tls-host-key',
  auth: 'authentication',
  authentication: 'authentication',
  index: 'index-list',
  'index-list': 'index-list',
  fetch: 'index-list',
  retrieve: 'index-list',
  'not-found': 'index-list',
  validation: 'validation',
  'rate-limit': 'rate-limit',
  timeout: 'timeout',
  cancellation: 'cancellation',
  'unknown-after-disconnect': 'unknown-after-disconnect',
};

function normalizedStage(input: HealthClassificationInput): SourceHealthStage {
  if (input.cancelled) return 'cancellation';
  if (input.timedOut) return 'timeout';
  if (input.disconnected) return 'unknown-after-disconnect';
  const typed =
    input.error instanceof TransportError ? input.error : undefined;
  const status = input.httpStatus ?? typed?.httpStatus;
  if (status !== undefined && [401, 403, 407, 429].includes(status))
    return httpStatusStage(status) as SourceHealthStage;
  if (typed) return typed.stage;
  const stage = String(input.stage ?? '').toLowerCase();
  const message =
    input.error instanceof Error ? input.error.message : String(input.error ?? '');
  // A generic "fetch" stage says less than the message that came with it.
  const named = NAMED_STAGES[stage];
  if (named && !['fetch', 'connect'].includes(stage)) return named;
  return (
    messageStage(message.toLowerCase()) ??
    named ??
    messageStage(stage) ??
    (input.ok ? 'validation' : 'connect')
  );
}

/** Classifies a probe outcome without performing I/O or changing resolver state. */
export function classifyResolverHealth(input: HealthClassificationInput): HealthClassification {
  const stage = normalizedStage(input);
  if (input.ok === true) return { state: 'healthy', stage };
  if (stage === 'cancellation' || stage === 'unknown-after-disconnect') {
    return { state: 'uncertain', stage, errorMessage: redactedError(input.error) };
  }
  const rawStage = String(input.stage ?? '').toLowerCase();
  const state = stage === 'configuration' || stage === 'validation' || stage === 'rate-limit' || rawStage.includes('not-found')
    ? 'degraded'
    : 'failed';
  return { state, stage, errorMessage: redactedError(input.error) };
}

function redactedError(error: unknown): string | undefined {
  if (error === undefined || error === null) return undefined;
  const message = error instanceof Error ? error.message : String(error);
  return redactDiagnostics(message).value.slice(0, 500);
}

function confirmedState(state: SourceHealthState): boolean {
  return state === 'healthy' || state === 'degraded' || state === 'failed';
}

/** Keeps authoritative health visible while queued/checking/uncertain work is current. */
export function mergeResolverHealth(
  sourceId: string,
  records: readonly ResolverSourceHealthRecord[],
): ResolverSourceHealthView {
  const ordered = records.filter((record) => record.sourceId === sourceId)
    .slice().sort((a, b) => b.revision - a.revision || (b.checkedAt ?? 0) - (a.checkedAt ?? 0));
  return {
    sourceId,
    confirmed: ordered.find((record) => confirmedState(record.state)),
    current: ordered[0],
  };
}

interface HealthRow {
  run_id: string; source_id: string; state: SourceHealthState; stage: SourceHealthStage;
  latency_ms: number | null; checked_at: number | null; next_due_at: number | null;
  response_metadata_json: string; error_message: string | null; revision: number;
}

function fromRow(row: HealthRow): ResolverSourceHealthRecord {
  return {
    runId: row.run_id, sourceId: row.source_id, state: row.state, stage: row.stage,
    latencyMs: row.latency_ms ?? undefined, checkedAt: row.checked_at ?? undefined,
    nextDueAt: row.next_due_at ?? undefined,
    responseMetadata: JSON.parse(row.response_metadata_json) as Record<string, unknown>,
    errorMessage: row.error_message ?? undefined, revision: row.revision,
  };
}

/** Retention: the last 100 results, none older than 30 days. */
export const HEALTH_HISTORY_LIMIT = 100;
export const HEALTH_HISTORY_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1_000;

export class ResolverHealthStore {
  constructor(
    private readonly db: StorageAdapter,
    private readonly now: () => number = Date.now,
  ) {}

  /**
   * A probe that was queued or running when the process stopped has no known
   * outcome. Mark it uncertain and due so monitoring continues.
   */
  reconcileInterrupted(): void {
    this.db.run(
      `UPDATE resolver_source_health
       SET state = 'uncertain', stage = 'unknown-after-disconnect', next_due_at = ?,
           error_message = 'Probe ended before its outcome was confirmed'
       WHERE state IN ('queued', 'checking')`,
      [this.now()],
    );
  }

  save(record: ResolverSourceHealthRecord): void {
    this.db.transaction(() => {
      this.write(record);
      this.prune(record.sourceId);
    });
  }

  /** The newest result and the newest confirmed one survive regardless of age. */
  private prune(sourceId: string): void {
    this.db.run(
      `DELETE FROM resolver_source_health
       WHERE source_id = ?
         AND run_id NOT IN (
           SELECT run_id FROM (
             SELECT run_id FROM resolver_source_health WHERE source_id = ?
             ORDER BY revision DESC, checked_at DESC, run_id DESC LIMIT 1
           )
           UNION
           SELECT run_id FROM (
             SELECT run_id FROM resolver_source_health
             WHERE source_id = ? AND state IN ('healthy', 'degraded', 'failed')
             ORDER BY revision DESC, checked_at DESC, run_id DESC LIMIT 1
           )
         )
         AND (
           checked_at < ?
           OR run_id NOT IN (
             SELECT run_id FROM resolver_source_health WHERE source_id = ?
             ORDER BY revision DESC, checked_at DESC, run_id DESC LIMIT ?
           )
         )`,
      [
        sourceId,
        sourceId,
        sourceId,
        this.now() - HEALTH_HISTORY_MAX_AGE_MS,
        sourceId,
        HEALTH_HISTORY_LIMIT,
      ],
    );
  }

  private write(record: ResolverSourceHealthRecord): void {
    const metadata = boundedMetadata(record.responseMetadata);
    const errorMessage = record.errorMessage
      ? redactDiagnostics(record.errorMessage).value.slice(0, 500)
      : null;
    this.db.run(`INSERT INTO resolver_source_health
      (run_id, source_id, state, stage, latency_ms, checked_at, next_due_at,
       response_metadata_json, error_message, revision)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(run_id) DO UPDATE SET state=excluded.state, stage=excluded.stage,
       latency_ms=excluded.latency_ms, checked_at=excluded.checked_at,
       next_due_at=excluded.next_due_at, response_metadata_json=excluded.response_metadata_json,
       error_message=excluded.error_message, revision=excluded.revision`, [
      record.runId, record.sourceId, record.state, record.stage, record.latencyMs ?? null,
      record.checkedAt ?? null, record.nextDueAt ?? null, JSON.stringify(metadata),
      errorMessage, record.revision,
    ]);
  }

  list(sourceId: string): ResolverSourceHealthRecord[] {
    return this.db.all<HealthRow>(
      'SELECT * FROM resolver_source_health WHERE source_id = ? ORDER BY revision DESC, checked_at DESC, run_id DESC',
      [sourceId],
    ).map(fromRow);
  }

  history(sourceId: string, limit = 100): ResolverSourceHealthRecord[] {
    const bounded = Math.max(1, Math.min(100, Math.trunc(limit)));
    return this.db.all<HealthRow>(
      `SELECT * FROM resolver_source_health
       WHERE source_id = ? ORDER BY revision DESC, checked_at DESC, run_id DESC LIMIT ?`,
      [sourceId, bounded],
    ).map(fromRow);
  }

  nextRevision(sourceId: string): number {
    const row = this.db.get<{ revision: number | null }>(
      'SELECT MAX(revision) AS revision FROM resolver_source_health WHERE source_id = ?',
      [sourceId],
    );
    return (row?.revision ?? 0) + 1;
  }

  view(sourceId: string): ResolverSourceHealthView {
    return mergeResolverHealth(sourceId, this.list(sourceId));
  }
}

function boundedMetadata(value: Record<string, unknown>): Record<string, unknown> {
  const redacted = redactDiagnostics(value).value;
  const serialized = JSON.stringify(redacted);
  if (serialized.length <= 4_096) return redacted;
  return {
    truncated: true,
    summary: serialized.slice(0, 4_000),
  };
}
