import { describe, expect, it } from 'vitest';
import type { BrowseTreeNode } from '../store';
import { flattenVisibleTree, getTreeDisclosureIcon, shortOid, treeNodeName } from './browse-tree';

function node(oid: string, name: string, hasChildren = false): BrowseTreeNode {
  return {
    oid,
    name,
    kind: hasChildren ? 'subtree' : 'scalar',
    hasChildren,
    childCount: hasChildren ? 1 : 0,
  };
}

describe('treeNodeName', () => {
  it('names a root arc that no module names', () => {
    expect(treeNodeName(node('0', '0'))).toBe('itu-t');
    expect(treeNodeName(node('1', 'iso'))).toBe('iso');
    expect(treeNodeName(node('1.3', '1.3'))).toBe('1.3');
  });
});

describe('flattenVisibleTree', () => {
  const firstRoot = node('1', 'iso', true);
  const secondRoot = node('2', 'joint-iso-itu-t', true);
  const child = node('1.3', 'org', true);
  const grandchild = node('1.3.6', 'dod');

  const cache = {
    '': [firstRoot, secondRoot],
    '1': [child],
    '1.3': [grandchild],
    '2': [node('2.5', 'example')],
  };

  it('keeps descendants associated with their top-level root', () => {
    const rows = flattenVisibleTree(cache, { '1': true, '1.3': true, '2': true });

    expect(
      rows.map(({ node: rowNode, depth, rootIndex }) => ({
        oid: rowNode.oid,
        depth,
        rootIndex,
      })),
    ).toEqual([
      { oid: '1', depth: 0, rootIndex: 0 },
      { oid: '1.3', depth: 1, rootIndex: 0 },
      { oid: '1.3.6', depth: 2, rootIndex: 0 },
      { oid: '2', depth: 0, rootIndex: 1 },
      { oid: '2.5', depth: 1, rootIndex: 1 },
    ]);
  });

  it('omits descendants of collapsed roots', () => {
    const rows = flattenVisibleTree(cache, {});

    expect(rows.map(({ node: rowNode }) => rowNode.oid)).toEqual(['1', '2']);
  });
});

describe('shortOid', () => {
  it('keeps short OIDs whole and keeps the last arcs of long ones', () => {
    expect(shortOid('1.3.6.1.2.1')).toBe('1.3.6.1.2.1');
    expect(shortOid('1.3.6.1.2.1.2.2')).toBe('…2.1.2.2');
  });
});

describe('getTreeDisclosureIcon', () => {
  it('points collapsed branches sideways and expanded ones down', () => {
    expect(getTreeDisclosureIcon(true, false)).toBe('chevron-right');
    expect(getTreeDisclosureIcon(true, true)).toBe('chevron-down');
  });

  it('shows nothing for leaves', () => {
    expect(getTreeDisclosureIcon(false, false)).toBeNull();
  });
});
