import type { StorageAdapter } from '@mibbeacon/transport';
import { sha256Utf8 } from './mib-workspace-store';
import { canonicalJson } from './switch-map-store-types';
import type { SwitchMapResult } from '../tools/switch-map/types';

export interface SwitchMapSnapshotInput {
  agentId: string;
  result: SwitchMapResult;
  capturedAt?: number;
  truncated?: boolean;
  retention?: number;
}

export interface SwitchMapSnapshot extends SwitchMapSnapshotSummary {
  result: SwitchMapResult;
}

export interface SwitchMapSnapshotSummary {
  id: string;
  agentId: string;
  capturedAt: number;
  payloadHash: string;
  rowCount: number;
  truncated: boolean;
  warnings: string[];
  createdAt: number;
}

interface SwitchMapSnapshotRow {
  id: string;
  agent_id: string;
  captured_at: number;
  payload_hash: string;
  payload_json: string;
  warnings_json: string;
  row_count: number;
  truncated: number;
  created_at: number;
}

export class SwitchMapStoreError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SwitchMapStoreError';
  }
}

export class SwitchMapStore {
  private readonly makeId: (prefix: string) => string;

  constructor(
    private readonly db: StorageAdapter,
    private readonly now: () => number = Date.now,
    makeId?: (prefix: string) => string,
  ) {
    let sequence = 0;
    this.makeId = makeId ?? ((prefix) => `${prefix}-${this.now().toString(36)}-${++sequence}`);
  }

  save(input: SwitchMapSnapshotInput): SwitchMapSnapshotSummary {
    const agentId = input.agentId.trim();
    if (!agentId) throw new SwitchMapStoreError('Switch map snapshots require an agent ID');
    const payloadJson = canonicalJson(input.result);
    const payloadHash = sha256Utf8(payloadJson);
    const capturedAt = input.capturedAt ?? this.now();
    const createdAt = this.now();
    const id = this.makeId('switch-map');
    const summary: SwitchMapSnapshotSummary = {
      id,
      agentId,
      capturedAt,
      payloadHash,
      rowCount: input.result.endpoints.length,
      truncated: input.truncated ?? false,
      warnings: input.result.warnings.map(({ message }) => message).sort(compareText),
      createdAt,
    };
    this.db.transaction(() => {
      this.db.run(
        `INSERT INTO switch_map_snapshots
         (id, agent_id, captured_at, payload_hash, payload_json, warnings_json, row_count, truncated, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          agentId,
          capturedAt,
          payloadHash,
          payloadJson,
          JSON.stringify(summary.warnings),
          summary.rowCount,
          summary.truncated ? 1 : 0,
          createdAt,
        ],
      );
      this.prune(agentId, input.retention ?? 20);
    });
    return summary;
  }

  list(agentId?: string): SwitchMapSnapshotSummary[] {
    const rows = agentId
      ? this.db.all<SwitchMapSnapshotRow>('SELECT * FROM switch_map_snapshots WHERE agent_id = ? ORDER BY captured_at DESC, id DESC', [agentId])
      : this.db.all<SwitchMapSnapshotRow>('SELECT * FROM switch_map_snapshots ORDER BY captured_at DESC, id DESC');
    return rows.map(summaryFromRow);
  }

  get(id: string): SwitchMapSnapshot | null {
    const row = this.db.get<SwitchMapSnapshotRow>('SELECT * FROM switch_map_snapshots WHERE id = ?', [id]);
    if (!row) return null;
    return {
      ...summaryFromRow(row),
      result: JSON.parse(row.payload_json) as SwitchMapResult,
    };
  }

  remove(id: string): void {
    this.db.run('DELETE FROM switch_map_snapshots WHERE id = ?', [id]);
  }

  private prune(agentId: string, retention: number): void {
    const keep = Math.max(1, Math.min(100, Math.trunc(retention)));
    const rows = this.db.all<{ id: string }>(
      'SELECT id FROM switch_map_snapshots WHERE agent_id = ? ORDER BY captured_at DESC, id DESC LIMIT -1 OFFSET ?',
      [agentId, keep],
    );
    for (const row of rows) this.db.run('DELETE FROM switch_map_snapshots WHERE id = ?', [row.id]);
  }
}

function summaryFromRow(row: SwitchMapSnapshotRow): SwitchMapSnapshotSummary {
  return {
    id: row.id,
    agentId: row.agent_id,
    capturedAt: row.captured_at,
    payloadHash: row.payload_hash,
    rowCount: row.row_count,
    truncated: row.truncated !== 0,
    warnings: parseWarnings(row.warnings_json),
    createdAt: row.created_at,
  };
}

function parseWarnings(value: string): string[] {
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === 'string') : [];
  } catch {
    return [];
  }
}

function compareText(left: string, right: string): number {
  return left.localeCompare(right, 'en');
}
