import type { BrowseTreeNode } from '../store';

export interface FlatBrowseTreeRow {
  node: BrowseTreeNode;
  depth: number;
  rootIndex: number;
}

export function flattenVisibleTree(
  cache: Record<string, BrowseTreeNode[]>,
  expanded: Record<string, boolean>,
): FlatBrowseTreeRow[] {
  const rows: FlatBrowseTreeRow[] = [];

  const walk = (oid: string, depth: number, rootIndex: number) => {
    const children = cache[oid];
    if (!children) return;

    for (const child of children) {
      rows.push({ node: child, depth, rootIndex });
      if (expanded[child.oid]) walk(child.oid, depth + 1, rootIndex);
    }
  };

  for (const [rootIndex, root] of (cache[''] ?? []).entries()) {
    rows.push({ node: root, depth: 0, rootIndex });
    if (expanded[root.oid]) walk(root.oid, 1, rootIndex);
  }

  return rows;
}

/** The three root arcs of X.660, for modules that never name them. */
const ROOT_ARC_NAMES: Record<string, string> = { '0': 'itu-t', '1': 'iso', '2': 'joint-iso-itu-t' };

/** A root arc without a name would read as a bare digit, so it gets its registered one. */
export function treeNodeName(node: { oid: string; name: string }): string {
  return node.name === node.oid ? (ROOT_ARC_NAMES[node.oid] ?? node.name) : node.name;
}

/** The last arcs of a long OID, so a tree row stays on one line. */
export function shortOid(oid: string): string {
  const arcs = oid.split('.');
  return arcs.length <= 6 ? oid : `…${arcs.slice(-4).join('.')}`;
}

export function getTreeDisclosureIcon(
  hasChildren: boolean,
  expanded: boolean,
): 'chevron-down' | 'chevron-right' | null {
  if (!hasChildren) return null;
  return expanded ? 'chevron-down' : 'chevron-right';
}
