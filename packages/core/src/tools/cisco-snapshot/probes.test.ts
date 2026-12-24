import { describe, expect, it } from 'vitest';
import { OIDS, detectCisco, probeCiscoSnapshot } from './probes';
import type { CiscoSnapshotProbeClient } from './types';

function varbind(oid: string, value: string, isError = false) {
  return { oid, value, type: 4, typeName: 'OctetString', isError };
}

function clientFor(values: Record<string, string>, failures = new Set<string>()): CiscoSnapshotProbeClient & { calls: string[][] } {
  const calls: string[][] = [];
  return {
    calls,
    async get(oids) {
      calls.push([...oids]);
      if (oids.some((oid) => failures.has(oid))) throw new Error('SNMP access denied');
      return oids.map((oid) => varbind(oid, values[oid] ?? '1'));
    },
    async getNext(oids) {
      if (oids.some((oid) => failures.has(oid))) throw new Error('SNMP access denied');
      return oids.map((oid) => varbind(`${oid}.1`, '1'));
    },
  };
}

describe('Cisco snapshot capability probes', () => {
  it('detects Cisco enterprise 9 and Cisco Small Business variants', () => {
    expect(detectCisco('1.3.6.1.4.1.9.1.1208').isCiscoEnterprise).toBe(true);
    expect(detectCisco('1.3.6.1.4.1.9.6.1.101', 'Cisco SG350').family).toBe('small-business');
  });

  it('keeps non-Cisco agents standards-only instead of presenting Cisco sections', async () => {
    const client = clientFor({ [OIDS.sysObjectId]: '1.3.6.1.4.1.11.2.3.7', [OIDS.sysDescr]: 'HP switch' });
    const result = await probeCiscoSnapshot({ client, options: { now: () => 42 } });
    expect(result.detection).toEqual(expect.objectContaining({ vendor: 'non-cisco', standardsOnly: true }));
    expect(result.sections.find((section) => section.section === 'cpu')).toEqual(
      expect.objectContaining({ state: 'unsupported' }),
    );
    expect(result.sections.find((section) => section.section === 'neighbors-standards')).toEqual(
      expect.objectContaining({ state: 'supported' }),
    );
    expect(result.collectedAt).toBe(42);
  });

  it('reports numeric-OID-only capability when textual MIB resolution is absent', async () => {
    const client = clientFor({ [OIDS.sysObjectId]: '1.3.6.1.4.1.9.1.1', [OIDS.sysDescr]: 'Cisco IOS' });
    const result = await probeCiscoSnapshot({ client, options: { modules: { has: () => false } } });
    expect(result.sections.find((section) => section.section === 'inventory')).toEqual(
      expect.objectContaining({ state: 'missing-mib', diagnostics: expect.arrayContaining([expect.objectContaining({ code: 'numeric-oid-only' })]) }),
    );
  });

  it('keeps access denied and timeout as failed diagnostics rather than crashing the operation', async () => {
    const accessDenied = clientFor(
      { [OIDS.sysObjectId]: '1.3.6.1.4.1.9.1.1', [OIDS.sysDescr]: 'Cisco IOS' },
      new Set([OIDS.ciscoProcess]),
    );
    const denied = await probeCiscoSnapshot({ client: accessDenied });
    expect(denied.sections.find((section) => section.section === 'cpu')).toEqual(
      expect.objectContaining({ state: 'failed', diagnostics: expect.arrayContaining([expect.objectContaining({ code: 'access-denied' })]) }),
    );

    const timeoutClient: CiscoSnapshotProbeClient = {
      async getNext(oids) {
        if (oids.includes(OIDS.ciscoMemory)) throw new Error('request timeout');
        return oids.map((oid) => varbind(oid === OIDS.hostStorage ? '1.3.6.1.9' : `${oid}.1`, '1'));
      },
      async get(oids) {
        return oids.map((oid) =>
          varbind(
            oid,
            oid === OIDS.sysObjectId ? '1.3.6.1.4.1.9.1.1' : oid === OIDS.sysDescr ? 'Cisco IOS' : '1',
          ),
        );
      },
    };
    const timedOut = await probeCiscoSnapshot({ client: timeoutClient });
    expect(timedOut.sections.find((section) => section.section === 'memory')).toEqual(
      expect.objectContaining({ state: 'failed' }),
    );
  });

  it('reports absent tables as unsupported when GetNext leaves the subtree', async () => {
    const client = clientFor({ [OIDS.sysObjectId]: '1.3.6.1.4.1.9.1.1' });
    client.getNext = async (oids) =>
      oids.map((oid) => varbind(oid === OIDS.ciscoProcess ? `${oid}.1.3.1` : '1.3.6.1.6.3', '1'));
    const result = await probeCiscoSnapshot({ client });
    expect(Object.fromEntries(result.sections.map((s) => [s.section, s.state]))).toMatchObject({
      cpu: 'supported',
      inventory: 'unsupported',
      'software-images': 'unsupported',
    });
  });

  it('uses the ciscoMgmt arc each MIB module is registered under', () => {
    const arcs = {
      ciscoEnvmon: 13,
      ciscoCdp: 23,
      ciscoImage: 25,
      ciscoEntitySensor: 91,
      ciscoProcess: 109,
      ciscoMemory: 221,
      stackwise: 500,
    } as const;
    for (const [key, arc] of Object.entries(arcs))
      expect(`${OIDS[key as keyof typeof arcs]}.`.startsWith(`1.3.6.1.4.1.9.9.${arc}.`)).toBe(true);
  });
});
