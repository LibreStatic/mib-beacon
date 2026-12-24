import type { DecodedVarbind, SnmpWireType } from '@mibbeacon/core/client';

/** Pure presentation rules for the Query result table. */
export function resultRowKey(row: DecodedVarbind, index: number): string {
  return `${row.agentId ?? ''}/${row.oid}#${index}`;
}

export function resultValueText(row: DecodedVarbind): string {
  return row.isError ? (row.errorText ?? '') : String(row.formattedValue ?? row.value);
}

export function resultsLayout(width: number): { columns: boolean; sideDetail: boolean } {
  return { columns: width >= 560, sideDetail: width >= 900 };
}

export function filterResults(
  rows: readonly DecodedVarbind[],
  search: string,
): readonly DecodedVarbind[] {
  const needle = search.trim().toLowerCase();
  if (!needle) return rows;
  return rows.filter((row) =>
    [row.name, row.oid, row.typeName, resultValueText(row)].some((field) =>
      field?.toLowerCase().includes(needle),
    ),
  );
}

const WIRE_TYPES: Record<string, SnmpWireType> = {
  Integer: 'Integer',
  Integer32: 'Integer',
  OctetString: 'OctetString',
  OID: 'ObjectIdentifier',
  IpAddress: 'IpAddress',
  Counter: 'Counter',
  Counter32: 'Counter',
  Gauge: 'Gauge',
  Gauge32: 'Gauge',
  Unsigned32: 'Gauge',
  TimeTicks: 'TimeTicks',
  Opaque: 'Opaque',
  Counter64: 'Counter64',
};

/** The type the device itself used, which beats any inference from the MIB. */
export function wireTypeOfVarbind(row: DecodedVarbind): SnmpWireType | null {
  return row.isError ? null : (WIRE_TYPES[row.typeName] ?? null);
}
