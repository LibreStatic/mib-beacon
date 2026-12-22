import type { StorageAdapter } from '@mibbeacon/transport';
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

function normalizedStage(input: HealthClassificationInput): SourceHealthStage {
  if (input.cancelled) return 'cancellation';
  if (input.timedOut) return 'timeout';
  if (input.disconnected) return 'unknown-after-disconnect';
  const value = String(input.stage ?? '').toLowerCase();
  if (value.includes('config')) return 'configuration';
  if (value.includes('dns') || value.includes('connect') || value.includes('network')) return 'connect';
  if (value.includes('tls') || value.includes('host-key') || value.includes('host key')) return 'tls-host-key';
  if (value.includes('auth')) return 'authentication';
  if (value.includes('index') || value.includes('list') || value.includes('retrieve') || value.includes('fetch') || value.includes('not-found')) return 'index-list';
  if (value.includes('valid')) return 'validation';
  if (value.includes('rate') || input.httpStatus === 429) return 'rate-limit';
  if (value.includes('timeout')) return 'timeout';
  if (value.includes('cancel')) return 'cancellation';
  if (value.includes('disconnect') || value.includes('unknown')) return 'unknown-after-disconnect';
  return input.ok ? 'validation' : 'connect';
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

export class ResolverHealthStore {
  constructor(private readonly db: StorageAdapter) {}

  save(record: ResolverSourceHealthRecord): void {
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
