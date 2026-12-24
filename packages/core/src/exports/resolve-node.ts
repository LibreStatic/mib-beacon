import type { MibNodeDetail, MibNodeSummary } from '@mibbeacon/smi';

export interface MonitoringMibLookup {
  node(oidOrName: string): Promise<MibNodeDetail | null>;
  tree(oid?: string): Promise<MibNodeSummary[]>;
}

const parent = (oid: string) => oid.slice(0, oid.lastIndexOf('.'));

/**
 * Loads an object for export. Accepts a scalar instance ("...3.0") and gives
 * columns the INDEX of their row, which only the entry object declares.
 */
export async function resolveMonitoringNode(
  mibs: MonitoringMibLookup,
  reference: string,
): Promise<MibNodeDetail | null> {
  const wanted = reference.trim();
  let node = await mibs.node(wanted);
  if (!node && wanted.endsWith('.0')) {
    const object = await mibs.node(wanted.slice(0, -2));
    if (object?.kind === 'scalar') node = object;
  }
  if (!node || node.kind !== 'column' || node.indexes?.length) return node;
  let entry = await mibs.node(parent(node.oid));
  if (entry && !entry.indexes?.length && entry.augments?.[0])
    entry = await mibs.node(entry.augments[0]);
  if (!entry?.indexes?.length) return node;
  return {
    ...node,
    indexes: entry.indexes,
    ...(entry.impliedIndexes ? { impliedIndexes: entry.impliedIndexes } : {}),
  };
}

/** A table or row selects all of its readable columns; anything else selects itself. */
export async function expandMonitoringNode(
  mibs: MonitoringMibLookup,
  node: MibNodeDetail,
): Promise<MibNodeDetail[]> {
  if (node.kind !== 'table' && node.kind !== 'entry') return [node];
  const rows =
    node.kind === 'entry' ? [node] : (await mibs.tree(node.oid)).filter((child) => child.kind === 'entry');
  const columns: MibNodeDetail[] = [];
  for (const row of rows) {
    for (const child of await mibs.tree(row.oid)) {
      const column = await resolveMonitoringNode(mibs, child.oid);
      if (column?.kind === 'column' && !column.access?.includes('not-accessible'))
        columns.push(column);
    }
  }
  return [node, ...columns];
}
