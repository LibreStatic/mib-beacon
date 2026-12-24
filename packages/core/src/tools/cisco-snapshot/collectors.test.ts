import { describe, expect, it } from 'vitest';
import type { DecodedVarbind } from '../../snmp/types';
import { OIDS } from './probes';
import { collectCiscoSnapshot, COLLECTOR_ROOTS } from './collectors';
import type { CiscoSnapshotProbeResult } from './types';

const vb = (oid: string, value: string | number, extra: Partial<DecodedVarbind> = {}): DecodedVarbind => ({
  oid, type: 2, typeName: 'Integer', value, isError: false, ...extra,
});

const probe: CiscoSnapshotProbeResult = {
  collectedAt: 1,
  detection: { vendor: 'cisco', family: 'ios', isCiscoEnterprise: true, standardsOnly: false, diagnostics: [] },
  sections: [
    { section: 'inventory', state: 'supported', sources: [], diagnostics: [] },
    { section: 'sensors-power', state: 'missing-mib', sources: [], diagnostics: [{ code: 'missing-mib', message: 'ENTITY-SENSOR-MIB text unavailable.' }] },
    { section: 'cpu', state: 'supported', sources: [], diagnostics: [] },
    { section: 'memory', state: 'supported', sources: [], diagnostics: [] },
    { section: 'software-images', state: 'supported', sources: [], diagnostics: [] },
    { section: 'neighbors', state: 'supported', sources: [], diagnostics: [] },
    { section: 'neighbors-standards', state: 'supported', sources: [], diagnostics: [] },
    { section: 'stack', state: 'supported', sources: [], diagnostics: [] },
  ],
};

function identity() {
  return [vb(OIDS.sysDescr, 'Cisco IOS'), vb(OIDS.sysObjectId, '1.3.6.1.4.1.9.1.1'), vb('1.3.6.1.2.1.1.4.0', 'ops'), vb('1.3.6.1.2.1.1.5.0', 'switch'), vb('1.3.6.1.2.1.1.6.0', 'lab')];
}

describe('Cisco snapshot collectors', () => {
  it('collects identity and independent sections while preserving source/index/raw values', async () => {
    const client = {
      get: async () => identity(), getNext: async () => [],
      walk: async (root: string) => [vb(`${root}.7`, 42, { rawValue: 42, formattedValue: '42 units' })],
    };
    const result = await collectCiscoSnapshot({ client, probe, options: { now: () => 100 } });
    const inventory = result.sections.find((section) => section.section === 'inventory');
    expect(result.sections).toHaveLength(8);
    expect(inventory?.state).toBe('supported');
    expect(inventory?.values[0]).toMatchObject({ index: '7', rawValue: 42, formattedValue: '42 units', sourceOid: COLLECTOR_ROOTS.inventory[0] });
  });

  it('marks a missing-MIB section without blocking standard sections', async () => {
    const client = { get: async () => identity(), getNext: async () => [], walk: async (root: string) => [vb(`${root}.1`, 1)] };
    const result = await collectCiscoSnapshot({ client, probe, options: { now: () => 100 } });
    expect(result.sections.find((section) => section.section === 'sensors')?.state).toBe('missing-mib');
    expect(result.sections.find((section) => section.section === 'inventory')?.state).toBe('supported');
  });

  it('bounds rows and isolates failed roots as partial', async () => {
    const client = {
      get: async () => identity(), getNext: async () => [],
      walk: async (root: string) => {
        if (root === COLLECTOR_ROOTS.cpu[0]) throw new Error('timeout');
        return [vb(`${root}.1`, 1), vb(`${root}.2`, 2), vb(`${root}.3`, 3)];
      },
    };
    const result = await collectCiscoSnapshot({ client, probe, options: { maxRows: 2, now: () => 100 } });
    const inventory = result.sections.find((section) => section.section === 'inventory');
    const cpu = result.sections.find((section) => section.section === 'cpu');
    expect(inventory).toMatchObject({ state: 'partial', truncated: true });
    expect(inventory?.values).toHaveLength(2);
    expect(cpu?.state).toBe('failed');
  });

  it('honors cancellation before starting table walks', async () => {
    const controller = new AbortController();
    controller.abort();
    const client = { get: async () => identity(), getNext: async () => [], walk: async () => [vb('1.3.6.1.2.1.47.1.1.1.1.1', 1)] };
    const result = await collectCiscoSnapshot({ client, probe, options: { signal: controller.signal, now: () => 100 } });
    expect(result.sections.slice(1).every((section) => section.state === 'partial')).toBe(true);
  });

  it('collects identity plus only the explicitly enabled optional sections', async () => {
    const client = {
      get: async () => identity(), getNext: async () => [],
      walk: async (root: string) => [vb(`${root}.1`, 1)],
    };
    const result = await collectCiscoSnapshot({
      client,
      probe,
      options: { enabledSections: ['cpu'], now: () => 100 },
    });
    expect(result.sections.map(({ section }) => section)).toEqual(['identity', 'cpu']);
  });

  it('marks sections whose walks return no rows as unsupported', async () => {
    const client = {
      get: async () => identity(),
      getNext: async () => [],
      walk: async (root: string) =>
        root === COLLECTOR_ROOTS.neighbors[1] ? [vb(`${root}.1`, 1)] : [],
    };
    const result = await collectCiscoSnapshot({ client, options: { now: () => 100 } });
    const state = (name: string) => result.sections.find((s) => s.section === name)?.state;
    expect(state('inventory')).toBe('unsupported');
    expect(state('software')).toBe('unsupported');
    expect(state('neighbors')).toBe('supported');
  });
});
