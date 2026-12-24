import type {
  BridgePortEvidence,
  FdbEvidence,
  IpNeighborEvidence,
  LldpEvidence,
  SwitchMapDiagnostic,
  SwitchMapEndpoint,
  SwitchMapInput,
  SwitchMapNeighbor,
  SwitchMapResult,
  SwitchMapWarning,
  VlanFdbEvidence,
} from './types';
import type { DecodedVarbind } from '../../snmp/types';
import { SWITCH_MAP_ROOTS, type SwitchMapRoot } from './service';

const MAC_OCTETS = 6;
const MULTI_COLUMN_TABLES = new Set([
  'dot1dTpFdbTable',
  'dot1qTpFdbTable',
  'ipNetToPhysicalTable',
  'ipNetToMediaTable',
  'lldpRemTable',
]);

export interface CollectedSwitchMapTable {
  root: string;
  rows: readonly DecodedVarbind[];
}

export function decodeOidIndex(index: string | readonly number[]): number[] {
  const values = typeof index === 'string' ? index.split('.').filter(Boolean).map(Number) : [...index];
  if (
    values.length === 0 ||
    values.some((value) => !Number.isInteger(value) || value < 0 || value > 255)
  ) {
    throw new Error(`Invalid OID octet index: ${String(index)}`);
  }
  return values;
}

export function decodeMacIndex(index: string | readonly number[]): string {
  const octets = decodeOidIndex(index);
  if (octets.length !== MAC_OCTETS) {
    throw new Error(`MAC OID index must contain ${MAC_OCTETS} octets`);
  }
  return octets.map((octet) => octet.toString(16).padStart(2, '0')).join(':');
}

export function normalizeMac(value: string | readonly number[]): string {
  if (typeof value !== 'string') return decodeMacIndex(value);
  const compact = value.trim().replace(/[^0-9a-f]/gi, '').toLowerCase();
  if (!/^[0-9a-f]{12}$/.test(compact)) throw new Error(`Invalid MAC address: ${value}`);
  return compact.match(/../g)!.join(':');
}

export function correlateSwitchEvidence(input: SwitchMapInput): SwitchMapResult {
  const diagnostics: SwitchMapDiagnostic[] = [];
  const warnings: SwitchMapWarning[] = [];
  for (const source of input.missingTables ?? []) {
    warnings.push({ code: 'missing-table', message: `${source} table is unavailable`, source });
  }
  const bridgePorts = indexBridgePorts(input.bridgePorts ?? [], diagnostics);
  const vlanByFdb = indexVlans(input.vlans ?? [], diagnostics);
  const neighbors = normalizeNeighbors(input.neighbors ?? [], diagnostics);
  const lldp = normalizeLldp(input.lldp ?? [], diagnostics);
  const rows: SwitchMapEndpoint[] = [];

  for (const row of input.fdb) {
    const normalized = normalizeFdb(row, diagnostics);
    if (!normalized) continue;
    const vlanResolution = resolveVlanCandidates(normalized, vlanByFdb, warnings);
    const port = normalized.bridgePort === undefined ? undefined : bridgePorts.get(normalized.bridgePort);
    const endpointWarnings: string[] = [];
    if (normalized.stale) {
      endpointWarnings.push('FDB row is stale');
      warnings.push({ code: 'stale-fdb', message: `Stale FDB evidence for ${normalized.mac}`, source: normalized.source });
    }
    if (vlanResolution.ambiguous) endpointWarnings.push('FDB maps to multiple VLAN candidates');
    if (vlanResolution.missing) endpointWarnings.push('FDB VLAN mapping is unavailable');

    const endpoint: SwitchMapEndpoint = {
      ...(vlanResolution.vlanId === undefined ? {} : { vlanId: vlanResolution.vlanId }),
      ...(vlanResolution.candidates.length > 0 ? { vlanCandidates: vlanResolution.candidates } : {}),
      mac: normalized.mac,
      ipAddresses: [],
      ...(normalized.bridgePort === undefined ? {} : { bridgePort: normalized.bridgePort }),
      ...(port?.ifIndex === undefined ? {} : { ifIndex: port.ifIndex }),
      ...(port?.interfaceName ? { interfaceName: port.interfaceName } : {}),
      confidence: port?.ifIndex !== undefined && !normalized.stale ? 'high' : 'low',
      evidence: uniqueEvidence([normalized.source, ...(port ? ['bridge-port' as const] : [])]),
      ...(endpointWarnings.length > 0 ? { warnings: endpointWarnings } : {}),
    };
    rows.push(endpoint);
  }

  for (const endpoint of rows) {
    const matchingNeighbors = neighbors.filter(
      (neighbor) =>
        neighbor.mac === endpoint.mac &&
        (neighbor.vlanId === undefined || endpoint.vlanId === undefined || neighbor.vlanId === endpoint.vlanId),
    );
    const ipAddresses = [...new Set(matchingNeighbors.map((neighbor) => neighbor.ipAddress))].sort(compareText);
    endpoint.ipAddresses = ipAddresses;
    for (const neighbor of matchingNeighbors) {
      addEvidence(endpoint, neighbor.source);
    }
    if (
      matchingNeighbors.some((neighbor) => neighbor.vlanId === undefined) &&
      rows.some((other) => other !== endpoint && other.mac === endpoint.mac && other.vlanId !== endpoint.vlanId)
    ) {
      const warning = 'Neighbor VLAN is unknown; IP may match multiple VLAN candidates';
      endpoint.warnings = [...new Set([...(endpoint.warnings ?? []), warning])];
      warnings.push({ code: 'ambiguous-neighbor', message: `${warning}: ${endpoint.mac}`, source: 'legacy-arp' });
    }
    const matchingLldp = lldp.filter(
      (entry) =>
        (entry.localIfIndex !== undefined && entry.localIfIndex === endpoint.ifIndex) ||
        (entry.localBridgePort !== undefined && entry.localBridgePort === endpoint.bridgePort),
    );
    if (matchingLldp.length > 0) {
      endpoint.neighbor = mergeNeighbors(matchingLldp);
      addEvidence(endpoint, 'lldp');
    }
    endpoint.confidence = calculateConfidence(endpoint);
  }

  return {
    endpoints: rows.sort(compareEndpoints),
    warnings: uniqueWarnings(warnings),
    diagnostics: diagnostics.sort(compareDiagnostics),
  };
}

/** Alias kept explicit for callers that describe this operation as a join. */
export const normalizeAndCorrelate = correlateSwitchEvidence;

/** Convert numeric SNMP table columns collected by the runtime into evidence rows. */
export function normalizeCollectedSwitchMapTables(
  tables: readonly CollectedSwitchMapTable[],
  missingTables: readonly SwitchMapDiagnostic['source'][] = [],
): SwitchMapResult {
  const fdb: FdbEvidence[] = [];
  const vlans: VlanFdbEvidence[] = [];
  const bridgePorts: BridgePortEvidence[] = [];
  const neighbors: IpNeighborEvidence[] = [];
  const lldp: LldpEvidence[] = [];
  const interfaceNames = new Map<number, string>();
  const diagnostics: SwitchMapDiagnostic[] = [];
  for (const table of tables) {
    for (const row of table.rows) {
      if (row.isError) continue;
      const numericRoot = table.root in SWITCH_MAP_ROOTS
        ? SWITCH_MAP_ROOTS[table.root as SwitchMapRoot]
        : table.root;
      const suffix = relativeOid(row.oid, numericRoot);
      if (!suffix) {
        diagnostics.push({ source: sourceForRoot(table.root), message: `Row OID ${row.oid} is outside ${table.root}` });
        continue;
      }
      const parts = suffix.split('.').map(Number);
      if (parts.some((part) => !Number.isInteger(part) || part < 0)) {
        diagnostics.push({ source: sourceForRoot(table.root), message: `Malformed table index in ${row.oid}` });
        continue;
      }
      // Tables with several columns are assembled once all their rows are known.
      if (MULTI_COLUMN_TABLES.has(table.root)) continue;
      if (table.root === 'dot1dBasePortIfIndex') {
        if (parts.length !== 1 || numberValue(row.value) === undefined) {
          diagnostics.push({ source: 'bridge-port', message: `Malformed bridge-port row ${row.oid}` });
        } else {
          bridgePorts.push({ bridgePort: parts[0]!, ifIndex: numberValue(row.value)! });
        }
      } else if (table.root === 'ifNameTable' || table.root === 'ifDescrTable') {
        const ifIndex = parts.length === 1 ? numberValue(parts[0]!) : undefined;
        const name = String(row.value).trim();
        if (ifIndex === undefined || !name) {
          diagnostics.push({ source: 'bridge-port', message: `Malformed interface-name row ${row.oid}` });
        } else if (table.root === 'ifNameTable' || !interfaceNames.has(ifIndex)) {
          interfaceNames.set(ifIndex, name);
        }
      } else if (table.root === 'dot1qVlanFdbId') {
        // INDEX { dot1qVlanTimeMark, dot1qVlanIndex }
        const fdbId = numberValue(row.value);
        if (parts.length !== 2 || fdbId === undefined) {
          diagnostics.push({ source: 'vlan', message: `Malformed VLAN/FDB row ${row.oid}` });
        } else {
          vlans.push({ vlanId: parts[1]!, fdbId });
        }
      }
    }
    if (table.root === 'dot1dTpFdbTable' || table.root === 'dot1qTpFdbTable') {
      fdb.push(...parseFdbTable(table, diagnostics));
    } else if (table.root === 'ipNetToPhysicalTable') {
      neighbors.push(...parsePhysicalNeighbors(table, diagnostics));
    } else if (table.root === 'ipNetToMediaTable') {
      neighbors.push(...parseLegacyNeighbors(table, diagnostics));
    } else if (table.root === 'lldpRemTable') {
      lldp.push(...parseLldpTable(table, diagnostics));
    }
  }
  // Q-BRIDGE agents usually mirror some entries in BRIDGE-MIB: keep the VLAN-aware one.
  const vlanAware = new Set(
    fdb.filter((row) => row.source === 'dot1q-fdb').map((row) => `${String(row.mac)}|${row.bridgePort}`),
  );
  const uniqueFdb = fdb.filter(
    (row) => row.source === 'dot1q-fdb' || !vlanAware.has(`${String(row.mac)}|${row.bridgePort}`),
  );
  const localPorts = lldpLocalInterfaces(tables, interfaceNames);
  const resolvedLldp = lldp.map(({ localBridgePort, ...entry }) => {
    const localIfIndex = localPorts.get(localBridgePort!);
    return localIfIndex === undefined ? { ...entry, localBridgePort } : { ...entry, localIfIndex };
  });
  const namedBridgePorts = bridgePorts.map((port) => {
    const interfaceName = interfaceNames.get(port.ifIndex);
    return interfaceName ? { ...port, interfaceName } : port;
  });
  const result = correlateSwitchEvidence({ fdb: uniqueFdb, vlans, bridgePorts: namedBridgePorts, neighbors, lldp: resolvedLldp, missingTables });
  return {
    ...result,
    diagnostics: [...result.diagnostics, ...diagnostics].sort(compareDiagnostics),
  };
}

interface NormalizedFdb {
  mac: string;
  source: FdbEvidence['source'];
  bridgePort?: number;
  fdbId?: number;
  vlanCandidates?: number[];
  stale?: boolean;
  oid?: string;
}

interface NormalizedNeighbor {
  ipAddress: string;
  mac: string;
  vlanId?: number;
  source: IpNeighborEvidence['source'];
}

interface NormalizedLldp {
  localBridgePort?: number;
  localIfIndex?: number;
  neighbor: SwitchMapNeighbor;
}

function normalizeFdb(row: FdbEvidence, diagnostics: SwitchMapDiagnostic[]): NormalizedFdb | null {
  try {
    const mac = normalizeMac(row.mac);
    if (row.bridgePort !== undefined && (!Number.isInteger(row.bridgePort) || row.bridgePort < 0)) {
      throw new Error(`Invalid bridge port: ${row.bridgePort}`);
    }
    if (row.fdbId !== undefined && (!Number.isInteger(row.fdbId) || row.fdbId < 0)) {
      throw new Error(`Invalid FDB ID: ${row.fdbId}`);
    }
    const candidates = normalizeCandidates(row.vlanCandidates);
    return { ...row, mac, ...(candidates.length > 0 ? { vlanCandidates: candidates } : {}) };
  } catch (error) {
    diagnostics.push({ source: row.source, message: errorMessage(error), oid: row.oid });
    return null;
  }
}

function indexBridgePorts(rows: readonly BridgePortEvidence[], diagnostics: SwitchMapDiagnostic[]): Map<number, BridgePortEvidence> {
  const result = new Map<number, BridgePortEvidence>();
  for (const row of rows) {
    if (!Number.isInteger(row.bridgePort) || row.bridgePort < 0 || !Number.isInteger(row.ifIndex) || row.ifIndex < 0) {
      diagnostics.push({ source: 'bridge-port', message: 'Invalid bridge-port to ifIndex mapping' });
      continue;
    }
    result.set(row.bridgePort, row);
  }
  return result;
}

function indexVlans(rows: readonly VlanFdbEvidence[], diagnostics: SwitchMapDiagnostic[]): Map<number, number[]> {
  const result = new Map<number, number[]>();
  for (const row of rows) {
    if (!Number.isInteger(row.vlanId) || row.vlanId < 1 || row.vlanId > 4094 || !Number.isInteger(row.fdbId) || row.fdbId < 0) {
      diagnostics.push({ source: 'vlan', message: 'Invalid VLAN/FDB mapping' });
      continue;
    }
    result.set(row.fdbId, [...new Set([...(result.get(row.fdbId) ?? []), row.vlanId])].sort((a, b) => a - b));
  }
  return result;
}

function normalizeNeighbors(rows: readonly IpNeighborEvidence[], diagnostics: SwitchMapDiagnostic[]): NormalizedNeighbor[] {
  const result: NormalizedNeighbor[] = [];
  for (const row of rows) {
    try {
      const mac = normalizeMac(row.mac);
      if (!row.ipAddress.trim()) throw new Error('IP neighbor address is empty');
      if (row.vlanId !== undefined && (!Number.isInteger(row.vlanId) || row.vlanId < 1 || row.vlanId > 4094)) {
        throw new Error(`Invalid neighbor VLAN: ${row.vlanId}`);
      }
      result.push({ ...row, ipAddress: row.ipAddress.trim(), mac });
    } catch (error) {
      diagnostics.push({ source: row.source, message: errorMessage(error), oid: row.oid });
    }
  }
  return result;
}

function normalizeLldp(rows: readonly LldpEvidence[], diagnostics: SwitchMapDiagnostic[]): NormalizedLldp[] {
  const result: NormalizedLldp[] = [];
  for (const row of rows) {
    if (row.localBridgePort === undefined && row.localIfIndex === undefined) {
      diagnostics.push({ source: 'lldp', message: 'LLDP row has no local bridge port or ifIndex', oid: row.oid });
      continue;
    }
    result.push({
      localBridgePort: row.localBridgePort,
      localIfIndex: row.localIfIndex,
      neighbor: {
        ...(row.chassisId ? { chassisId: row.chassisId } : {}),
        ...(row.portId ? { portId: row.portId } : {}),
        ...(row.systemName ? { systemName: row.systemName } : {}),
      },
    });
  }
  return result;
}

function resolveVlanCandidates(
  row: NormalizedFdb,
  vlanByFdb: Map<number, number[]>,
  warnings: SwitchMapWarning[],
): { vlanId?: number; candidates: number[]; ambiguous: boolean; missing: boolean } {
  const candidates = row.source === 'dot1q-fdb' && row.fdbId !== undefined
    ? vlanByFdb.get(row.fdbId) ?? row.vlanCandidates ?? []
    : row.vlanCandidates ?? [];
  const sorted = [...new Set(candidates)].sort((a, b) => a - b);
  if (row.source === 'dot1q-fdb' && sorted.length === 0) {
    warnings.push({ code: 'missing-fdb-mapping', message: `No VLAN maps to FDB ID ${row.fdbId ?? 'unknown'}`, source: row.source });
  }
  if (sorted.length > 1) {
    warnings.push({ code: 'ambiguous-fdb', message: `FDB ID ${row.fdbId ?? 'unknown'} maps to VLANs ${sorted.join(', ')}`, source: row.source });
  }
  return {
    ...(sorted.length === 1 ? { vlanId: sorted[0] } : {}),
    candidates: sorted,
    ambiguous: sorted.length > 1,
    missing: sorted.length === 0,
  };
}

function calculateConfidence(endpoint: SwitchMapEndpoint): SwitchMapEndpoint['confidence'] {
  if (endpoint.warnings?.some((warning) => warning.toLowerCase().includes('stale'))) return 'low';
  if (endpoint.ifIndex !== undefined && endpoint.evidence.includes('bridge-port')) return 'high';
  if (endpoint.evidence.includes('ip-net-to-physical') || endpoint.evidence.includes('legacy-arp')) return 'medium';
  return 'low';
}

function addEvidence(endpoint: SwitchMapEndpoint, evidence: SwitchMapEndpoint['evidence'][number]): void {
  endpoint.evidence = uniqueEvidence([...endpoint.evidence, evidence]);
}

function mergeNeighbors(rows: readonly NormalizedLldp[]): SwitchMapNeighbor {
  const merged: SwitchMapNeighbor = {};
  for (const row of rows) {
    if (!merged.chassisId && row.neighbor.chassisId) merged.chassisId = row.neighbor.chassisId;
    if (!merged.portId && row.neighbor.portId) merged.portId = row.neighbor.portId;
    if (!merged.systemName && row.neighbor.systemName) merged.systemName = row.neighbor.systemName;
  }
  return merged;
}

function normalizeCandidates(values: readonly number[] | undefined): number[] {
  return [...new Set((values ?? []).filter((value) => Number.isInteger(value) && value >= 1 && value <= 4094))].sort(
    (a, b) => a - b,
  );
}

function uniqueEvidence(values: readonly SwitchMapEndpoint['evidence'][number][]): SwitchMapEndpoint['evidence'] {
  return [...new Set(values)].sort(compareText) as SwitchMapEndpoint['evidence'];
}

function uniqueWarnings(values: readonly SwitchMapWarning[]): SwitchMapWarning[] {
  const seen = new Set<string>();
  return values.filter((warning) => {
    const key = `${warning.code}:${warning.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function compareEndpoints(left: SwitchMapEndpoint, right: SwitchMapEndpoint): number {
  return (
    (left.vlanId ?? Number.MAX_SAFE_INTEGER) - (right.vlanId ?? Number.MAX_SAFE_INTEGER) ||
    compareText(left.mac, right.mac) ||
    (left.ifIndex ?? Number.MAX_SAFE_INTEGER) - (right.ifIndex ?? Number.MAX_SAFE_INTEGER)
  );
}

function compareDiagnostics(left: SwitchMapDiagnostic, right: SwitchMapDiagnostic): number {
  return compareText(left.source, right.source) || compareText(left.message, right.message) || compareText(left.oid ?? '', right.oid ?? '');
}

function compareText(left: string, right: string): number {
  return left.localeCompare(right, 'en');
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function relativeOid(oid: string, root: string): string | null {
  const normalizedOid = oid.replace(/^\./, '');
  const normalizedRoot = root.replace(/^\./, '');
  if (normalizedOid === normalizedRoot) return null;
  const prefix = `${normalizedRoot}.`;
  return normalizedOid.startsWith(prefix) ? normalizedOid.slice(prefix.length) : null;
}

function sourceForRoot(root: string): SwitchMapDiagnostic['source'] {
  if (root === 'dot1dBasePortIfIndex' || root === 'ifNameTable' || root === 'ifDescrTable') return 'bridge-port';
  if (root === 'dot1dTpFdbTable') return 'dot1d-fdb';
  if (root === 'dot1qVlanFdbId') return 'vlan';
  if (root === 'dot1qTpFdbTable') return 'dot1q-fdb';
  if (root === 'ipNetToPhysicalTable') return 'ip-net-to-physical';
  if (root === 'ipNetToMediaTable') return 'legacy-arp';
  return 'lldp';
}

function numberValue(value: string | number): number | undefined {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : undefined;
}

interface TableEntry {
  index: number[];
  columns: Map<number, DecodedVarbind>;
  oid: string;
}

/** Group a walked table by row index. `columnAt` is the column position in the suffix. */
function tableEntries(table: CollectedSwitchMapTable, columnAt = 0): TableEntry[] {
  const root =
    table.root in SWITCH_MAP_ROOTS ? SWITCH_MAP_ROOTS[table.root as SwitchMapRoot] : table.root;
  const entries = new Map<string, TableEntry>();
  for (const row of table.rows) {
    if (row.isError) continue;
    const parts = (relativeOid(row.oid, root)?.split('.') ?? []).map(Number);
    const column = parts[columnAt];
    if (column === undefined || parts.some((part) => !Number.isInteger(part) || part < 0)) continue;
    const index = parts.slice(columnAt + 1);
    const key = index.join('.');
    const entry = entries.get(key) ?? { index, columns: new Map(), oid: row.oid };
    entry.columns.set(column, row);
    entries.set(key, entry);
  }
  return [...entries.values()];
}

/** Exact octets of an OCTET STRING: printable bytes are otherwise decoded as text. */
function octets(varbind: DecodedVarbind): string {
  return varbind.rawHex ?? String(varbind.value);
}

function macOf(varbind: DecodedVarbind): string | null {
  try {
    return normalizeMac(octets(varbind));
  } catch {
    return null;
  }
}

function parseFdbTable(
  table: CollectedSwitchMapTable,
  diagnostics: SwitchMapDiagnostic[],
): FdbEvidence[] {
  const dot1q = table.root === 'dot1qTpFdbTable';
  const source = dot1q ? 'dot1q-fdb' : 'dot1d-fdb';
  const result: FdbEvidence[] = [];
  for (const entry of tableEntries(table)) {
    // dot1d index: MAC. dot1q index: FDB ID, MAC.
    const macIndex = dot1q ? entry.index.slice(1) : entry.index;
    if (macIndex.length !== MAC_OCTETS || macIndex.some((octet) => octet > 255)) {
      diagnostics.push({ source, message: `Malformed FDB row ${entry.oid}` });
      continue;
    }
    // Columns: port(2), status(3). Status invalid(2) marks an entry being aged out.
    const portRow = entry.columns.get(2);
    const status = entry.columns.get(3);
    if (!portRow && !status) continue;
    const bridgePort = portRow ? numberValue(portRow.value) : undefined;
    result.push({
      source,
      mac: decodeMacIndex(macIndex),
      ...(dot1q ? { fdbId: entry.index[0] } : {}),
      ...(bridgePort ? { bridgePort } : {}),
      ...(status && numberValue(status.value) === 2 ? { stale: true } : {}),
    });
  }
  return result;
}

const INET_ADDRESS_LENGTHS: Record<number, number> = { 1: 4, 2: 16, 3: 8, 4: 20 };

function formatInetAddress(type: number, bytes: number[]): string {
  const ipv4 = type === 1 || type === 3;
  const size = ipv4 ? 4 : 16;
  let address: string;
  if (ipv4) address = bytes.slice(0, 4).join('.');
  else {
    const groups = Array.from({ length: 8 }, (_, i) =>
      ((bytes[i * 2]! << 8) | bytes[i * 2 + 1]!).toString(16),
    );
    // RFC 5952: collapse the longest run of at least two zero groups.
    let best = { start: -1, length: 1 };
    for (let start = 0; start < 8; start += 1) {
      let end = start;
      while (end < 8 && groups[end] === '0') end += 1;
      if (end - start > best.length) best = { start, length: end - start };
    }
    address =
      best.start < 0
        ? groups.join(':')
        : `${groups.slice(0, best.start).join(':')}::${groups.slice(best.start + best.length).join(':')}`;
  }
  // The zoned variants append a four-octet zone index.
  if (bytes.length === size) return address;
  const zone = bytes.slice(size).reduce((total, byte) => total * 256 + byte, 0);
  return `${address}%${zone}`;
}

function parsePhysicalNeighbors(
  table: CollectedSwitchMapTable,
  diagnostics: SwitchMapDiagnostic[],
): IpNeighborEvidence[] {
  const source = 'ip-net-to-physical';
  const result: IpNeighborEvidence[] = [];
  for (const entry of tableEntries(table)) {
    // INDEX { ifIndex, InetAddressType, InetAddress (length-prefixed) }
    const [, type = 0, length = 0, ...bytes] = entry.index;
    const expected = INET_ADDRESS_LENGTHS[type];
    if (expected !== length || bytes.length !== length || bytes.some((byte) => byte > 255)) {
      diagnostics.push({ source, message: `Malformed IP-MIB neighbor row ${entry.oid}` });
      continue;
    }
    // Columns: physAddress(4), type(6) where invalid(2) is a removed entry.
    const phys = entry.columns.get(4);
    if (!phys || numberValue(entry.columns.get(6)?.value ?? 0) === 2) continue;
    const mac = macOf(phys);
    if (mac) result.push({ source, ipAddress: formatInetAddress(type, bytes), mac });
  }
  return result;
}

function parseLegacyNeighbors(
  table: CollectedSwitchMapTable,
  diagnostics: SwitchMapDiagnostic[],
): IpNeighborEvidence[] {
  const source = 'legacy-arp';
  const result: IpNeighborEvidence[] = [];
  for (const entry of tableEntries(table)) {
    // INDEX { ifIndex, IpAddress }. Columns: physAddress(2), type(4).
    if (entry.index.length !== 5 || entry.index.some((part, i) => i > 0 && part > 255)) {
      diagnostics.push({ source, message: `Malformed legacy ARP row ${entry.oid}` });
      continue;
    }
    const phys = entry.columns.get(2);
    if (!phys || numberValue(entry.columns.get(4)?.value ?? 0) === 2) continue;
    const mac = macOf(phys);
    if (mac) result.push({ source, ipAddress: entry.index.slice(1).join('.'), mac });
  }
  return result;
}

/** lldpChassisIdSubtype macAddress(4) and lldpPortIdSubtype macAddress(3). */
function lldpId(id: DecodedVarbind | undefined, subtype: DecodedVarbind | undefined, mac: number) {
  if (!id) return undefined;
  if (subtype && numberValue(subtype.value) === mac) return macOf(id) ?? String(id.value);
  return String(id.value) || undefined;
}

function parseLldpTable(
  table: CollectedSwitchMapTable,
  diagnostics: SwitchMapDiagnostic[],
): LldpEvidence[] {
  const result: LldpEvidence[] = [];
  // The root is lldpRemTable, so the suffix is lldpRemEntry(1).column.index.
  for (const entry of tableEntries(table, 1)) {
    // INDEX { lldpRemTimeMark, lldpRemLocalPortNum, lldpRemIndex }
    if (entry.index.length !== 3) {
      diagnostics.push({ source: 'lldp', message: `Malformed LLDP row ${entry.oid}` });
      continue;
    }
    const chassisId = lldpId(entry.columns.get(5), entry.columns.get(4), 4);
    const portId = lldpId(entry.columns.get(7), entry.columns.get(6), 3);
    const systemName = String(entry.columns.get(9)?.value ?? '') || undefined;
    if (!chassisId && !portId && !systemName) continue;
    result.push({
      localBridgePort: entry.index[1],
      ...(chassisId ? { chassisId } : {}),
      ...(portId ? { portId } : {}),
      ...(systemName ? { systemName } : {}),
    });
  }
  return result;
}

/**
 * lldpRemLocalPortNum is implementation-defined (bridge port, ifIndex or private).
 * lldpLocPortTable names that port, which ties it to an interface.
 */
function lldpLocalInterfaces(
  tables: readonly CollectedSwitchMapTable[],
  interfaceNames: ReadonlyMap<number, string>,
): Map<number, number> {
  const byName = new Map([...interfaceNames].map(([ifIndex, name]) => [name, ifIndex]));
  const result = new Map<number, number>();
  for (const table of tables) {
    if (table.root !== 'lldpLocPortTable') continue;
    // INDEX { lldpLocPortNum }. Columns: portId(3), portDesc(4).
    for (const entry of tableEntries(table, 1)) {
      const ifIndex = [3, 4]
        .map((column) => byName.get(String(entry.columns.get(column)?.value ?? '')))
        .find((found) => found !== undefined);
      if (ifIndex !== undefined) result.set(entry.index[0]!, ifIndex);
    }
  }
  return result;
}
