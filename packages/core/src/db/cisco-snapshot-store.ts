import type { StorageAdapter } from '@mibbeacon/transport';
import { sha256Utf8 } from './mib-workspace-store';
import { canonicalJson } from './switch-map-store-types';
import type { CiscoSnapshotCollected } from '../tools/cisco-snapshot/collectors';

export interface CiscoSnapshotInput { agentId: string; snapshot: CiscoSnapshotCollected; capturedAt?: number; retention?: number }
export interface CiscoSnapshotSummary { id: string; agentId: string; capturedAt: number; payloadHash: string; deviceIdentity: Record<string, unknown>; sectionStates: Record<string, string>; warnings: string[]; createdAt: number }
export interface CiscoSnapshot extends CiscoSnapshotSummary { snapshot: CiscoSnapshotCollected }
interface Row { id: string; agent_id: string; captured_at: number; device_identity_json: string; section_states_json: string; warnings_json: string; payload_hash: string; payload_json: string; created_at: number }

export class CiscoSnapshotStore {
  private readonly makeId: (prefix: string) => string;
  constructor(private readonly db: StorageAdapter, private readonly now = Date.now, makeId?: (prefix: string) => string) {
    let sequence = 0;
    this.makeId = makeId ?? ((prefix) => `${prefix}-${this.now().toString(36)}-${++sequence}`);
  }
  save(input: CiscoSnapshotInput): CiscoSnapshotSummary {
    const agentId = input.agentId.trim();
    if (!agentId) throw new Error('Cisco snapshots require an agent ID');
    const payloadJson = canonicalJson(input.snapshot);
    const summary: CiscoSnapshotSummary = { id: this.makeId('cisco-snapshot'), agentId, capturedAt: input.capturedAt ?? this.now(), payloadHash: sha256Utf8(payloadJson), deviceIdentity: identity(input.snapshot), sectionStates: Object.fromEntries(input.snapshot.sections.map((section) => [section.section, section.state])) as Record<string, string>, warnings: input.snapshot.sections.flatMap((section) => section.diagnostics.map(({ message }) => message)).sort(compare), createdAt: this.now() };
    this.db.transaction(() => {
      this.db.run(`INSERT INTO cisco_snapshot_snapshots (id, agent_id, captured_at, device_identity_json, section_states_json, warnings_json, payload_hash, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [summary.id, agentId, summary.capturedAt, JSON.stringify(summary.deviceIdentity), JSON.stringify(summary.sectionStates), JSON.stringify(summary.warnings), summary.payloadHash, payloadJson, summary.createdAt]);
      const keep = Math.max(1, Math.min(100, Math.trunc(input.retention ?? 20)));
      const old = this.db.all<{ id: string }>('SELECT id FROM cisco_snapshot_snapshots WHERE agent_id = ? ORDER BY captured_at DESC, id DESC LIMIT -1 OFFSET ?', [agentId, keep]);
      old.forEach(({ id }) => this.db.run('DELETE FROM cisco_snapshot_snapshots WHERE id = ?', [id]));
    });
    return summary;
  }
  list(agentId?: string): CiscoSnapshotSummary[] { const rows = agentId ? this.db.all<Row>('SELECT * FROM cisco_snapshot_snapshots WHERE agent_id = ? ORDER BY captured_at DESC, id DESC', [agentId]) : this.db.all<Row>('SELECT * FROM cisco_snapshot_snapshots ORDER BY captured_at DESC, id DESC'); return rows.map(summaryFromRow); }
  get(id: string): CiscoSnapshot | null { const row = this.db.get<Row>('SELECT * FROM cisco_snapshot_snapshots WHERE id = ?', [id]); return row ? { ...summaryFromRow(row), snapshot: JSON.parse(row.payload_json) as CiscoSnapshotCollected } : null; }
  remove(id: string): void { this.db.run('DELETE FROM cisco_snapshot_snapshots WHERE id = ?', [id]); }
}
function summaryFromRow(row: Row): CiscoSnapshotSummary { return { id: row.id, agentId: row.agent_id, capturedAt: row.captured_at, payloadHash: row.payload_hash, deviceIdentity: parseObject(row.device_identity_json), sectionStates: parseStringRecord(row.section_states_json), warnings: parseStrings(row.warnings_json), createdAt: row.created_at }; }
function identity(snapshot: CiscoSnapshotCollected): Record<string, unknown> { return Object.fromEntries((snapshot.sections.find(({ section }) => section === 'identity')?.values ?? []).map((value) => [value.oid, value.formattedValue ?? value.value])); }
function parseObject(value: string): Record<string, unknown> { try { const parsed = JSON.parse(value); return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {}; } catch { return {}; } }
function parseStringRecord(value: string): Record<string, string> { const parsed = parseObject(value); return Object.fromEntries(Object.entries(parsed).map(([key, item]) => [key, String(item)])); }
function parseStrings(value: string): string[] { try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []; } catch { return []; } }
function compare(left: string, right: string): number { return left.localeCompare(right, 'en'); }
