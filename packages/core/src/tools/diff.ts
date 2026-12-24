export interface WalkValue {
  oid: string;
  value: string;
  type?: string;
  name?: string;
}

export interface WalkDiffRow {
  oid: string;
  name?: string;
  valueA?: string;
  valueB?: string;
  status: 'equal' | 'different' | 'only-a' | 'only-b';
}

const OID_LINE = /^\s*\.?([0-9]+(?:\.[0-9]+)+)\s*=(?:\s(.*))?$/;
const TYPED_VALUE =
  /^((?:Wrong Type \([^)]*\): )?(?:INTEGER|Integer32|STRING|Hex-STRING|OID|Timeticks|Gauge32|Counter32|Counter64|Unsigned32|IpAddress|Network Address|BITS|Opaque|NULL)):(?:\s(.*))?$/;
const HEX_LINE = /^\s*(?:[0-9A-Fa-f]{2}(?:\s+|$))+$/;

export interface ParsedSnmpwalk {
  rows: WalkValue[];
  /** Non-blank lines that belong to no OID and were left out of the comparison. */
  unrecognized: number;
}

export function parseNumericSnmpwalkDetailed(text: string): ParsedSnmpwalk {
  const entries: { oid: string; type?: string; lines: string[] }[] = [];
  let current: (typeof entries)[number] | undefined;
  let unrecognized = 0;
  for (const line of text.split(/\r?\n/)) {
    const match = OID_LINE.exec(line);
    if (match?.[1]) {
      const rest = (match[2] ?? '').trimEnd();
      const typed = TYPED_VALUE.exec(rest);
      current = {
        oid: match[1],
        ...(typed?.[1] ? { type: typed[1] } : {}),
        lines: [typed ? (typed[2] ?? '') : rest],
      };
      entries.push(current);
      continue;
    }
    if (current?.type === 'STRING') current.lines.push(line);
    else if (current && /^(Hex-STRING|BITS|Opaque)$/.test(current.type ?? '') && HEX_LINE.test(line))
      current.lines.push(line);
    else if (line.trim()) unrecognized += 1;
  }
  const rows = entries.map(({ oid, type, lines }) => {
    const joined =
      type === 'Hex-STRING'
        ? lines.join(' ').trim().replace(/\s+/g, ' ')
        : lines.join('\n').trim();
    return {
      oid,
      ...(type ? { type } : {}),
      value: joined.replace(/^"([\s\S]*)"$/, '$1'),
    };
  });
  return { rows, unrecognized };
}

export function parseNumericSnmpwalk(text: string): WalkValue[] {
  return parseNumericSnmpwalkDetailed(text).rows;
}

/** ifTable and ifXTable share the ifIndex tuple, so a remap applies to both. */
const AUGMENTING_TABLES = [['1.3.6.1.2.1.2.2.1', '1.3.6.1.2.1.31.1.1.1']];

/**
 * Index-tuple alignment: rows of `b` are moved onto the index that `a` uses for
 * the same value of `keyColumnOid` (for example ifDescr), so that reassigned
 * table indexes compare row by row. Ambiguous (repeated) key values stay put.
 */
export function alignTableIndexes(
  a: readonly WalkValue[],
  b: readonly WalkValue[],
  keyColumnOid: string,
): WalkValue[] {
  const column = keyColumnOid.replace(/^\./, '');
  const entry = column.slice(0, column.lastIndexOf('.'));
  const tables = AUGMENTING_TABLES.find((group) => group.includes(entry)) ?? [entry];
  const indexByKey = (rows: readonly WalkValue[]) => {
    const found = new Map<string, string | null>();
    for (const row of rows) {
      if (!row.oid.startsWith(`${column}.`)) continue;
      found.set(row.value, found.has(row.value) ? null : row.oid.slice(column.length + 1));
    }
    return found;
  };
  const left = indexByKey(a);
  const moves = new Map<string, string>();
  for (const [key, index] of indexByKey(b)) {
    const target = left.get(key);
    if (index !== null && target) moves.set(index, target);
  }
  const targets = new Set(moves.values());
  return b.map((row) => {
    const table = tables.find((candidate) => row.oid.startsWith(`${candidate}.`));
    if (!table) return row;
    const [columnArc, ...rest] = row.oid.slice(table.length + 1).split('.');
    const index = rest.join('.');
    const target = moves.get(index);
    if (target !== undefined) return { ...row, oid: `${table}.${columnArc}.${target}` };
    // Unmatched rows must not collide with an index another row was moved to.
    return targets.has(index) ? { ...row, oid: `${row.oid}.0` } : row;
  });
}

export function diffWalks(a: readonly WalkValue[], b: readonly WalkValue[]): WalkDiffRow[] {
  const left = new Map(a.map((row) => [row.oid, row]));
  const right = new Map(b.map((row) => [row.oid, row]));
  const oids = [...new Set([...left.keys(), ...right.keys()])].sort(compareOid);
  return oids.map((oid) => {
    const valueA = left.get(oid);
    const valueB = right.get(oid);
    const status = !valueA
      ? 'only-b'
      : !valueB
        ? 'only-a'
        : valueA.value === valueB.value
          ? 'equal'
          : 'different';
    return {
      oid,
      ...(valueA?.name || valueB?.name ? { name: valueA?.name ?? valueB?.name } : {}),
      ...(valueA ? { valueA: valueA.value } : {}),
      ...(valueB ? { valueB: valueB.value } : {}),
      status,
    };
  });
}

function compareOid(a: string, b: string): number {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const difference = (left[index] ?? -1) - (right[index] ?? -1);
    if (difference !== 0) return difference;
  }
  return 0;
}
