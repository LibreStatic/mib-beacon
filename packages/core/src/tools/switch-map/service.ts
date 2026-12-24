import type { DecodedVarbind } from '../../snmp/types';
import type {
  SwitchMapDiagnostic,
  SwitchMapDiagnosticSource,
  SwitchMapResult,
  SwitchMapWarning,
} from './types';

export const SWITCH_MAP_ROOTS = {
  dot1dBasePortIfIndex: '1.3.6.1.2.1.17.1.4.1.2',
  ifNameTable: '1.3.6.1.2.1.31.1.1.1.1',
  ifDescrTable: '1.3.6.1.2.1.2.2.1.2',
  dot1dTpFdbTable: '1.3.6.1.2.1.17.4.3.1',
  dot1qVlanFdbId: '1.3.6.1.2.1.17.7.1.4.2.1.3',
  dot1qTpFdbTable: '1.3.6.1.2.1.17.7.1.2.2.1',
  ipNetToPhysicalTable: '1.3.6.1.2.1.4.35.1',
  ipNetToMediaTable: '1.3.6.1.2.1.4.22.1',
  lldpRemTable: '1.0.8802.1.1.2.1.4.1',
  lldpLocPortTable: '1.0.8802.1.1.2.1.3.7',
} as const;

export type SwitchMapRoot = keyof typeof SWITCH_MAP_ROOTS;

export interface SwitchMapProbeResponse {
  supported: boolean;
  /** A table can answer but still be incomplete or access-limited. */
  partial?: boolean;
  reason?: string;
}

export interface SwitchMapWalkResult {
  rows: readonly DecodedVarbind[];
  /** True when the adapter observed more rows than the requested bound. */
  truncated?: boolean;
  timeMarkStart?: number;
  timeMarkEnd?: number;
}

export interface SwitchMapWalkClient {
  probe(rootOid: string, signal: AbortSignal): Promise<SwitchMapProbeResponse>;
  walk(
    rootOid: string,
    options: { maxRows: number; signal: AbortSignal },
  ): Promise<SwitchMapWalkResult>;
}

export interface SwitchMapCollectionOptions {
  maxRows?: number;
  staleEvidenceThresholdMs?: number;
  now?: () => number;
}

export type SwitchMapTableState = 'supported' | 'partial' | 'unsupported' | 'failed' | 'cancelled';

export interface SwitchMapTableResult {
  root: SwitchMapRoot;
  source: SwitchMapDiagnosticSource;
  state: SwitchMapTableState;
  rows: readonly DecodedVarbind[];
  collectedAt?: number;
  timeMarkStart?: number;
  timeMarkEnd?: number;
  error?: string;
}

export interface SwitchMapProbeResult {
  roots: Record<SwitchMapRoot, SwitchMapProbeResponse & { state: Exclude<SwitchMapTableState, 'cancelled'> }>;
  warnings: SwitchMapWarning[];
  diagnostics: SwitchMapDiagnostic[];
}

export interface SwitchMapCollectionResult {
  tables: SwitchMapTableResult[];
  probe: SwitchMapProbeResult;
  rowsCollected: number;
  truncated: boolean;
  cancelled: boolean;
  warnings: SwitchMapWarning[];
  diagnostics: SwitchMapDiagnostic[];
  /** Normalized evidence can be supplied by an adapter without re-walking. */
  normalized?: SwitchMapResult;
}

const PROBE_ORDER: readonly SwitchMapRoot[] = [
  'dot1dBasePortIfIndex',
  'ifNameTable',
  'ifDescrTable',
  'dot1dTpFdbTable',
  'dot1qVlanFdbId',
  'dot1qTpFdbTable',
  'ipNetToPhysicalTable',
  'ipNetToMediaTable',
  'lldpRemTable',
  'lldpLocPortTable',
];

const ROOT_SOURCE: Record<SwitchMapRoot, SwitchMapDiagnosticSource> = {
  dot1dBasePortIfIndex: 'bridge-port',
  ifNameTable: 'bridge-port',
  ifDescrTable: 'bridge-port',
  dot1dTpFdbTable: 'dot1d-fdb',
  dot1qVlanFdbId: 'vlan',
  dot1qTpFdbTable: 'dot1q-fdb',
  ipNetToPhysicalTable: 'ip-net-to-physical',
  ipNetToMediaTable: 'legacy-arp',
  lldpRemTable: 'lldp',
  lldpLocPortTable: 'lldp',
};

export const SWITCH_MAP_ROOT_SOURCES = ROOT_SOURCE;

export class SwitchMapCollectionService {
  private readonly maxRows: number;
  private readonly staleEvidenceThresholdMs: number;
  private readonly now: () => number;

  constructor(
    private readonly client: SwitchMapWalkClient,
    options: SwitchMapCollectionOptions = {},
  ) {
    this.maxRows = Math.max(1, Math.min(100_000, Math.trunc(options.maxRows ?? 100_000)));
    this.staleEvidenceThresholdMs = Math.max(0, Math.trunc(options.staleEvidenceThresholdMs ?? 60_000));
    this.now = options.now ?? Date.now;
  }

  async probe(signal: AbortSignal = new AbortController().signal): Promise<SwitchMapProbeResult> {
    const roots = {} as SwitchMapProbeResult['roots'];
    const warnings: SwitchMapWarning[] = [];
    const diagnostics: SwitchMapDiagnostic[] = [];
    for (const root of PROBE_ORDER) {
      if (signal.aborted) break;
      try {
        const response = await this.client.probe(SWITCH_MAP_ROOTS[root], signal);
        const state = response.supported ? (response.partial ? 'partial' : 'supported') : 'unsupported';
        roots[root] = { ...response, state };
        if (!response.supported) {
          warnings.push({ code: 'missing-table', message: `${root} is unsupported`, source: ROOT_SOURCE[root] });
        }
        if (response.reason && response.supported) {
          diagnostics.push({ source: ROOT_SOURCE[root], message: response.reason });
        }
      } catch (error) {
        const message = errorMessage(error);
        const state = classifyProbeFailure(message);
        roots[root] = {
          supported: false,
          state,
          reason: message,
        };
        warnings.push({ code: 'missing-table', message: `${root}: ${message}`, source: ROOT_SOURCE[root] });
        diagnostics.push({ source: ROOT_SOURCE[root], message });
      }
    }
    return { roots, warnings: uniqueWarnings(warnings), diagnostics };
  }

  async collect(signal: AbortSignal = new AbortController().signal): Promise<SwitchMapCollectionResult> {
    const probe = await this.probe(signal);
    const tables: SwitchMapTableResult[] = [];
    const warnings = [...probe.warnings];
    const diagnostics = [...probe.diagnostics];
    let rowsCollected = 0;
    let truncated = false;
    let cancelled = signal.aborted;
    const collectedAt: number[] = [];

    for (const root of PROBE_ORDER) {
      const capability = probe.roots[root];
      if (!capability || !capability.supported) continue;
      if (
        root === 'ipNetToMediaTable' &&
        tables.some(
          (table) =>
            table.root === 'ipNetToPhysicalTable' &&
            table.state === 'supported' &&
            // physAddress column, InetAddressType ipv4(1) or ipv4z(3)
            table.rows.some(
              (row) =>
                !row.isError &&
                /^\.4\.\d+\.[13]\./.test(row.oid.slice(SWITCH_MAP_ROOTS.ipNetToPhysicalTable.length)),
            ),
        )
      ) {
        // Legacy ARP is a fallback, not a second source to duplicate every IP.
        continue;
      }
      if (
        root === 'ifDescrTable' &&
        tables.some(
          (table) =>
            table.root === 'ifNameTable' &&
            table.state === 'supported' &&
            table.rows.some((row) => !row.isError),
        )
      ) {
        // IF-MIB ifDescr is only the portable fallback for missing ifName.
        continue;
      }
      if (signal.aborted) {
        cancelled = true;
        break;
      }
      const remaining = this.maxRows - rowsCollected;
      if (remaining <= 0) {
        truncated = true;
        break;
      }
      try {
        const result = await this.client.walk(SWITCH_MAP_ROOTS[root], { maxRows: remaining, signal });
        const accepted = result.rows.slice(0, remaining);
        rowsCollected += accepted.length;
        if (result.truncated === true || accepted.length < result.rows.length) {
          truncated = true;
          if (truncated) warnings.push({ code: 'truncated', message: `Raw row cap reached while walking ${root}`, source: ROOT_SOURCE[root] });
        }
        const completedAt = this.now();
        collectedAt.push(completedAt);
        const table: SwitchMapTableResult = {
          root,
          source: ROOT_SOURCE[root],
          state: capability.state === 'partial' ? 'partial' : 'supported',
          rows: accepted,
          collectedAt: completedAt,
          ...(result.timeMarkStart === undefined ? {} : { timeMarkStart: result.timeMarkStart }),
          ...(result.timeMarkEnd === undefined ? {} : { timeMarkEnd: result.timeMarkEnd }),
        };
        tables.push(table);
        if (result.timeMarkStart !== undefined && result.timeMarkEnd !== undefined && result.timeMarkStart !== result.timeMarkEnd) {
          warnings.push({ code: 'time-mark-changed', message: `Time mark changed while walking ${root}`, source: ROOT_SOURCE[root] });
        }
        if (signal.aborted) {
          cancelled = true;
          break;
        }
      } catch (error) {
        const message = errorMessage(error);
        if (signal.aborted || /abort|cancel/i.test(message)) {
          cancelled = true;
          tables.push({ root, source: ROOT_SOURCE[root], state: 'cancelled', rows: [], collectedAt: this.now(), error: message });
          break;
        }
        const state = classifyProbeFailure(message);
        tables.push({ root, source: ROOT_SOURCE[root], state, rows: [], collectedAt: this.now(), error: message });
        diagnostics.push({ source: ROOT_SOURCE[root], message });
      }
      if (rowsCollected >= this.maxRows) break;
    }

    if (truncated) warnings.push({ code: 'truncated', message: `Collection was truncated at ${this.maxRows} raw rows` });
    if (collectedAt.length > 1) {
      const age = Math.max(...collectedAt) - Math.min(...collectedAt);
      if (age > this.staleEvidenceThresholdMs) {
        warnings.push({ code: 'stale-evidence', message: `Evidence tables span ${age}ms; threshold is ${this.staleEvidenceThresholdMs}ms` });
      }
    }
    if (cancelled) warnings.push({ code: 'cancelled', message: 'Switch map collection was cancelled' });
    return {
      tables,
      probe,
      rowsCollected,
      truncated,
      cancelled,
      warnings: uniqueWarnings(warnings),
      diagnostics: diagnostics.sort((left, right) => left.source.localeCompare(right.source) || left.message.localeCompare(right.message)),
    };
  }
}

function classifyProbeFailure(message: string): Exclude<SwitchMapTableState, 'supported' | 'cancelled'> {
  if (/no.?such|unsupported|not implemented/i.test(message)) return 'unsupported';
  return 'failed';
}

function uniqueWarnings(values: readonly SwitchMapWarning[]): SwitchMapWarning[] {
  const seen = new Set<string>();
  return values.filter((warning) => {
    const key = `${warning.code}:${warning.source ?? ''}:${warning.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
