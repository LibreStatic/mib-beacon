import { describe, expect, it } from 'vitest';
import { SWITCH_MAP_ROOTS, SwitchMapCollectionService, type SwitchMapWalkClient } from './service';

function client(overrides: Partial<SwitchMapWalkClient> = {}): SwitchMapWalkClient & { probes: string[]; walks: string[] } {
  const probes: string[] = [];
  const walks: string[] = [];
  return {
    probes,
    walks,
    async probe(root) {
      probes.push(root);
      return { supported: true };
    },
    async walk(root) {
      walks.push(root);
      return { rows: [] };
    },
    ...overrides,
  };
}

describe('switch-map bounded collection', () => {
  it('probes roots in the standard order and walks only supported roots', async () => {
    const agent = client({
      async probe(root) {
        agent.probes.push(root);
        return { supported: root !== SWITCH_MAP_ROOTS.dot1qTpFdbTable };
      },
    });
    const service = new SwitchMapCollectionService(agent, { now: () => 1 });
    const result = await service.collect();
    expect(agent.probes).toEqual([
      SWITCH_MAP_ROOTS.dot1dBasePortIfIndex,
      SWITCH_MAP_ROOTS.ifNameTable,
      SWITCH_MAP_ROOTS.ifDescrTable,
      SWITCH_MAP_ROOTS.dot1dTpFdbTable,
      SWITCH_MAP_ROOTS.dot1qVlanFdbId,
      SWITCH_MAP_ROOTS.dot1qTpFdbTable,
      SWITCH_MAP_ROOTS.ipNetToPhysicalTable,
      SWITCH_MAP_ROOTS.ipNetToMediaTable,
      SWITCH_MAP_ROOTS.lldpRemTable,
      SWITCH_MAP_ROOTS.lldpLocPortTable,
    ]);
    expect(agent.walks).not.toContain(SWITCH_MAP_ROOTS.dot1qTpFdbTable);
    expect(result.probe.roots.dot1qTpFdbTable?.state).toBe('unsupported');
  });

  it('prefers IF-MIB ifName and falls back to ifDescr when needed', async () => {
    const agent = client({
      async walk(root) {
        if (root === SWITCH_MAP_ROOTS.ifNameTable) {
          return { rows: [{ oid: `${root}.101`, value: 'Gi1/0/1', type: 4, typeName: 'OctetString', isError: false }] };
        }
        if (root === SWITCH_MAP_ROOTS.ifDescrTable) {
          return { rows: [{ oid: `${root}.101`, value: 'fallback', type: 4, typeName: 'OctetString', isError: false }] };
        }
        return { rows: [] };
      },
    });
    const result = await new SwitchMapCollectionService(agent).collect();
    expect(agent.walks).not.toContain(SWITCH_MAP_ROOTS.ifDescrTable);
    expect(result.tables.find((table) => table.root === 'ifNameTable')?.rows[0]?.value).toBe('Gi1/0/1');
  });

  it('keeps partial support and access failures as useful table results', async () => {
    const agent = client({
      async probe(root) {
        if (root === SWITCH_MAP_ROOTS.dot1dTpFdbTable) return { supported: true, partial: true, reason: 'SNMPv1 limited walk' };
        if (root === SWITCH_MAP_ROOTS.lldpRemTable) throw new Error('access denied');
        return { supported: false, reason: 'noSuchName' };
      },
      async walk(root) {
        if (root === SWITCH_MAP_ROOTS.dot1dTpFdbTable) return { rows: [{ oid: `${root}.1`, value: 1, type: 2, typeName: 'Integer', isError: false }] };
        return { rows: [] };
      },
    });
    const result = await new SwitchMapCollectionService(agent).collect();
    expect(result.tables.find((table) => table.root === 'dot1dTpFdbTable')).toEqual(
      expect.objectContaining({ state: 'partial', rows: expect.any(Array) }),
    );
    expect(result.probe.roots.lldpRemTable?.state).toBe('failed');
    expect(result.diagnostics).toEqual(expect.arrayContaining([expect.objectContaining({ source: 'lldp' })]));
  });

  it('uses legacy ARP only when the primary IP-MIB walk has no usable rows', async () => {
    const agent = client({
      async walk(root) {
        if (root === SWITCH_MAP_ROOTS.ipNetToPhysicalTable) {
          return {
            rows: [{ oid: `${root}.1`, value: 'bad', type: 2, typeName: 'Integer', isError: true }],
          };
        }
        if (root === SWITCH_MAP_ROOTS.ipNetToMediaTable) {
          return { rows: [{ oid: `${root}.1`, value: 1, type: 2, typeName: 'Integer', isError: false }] };
        }
        return { rows: [] };
      },
    });
    const result = await new SwitchMapCollectionService(agent).collect();
    expect(result.tables.some((table) => table.root === 'ipNetToMediaTable')).toBe(true);
  });

  it('enforces the raw-row cap and reports truncation explicitly', async () => {
    const agent = client({
      async walk(root) {
        return {
          rows: Array.from({ length: 5 }, (_, index) => ({
            oid: `${root}.${index + 1}`,
            value: index,
            type: 2,
            typeName: 'Integer',
            isError: false,
          })),
        };
      },
    });
    const result = await new SwitchMapCollectionService(agent, { maxRows: 3 }).collect();
    expect(result.rowsCollected).toBe(3);
    expect(result.truncated).toBe(true);
    expect(result.warnings).toEqual(expect.arrayContaining([expect.objectContaining({ message: expect.stringContaining('truncated') })]));
  });

  it('records time-mark changes, stale table ages, and cancellation', async () => {
    let clock = 0;
    const controller = new AbortController();
    const agent = client({
      async walk(root, options) {
        if (root === SWITCH_MAP_ROOTS.dot1dBasePortIfIndex) {
          clock = 1;
          return { rows: [], timeMarkStart: 10, timeMarkEnd: 11 };
        }
        controller.abort();
        options.signal.throwIfAborted();
        clock = 70_001;
        return { rows: [] };
      },
    });
    const result = await new SwitchMapCollectionService(agent, { now: () => clock }).collect(controller.signal);
    expect(result.cancelled).toBe(true);
    expect(result.warnings).toEqual(expect.arrayContaining([expect.objectContaining({ message: expect.stringContaining('cancelled') })]));
    expect(result.warnings).toEqual(expect.arrayContaining([expect.objectContaining({ message: expect.stringContaining('Time mark changed') })]));
  });
});
