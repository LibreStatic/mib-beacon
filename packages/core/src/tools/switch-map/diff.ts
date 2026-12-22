import type { SwitchMapEndpoint, SwitchMapNeighbor, SwitchMapResult } from './types';

export type SwitchMapDiffKind =
  | 'appeared'
  | 'disappeared'
  | 'moved-port'
  | 'ip-changed'
  | 'neighbor-changed'
  | 'confidence-changed'
  | 'evidence-changed';

export interface SwitchMapDiffRow {
  key: string;
  kind: SwitchMapDiffKind;
  before?: SwitchMapEndpoint;
  after?: SwitchMapEndpoint;
}

export function switchMapEndpointKey(endpoint: Pick<SwitchMapEndpoint, 'vlanId' | 'vlanCandidates' | 'mac'>): string {
  const vlan = endpoint.vlanId === undefined
    ? endpoint.vlanCandidates?.length
      ? `?(${endpoint.vlanCandidates.join(',')})`
      : '?'
    : String(endpoint.vlanId);
  return `${vlan}:${endpoint.mac}`;
}

export function diffSwitchMaps(before: SwitchMapResult, after: SwitchMapResult): SwitchMapDiffRow[] {
  const left = new Map(before.endpoints.map((endpoint) => [switchMapEndpointKey(endpoint), endpoint]));
  const right = new Map(after.endpoints.map((endpoint) => [switchMapEndpointKey(endpoint), endpoint]));
  const keys = [...new Set([...left.keys(), ...right.keys()])].sort(compareText);
  const changes: SwitchMapDiffRow[] = [];
  for (const key of keys) {
    const previous = left.get(key);
    const current = right.get(key);
    if (!previous && current) {
      changes.push({ key, kind: 'appeared', after: current });
      continue;
    }
    if (previous && !current) {
      changes.push({ key, kind: 'disappeared', before: previous });
      continue;
    }
    if (!previous || !current) continue;
    const shared = { key, before: previous, after: current };
    if (previous.bridgePort !== current.bridgePort || previous.ifIndex !== current.ifIndex || previous.interfaceName !== current.interfaceName) {
      changes.push({ ...shared, kind: 'moved-port' });
    }
    if (!sameJson(previous.ipAddresses, current.ipAddresses)) changes.push({ ...shared, kind: 'ip-changed' });
    if (!sameJson(previous.neighbor, current.neighbor)) changes.push({ ...shared, kind: 'neighbor-changed' });
    if (previous.confidence !== current.confidence) changes.push({ ...shared, kind: 'confidence-changed' });
    if (!sameJson(previous.evidence, current.evidence)) changes.push({ ...shared, kind: 'evidence-changed' });
  }
  return changes;
}

export const diffSwitchMapSnapshots = diffSwitchMaps;

export function exportSwitchMapJson(result: SwitchMapResult): string {
  return canonicalJson(result);
}

export function exportSwitchMapCsv(result: SwitchMapResult): string {
  const header = ['vlanId', 'vlanCandidates', 'mac', 'ipAddress', 'bridgePort', 'ifIndex', 'interfaceName', 'neighbor', 'confidence', 'evidence', 'warnings'];
  const rows = [...result.endpoints].sort(compareEndpoints).flatMap((endpoint) => {
    const ips = endpoint.ipAddresses.length > 0 ? endpoint.ipAddresses : [''];
    return ips.map((ipAddress) => [
      endpoint.vlanId === undefined ? '' : String(endpoint.vlanId),
      endpoint.vlanCandidates?.join('|') ?? '',
      endpoint.mac,
      ipAddress,
      endpoint.bridgePort === undefined ? '' : String(endpoint.bridgePort),
      endpoint.ifIndex === undefined ? '' : String(endpoint.ifIndex),
      endpoint.interfaceName ?? '',
      endpoint.neighbor ? canonicalJson(endpoint.neighbor) : '',
      endpoint.confidence,
      endpoint.evidence.join('|'),
      endpoint.warnings?.join('|') ?? '',
    ]);
  });
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n') + '\n';
}

function sameJson(left: unknown, right: unknown): boolean {
  return canonicalJson(left) === canonicalJson(right);
}

function canonicalJson(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Switch map export cannot contain a non-finite number');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(([left], [right]) => compareText(left, right));
    return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${canonicalJson(entry)}`).join(',')}}`;
  }
  return 'null';
}

function csvCell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function compareEndpoints(left: SwitchMapEndpoint, right: SwitchMapEndpoint): number {
  return (left.vlanId ?? Number.MAX_SAFE_INTEGER) - (right.vlanId ?? Number.MAX_SAFE_INTEGER) ||
    compareText(left.mac, right.mac) ||
    (left.ifIndex ?? Number.MAX_SAFE_INTEGER) - (right.ifIndex ?? Number.MAX_SAFE_INTEGER);
}

function compareText(left: string, right: string): number {
  return left.localeCompare(right, 'en');
}

export type { SwitchMapNeighbor };
