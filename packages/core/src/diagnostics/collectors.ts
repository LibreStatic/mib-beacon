import type { EngineCapabilities, EngineInfo, LogEntry } from '../api/engine-api';
import {
  emptyRedactionCounts,
  redactDiagnostics,
  type KnownSensitiveValues,
  type RedactionOptions,
} from './redaction';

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
  /** Rows of the engine settings table; only allowlisted keys are exported. */
  settings?: Record<string, unknown>;
  /** UI preferences supplied by the host; only allowlisted keys are exported. */
  appSettings?: Record<string, unknown>;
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
  /** False when the collector builds a fixed schema whose keys are not user data. */
  classifyKeys?: boolean;
  /** Keep the newest items of an array instead of discarding an oversized section. */
  keepTail?: boolean;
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
  known?: KnownSensitiveValues;
}

const ENGINE_SETTING_KEYS = [
  'resolver.settings',
  'resolver.health.schedule',
  'live-mibs.settings',
] as const;
const APP_SETTING_KEYS = [
  'locale',
  'themeMode',
  'densityMode',
  'motionPreference',
  'openVsxThemeCatalog',
  'notificationPreferences',
] as const;

const DEFAULT_MAX_BYTES = 256 * 1024;
const DEFAULT_TIMEOUT_MS = 2_000;
const LOG_LIMIT = 2_000;

function byteLength(value: unknown): number {
  const serialized = JSON.stringify(value);
  return new TextEncoder().encode(serialized).byteLength;
}

function safeError(error: unknown, known?: KnownSensitiveValues): string {
  const redacted = redactDiagnostics(String(error), { known }).value;
  return typeof redacted === 'string' ? redacted : 'Collector failed';
}

/** Newest entries that fit in the limit when serialized one per line. */
function newestThatFit(items: readonly unknown[], maxBytes: number): unknown[] {
  let used = 0;
  let start = items.length;
  while (start > 0) {
    const size = byteLength(items[start - 1]) + 1;
    if (used + size > maxBytes) break;
    used += size;
    start--;
  }
  return items.slice(start);
}

function bounded(
  value: unknown,
  maxBytes: number,
  keepTail = false,
): { value: unknown; byteLength: number; truncated: boolean } {
  const size = byteLength(value);
  if (size <= maxBytes) return { value, byteLength: size, truncated: false };
  if (keepTail && Array.isArray(value)) {
    const tail = newestThatFit(value, maxBytes);
    return { value: tail, byteLength: byteLength(tail), truncated: true };
  }
  const fallback = { truncated: true, originalByteLength: size, maxBytes };
  return { value: fallback, byteLength: byteLength(fallback), truncated: true };
}

function pick(source: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
  return Object.fromEntries(
    keys.filter((key) => source[key] !== undefined).map((key) => [key, source[key]]),
  );
}

function settingsReport({ settings = {}, appSettings = {} }: DiagnosticSnapshot) {
  const engine = pick(settings, ENGINE_SETTING_KEYS);
  return {
    engine,
    app: pick(appSettings, APP_SETTING_KEYS),
    omittedEngineSettings: Object.keys(settings).length - Object.keys(engine).length,
  };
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
      classifyKeys: false,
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
      classifyKeys: false,
      maxBytes: DEFAULT_MAX_BYTES,
      collect: ({ snapshot }) => snapshot.capabilities,
    },
    {
      id: 'settings-redacted',
      maxBytes: DEFAULT_MAX_BYTES,
      collect: ({ snapshot }) => settingsReport(snapshot),
    },
    {
      id: 'database-summary',
      classifyKeys: false,
      maxBytes: DEFAULT_MAX_BYTES,
      collect: ({ snapshot }) => snapshot.database ?? { schemaVersion: 0, tables: {} },
    },
    {
      id: 'runtime-history',
      classifyKeys: false,
      maxBytes: DEFAULT_MAX_BYTES,
      collect: ({ snapshot }) => snapshot.runtimeHistory ?? {},
    },
    {
      id: 'logs-redacted',
      maxBytes: DEFAULT_MAX_BYTES,
      keepTail: true,
      collect: ({ snapshot }) =>
        (snapshot.logs ?? [])
          .slice(-LOG_LIMIT)
          .map(({ id, timestamp, level, message }) => ({ id, timestamp, level, message })),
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
      const redacted = redactDiagnostics(raw, {
        ...options.redaction,
        known: options.known,
        classifyKeys: collector.classifyKeys,
      });
      const boundedResult = bounded(
        redacted.value,
        Math.max(1, collector.maxBytes),
        collector.keepTail,
      );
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
        redactionCounts: emptyRedactionCounts(),
        error: safeError(error, options.known),
        truncated: false,
      });
    }
  }
  return { sections };
}
