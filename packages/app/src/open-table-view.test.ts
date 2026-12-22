import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EngineAPI, MibNodeDetail } from '@mibbeacon/core/client';
import { openTableView } from './actions';
import { useAppStore, type TableViewState } from './store';

const moduleName = 'IF-MIB';
const liveMibScopeSentinel = '1.3.6.1.4.1.999';

const table = {
  oid: '1.3.6.1.2.1.2.2',
  name: 'ifTable',
  module: moduleName,
  kind: 'table',
  hasChildren: true,
  childCount: 1,
} satisfies MibNodeDetail;

const entry = {
  oid: `${table.oid}.1`,
  name: 'ifEntry',
  module: moduleName,
  kind: 'entry',
  hasChildren: true,
  childCount: 2,
  indexes: ['ifIndex', 'ifAliasKey'],
  impliedIndexes: ['ifAliasKey'],
} satisfies MibNodeDetail;

const ifIndex = {
  oid: `${entry.oid}.1`,
  name: 'ifIndex',
  module: moduleName,
  kind: 'column',
  access: 'read-only',
  syntax: 'Integer32',
  hasChildren: false,
  childCount: 0,
} satisfies MibNodeDetail;

const ifAliasKey = {
  oid: `${entry.oid}.2`,
  name: 'ifAliasKey',
  module: moduleName,
  kind: 'column',
  access: 'read-create',
  syntax: 'OCTET STRING',
  displayHint: '255a',
  hasChildren: false,
  childCount: 0,
} satisfies MibNodeDetail;

let replaceState: ReturnType<typeof vi.fn>;

beforeEach(() => {
  replaceState = vi.fn();
  vi.stubGlobal('window', { history: { replaceState } });
  useAppStore.setState({
    tab: 'browse',
    tableView: null,
    liveMibScopeOid: liveMibScopeSentinel,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function expectQueryTableView(expected: TableViewState): void {
  expect(useAppStore.getState()).toMatchObject({
    tab: 'query',
    tableView: expected,
    liveMibScopeOid: liveMibScopeSentinel,
  });
  expect(replaceState).toHaveBeenCalledWith(null, '', '#/results');
  expect(replaceState).not.toHaveBeenCalledWith(null, '', '#/live-mibs');
}

describe('openTableView', () => {
  it('opens an entry and resolves its columns and index metadata in Query', async () => {
    const tree = vi.fn(async () => [ifIndex, ifAliasKey]);
    const node = vi.fn(async (identifier: string) => {
      if (identifier === ifIndex.oid || identifier === ifIndex.name) return ifIndex;
      if (identifier === ifAliasKey.oid || identifier === ifAliasKey.name) return ifAliasKey;
      return null;
    });
    const engine = { mibs: { tree, node } } as unknown as EngineAPI;

    await openTableView(engine, entry);

    expect(tree).toHaveBeenCalledOnce();
    expect(tree).toHaveBeenCalledWith(entry.oid);
    expect(node).toHaveBeenCalledWith(ifIndex.oid, moduleName);
    expect(node).toHaveBeenCalledWith(ifAliasKey.oid, moduleName);
    expect(node).toHaveBeenCalledWith(ifIndex.name, moduleName);
    expect(node).toHaveBeenCalledWith(ifAliasKey.name, moduleName);
    expectQueryTableView({
      entryOid: entry.oid,
      name: entry.name,
      columns: [
        { oid: ifIndex.oid, name: ifIndex.name, access: ifIndex.access, syntax: ifIndex.syntax },
        {
          oid: ifAliasKey.oid,
          name: ifAliasKey.name,
          access: ifAliasKey.access,
          syntax: ifAliasKey.syntax,
        },
      ],
      indexes: [
        { name: ifIndex.name, syntax: ifIndex.syntax, implied: false, displayHint: undefined },
        {
          name: ifAliasKey.name,
          syntax: ifAliasKey.syntax,
          implied: true,
          displayHint: ifAliasKey.displayHint,
        },
      ],
      selectedColumnOids: [ifIndex.oid, ifAliasKey.oid],
      rotate: false,
      pollMs: 0,
    });
  });

  it('resolves a table to its entry before opening Query Table View', async () => {
    const tree = vi.fn(async (oid: string) => {
      if (oid === table.oid) return [entry];
      if (oid === entry.oid) return [ifIndex];
      return [];
    });
    const node = vi.fn(async (identifier: string) => {
      if (identifier === entry.oid) return entry;
      if (identifier === ifIndex.oid || identifier === ifIndex.name) return ifIndex;
      if (identifier === ifAliasKey.name) return ifAliasKey;
      return null;
    });
    const engine = { mibs: { tree, node } } as unknown as EngineAPI;

    await openTableView(engine, table);

    expect(tree).toHaveBeenNthCalledWith(1, table.oid);
    expect(node).toHaveBeenCalledWith(entry.oid, moduleName);
    expect(tree).toHaveBeenNthCalledWith(2, entry.oid);
    expectQueryTableView({
      entryOid: entry.oid,
      name: entry.name,
      columns: [
        { oid: ifIndex.oid, name: ifIndex.name, access: ifIndex.access, syntax: ifIndex.syntax },
      ],
      indexes: [
        { name: ifIndex.name, syntax: ifIndex.syntax, implied: false, displayHint: undefined },
        {
          name: ifAliasKey.name,
          syntax: ifAliasKey.syntax,
          implied: true,
          displayHint: ifAliasKey.displayHint,
        },
      ],
      selectedColumnOids: [ifIndex.oid],
      rotate: false,
      pollMs: 0,
    });
  });

  it('does not publish stale table state or navigation after ownership is lost', async () => {
    let resolveTree!: (children: MibNodeDetail[]) => void;
    const tree = vi.fn(() => new Promise<MibNodeDetail[]>((resolve) => (resolveTree = resolve)));
    const node = vi.fn();
    const engine = { mibs: { tree, node } } as unknown as EngineAPI;
    const existingTableView: TableViewState = {
      entryOid: '1.3.6.1.4.1.999.1',
      name: 'currentEntry',
      columns: [],
      indexes: [],
      selectedColumnOids: [],
      rotate: false,
      pollMs: 0,
    };
    useAppStore.setState({ tab: 'agents', tableView: existingTableView });
    let owns = true;

    const opening = openTableView(engine, entry, () => owns);
    expect(tree).toHaveBeenCalledOnce();
    owns = false;
    resolveTree([ifIndex]);
    await opening;

    expect(node).not.toHaveBeenCalled();
    expect(useAppStore.getState()).toMatchObject({
      tab: 'agents',
      tableView: existingTableView,
      liveMibScopeOid: liveMibScopeSentinel,
    });
    expect(replaceState).not.toHaveBeenCalled();
  });
});
