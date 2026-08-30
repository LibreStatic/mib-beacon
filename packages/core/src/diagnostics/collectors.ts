import type { EngineCapabilities, EngineInfo, LogEntry } from '../api/engine-api';
import { redactDiagnostics, type RedactionOptions } from './redaction';

export type DiagnosticSectionId =
  | 'system'
  | 'capabilities'
  | 'settings-redacted'
  | 'database-summary'
  | 'runtime-history'
  | 'logs-redacted';

/**
 * Deliberately narrow input for local support data. Callers must provide
 * aggregates; this interface has no MIB, packet, credential, or source-body
 * fields by design.
 */
export interface DiagnosticSnapshot {
  engine: Pick<EngineInfo, 'platform' | 'host' | 'engineVersion' | 'netSnmpVersion'>;
  capabilities: EngineCapabilities;
  settings?: Record<string, unknown>;
  database?: { schemaVersion: number; tables: Record<string, number> };
  runtimeHistory?: Record<string, unknown>;
  logs?: readonly LogEntry[];
}

export interface DiagnosticCollectorContext {
  snapshot: DiagnosticSnapshot;
}

export interface DiagnosticCollector {
  id: DiagnosticSectionId;
  maxBytes: number;
  collect(context: DiagnosticCollectorContext): unknown | Promise<unknown>;
}

export interface DiagnosticSection {
  id: DiagnosticSectionId;
  value?: unknown;
  byteLength: number;
  redactionCounts: ReturnType<typeof redactDiagnostics>['counts'];
  error?: string;
  truncated: boolean;
}

export interface DiagnosticCollectionResult {
  sections: DiagnosticSection[];
}

export interface CollectDiagnosticsOptions {
  collectors?: readonly DiagnosticCollector[];
  timeoutMs?: number;
  redaction?: RedactionOptions;
}

const DEFAULT_MAX_BYTES = 256 * 1024;
const DEFAULT_TIMEOUT_MS = 2_000;
const LOG_LIMIT = 2_000;

function byteLength(value: unknown): number {
  const serialized = JSON.stringify(value);
  return new TextEncoder().encode(serialized).byteLength;
}

function safeError(error: unknown): string {
  const redacted = redactDiagnostics(String(error)).value;
  return typeof redacted === 'string' ? redacted : 'Collector failed';
}

function bounded(
  value: unknown,
  maxBytes: number,
): { value: unknown; byteLength: number; truncated: boolean } {
  const size = byteLength(value);
  if (size <= maxBytes) return { value, byteLength: size, truncated: false };
  const fallback = { truncated: true, originalByteLength: size, maxBytes };
  return { value: fallback, byteLength: byteLength(fallback), truncated: true };
}

function withTimeout<T>(task: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Collector timed out after ${timeoutMs}ms`)),
      timeoutMs,
    );
    task.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export function createDefaultDiagnosticCollectors(): DiagnosticCollector[] {
  return [
    {
      id: 'system',
      maxBytes: DEFAULT_MAX_BYTES,
      collect: ({ snapshot }) => ({
        platform: snapshot.engine.platform,
        host: snapshot.engine.host,
        engineVersion: snapshot.engine.engineVersion,
        netSnmpVersion: snapshot.engine.netSnmpVersion,
      }),
    },
    {
      id: 'capabilities',
      maxBytes: DEFAULT_MAX_BYTES,
      collect: ({ snapshot }) => snapshot.capabilities,
    },
    {
      id: 'settings-redacted',
      maxBytes: DEFAULT_MAX_BYTES,
      collect: ({ snapshot }) => snapshot.settings ?? {},
    },
    {
      id: 'database-summary',
      maxBytes: DEFAULT_MAX_BYTES,
      collect: ({ snapshot }) => snapshot.database ?? { schemaVersion: 0, tables: {} },
    },
    {
      id: 'runtime-history',
      maxBytes: DEFAULT_MAX_BYTES,
      collect: ({ snapshot }) => snapshot.runtimeHistory ?? {},
    },
    {
      id: 'logs-redacted',
      maxBytes: DEFAULT_MAX_BYTES,
      collect: ({ snapshot }) => (snapshot.logs ?? []).slice(-LOG_LIMIT),
    },
  ];
}

export async function collectDiagnostics(
  context: DiagnosticCollectorContext,
  options: CollectDiagnosticsOptions = {},
): Promise<DiagnosticCollectionResult> {
  const timeoutMs = Math.max(1, Math.trunc(options.timeoutMs ?? DEFAULT_TIMEOUT_MS));
  const collectors = options.collectors ?? createDefaultDiagnosticCollectors();
  const sections: DiagnosticSection[] = [];
  for (const collector of collectors) {
    try {
      const raw = await withTimeout(Promise.resolve(collector.collect(context)), timeoutMs);
      const redacted = redactDiagnostics(raw, options.redaction);
      const boundedResult = bounded(redacted.value, Math.max(1, collector.maxBytes));
      sections.push({
        id: collector.id,
        value: boundedResult.value,
        byteLength: boundedResult.byteLength,
        redactionCounts: redacted.counts,
        truncated: boundedResult.truncated,
      });
    } catch (error) {
      sections.push({
        id: collector.id,
        byteLength: 0,
        redactionCounts: { secret: 0, network: 0, filesystem: 0, identity: 0, command: 0 },
        error: safeError(error),
        truncated: false,
      });
    }
  }
  return { sections };
}
