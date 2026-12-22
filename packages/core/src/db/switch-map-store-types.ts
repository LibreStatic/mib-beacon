import type { SwitchMapResult } from '../tools/switch-map/types';

export interface SwitchMapSnapshotInput {
  agentId: string;
  result: SwitchMapResult;
  capturedAt?: number;
  truncated?: boolean;
  retention?: number;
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

export interface SwitchMapSnapshot extends SwitchMapSnapshotSummary {
  result: SwitchMapResult;
}

export function canonicalJson(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Switch map snapshot cannot contain a non-finite number');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(([left], [right]) => left.localeCompare(right, 'en'));
    return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${canonicalJson(entry)}`).join(',')}}`;
  }
  return 'null';
}
