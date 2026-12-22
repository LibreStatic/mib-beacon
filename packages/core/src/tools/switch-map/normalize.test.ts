import { describe, expect, it } from 'vitest';
import { switchMapFixtures } from './fixtures';
import {
  correlateSwitchEvidence,
  decodeMacIndex,
  decodeOidIndex,
  normalizeCollectedSwitchMapTables,
  normalizeMac,
} from './normalize';

describe('switch-map evidence normalization', () => {
  it('decodes octet and MAC OID indexes without treating values as text', () => {
    expect(decodeOidIndex('0.17.34.51.68.85')).toEqual([0, 17, 34, 51, 68, 85]);
    expect(decodeMacIndex('0.17.34.51.68.85')).toBe('00:11:22:33:44:55');
    expect(normalizeMac('00-11-22-33-44-55')).toBe('00:11:22:33:44:55');
    expect(() => decodeMacIndex('1.2.3')).toThrow('6 octets');
  });

  it('joins classic FDB, bridge port, and legacy ARP deterministically', () => {
    const result = correlateSwitchEvidence(switchMapFixtures.classicBridge);
    expect(result.endpoints).toEqual([
      expect.objectContaining({
        mac: '00:11:22:33:44:55',
        bridgePort: 7,
        ifIndex: 101,
        interfaceName: 'Gi1/0/7',
        ipAddresses: ['192.0.2.10'],
        confidence: 'high',
        evidence: ['bridge-port', 'dot1d-fdb', 'legacy-arp'],
      }),
      expect.objectContaining({ mac: '00:11:22:33:44:66', ifIndex: 102 }),
    ]);
  });

  it('resolves dot1q FDB IDs through VLAN rows and preserves shared ambiguity', () => {
    const result = correlateSwitchEvidence(switchMapFixtures.sharedFdb);
    expect(result.endpoints[0]).toEqual(
      expect.objectContaining({
        vlanCandidates: [10, 20],
        mac: '00:aa:bb:cc:dd:ee',
        confidence: 'high',
        evidence: ['bridge-port', 'dot1q-fdb', 'lldp'],
      }),
    );
    expect(result.endpoints[0]?.vlanId).toBeUndefined();
    expect(result.warnings).toContainEqual(expect.objectContaining({ code: 'ambiguous-fdb' }));
    expect(result.endpoints[0]?.neighbor).toEqual({ chassisId: 'switch-b', portId: 'Gi1/0/4', systemName: 'access-b' });
  });

  it('does not invent a VLAN for missing mappings or malformed rows', () => {
    const result = correlateSwitchEvidence({
      ...switchMapFixtures.partialAndStale,
      fdb: [...switchMapFixtures.partialAndStale.fdb, { source: 'dot1q-fdb', fdbId: 1, mac: 'not-a-mac' }],
    });
    expect(result.endpoints.find((endpoint) => endpoint.mac === '00:aa:bb:cc:dd:ff')).toEqual(
      expect.objectContaining({ mac: '00:aa:bb:cc:dd:ff' }),
    );
    expect(result.endpoints.find((endpoint) => endpoint.mac === '00:aa:bb:cc:dd:ff')?.vlanId).toBeUndefined();
    expect(result.endpoints.find((endpoint) => endpoint.mac === '00:aa:bb:cc:dd:ff')?.vlanCandidates).toBeUndefined();
    expect(result.warnings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'missing-fdb-mapping' }),
        expect.objectContaining({ code: 'ambiguous-fdb' }),
        expect.objectContaining({ code: 'stale-fdb' }),
        expect.objectContaining({ code: 'missing-table', source: 'vlan' }),
      ]),
    );
    expect(result.diagnostics).toEqual([expect.objectContaining({ source: 'dot1q-fdb' })]);
  });

  it('keeps identical MACs in separate resolved VLANs instead of merging them', () => {
    const result = correlateSwitchEvidence({
      fdb: [
        { source: 'dot1q-fdb', fdbId: 1, mac: '00:00:00:00:00:01', bridgePort: 1 },
        { source: 'dot1q-fdb', fdbId: 2, mac: '00:00:00:00:00:01', bridgePort: 2 },
      ],
      vlans: [{ fdbId: 1, vlanId: 100 }, { fdbId: 2, vlanId: 200 }],
      bridgePorts: [{ bridgePort: 1, ifIndex: 11 }, { bridgePort: 2, ifIndex: 12 }],
    });
    expect(result.endpoints.map((endpoint) => [endpoint.vlanId, endpoint.mac])).toEqual([
      [100, '00:00:00:00:00:01'],
      [200, '00:00:00:00:00:01'],
    ]);
  });

  it('normalizes collected numeric table columns into correlated endpoints', () => {
    const row = (oid: string, value: string | number) => ({
      oid,
      value,
      type: 2,
      typeName: 'Integer',
      isError: false,
    });
    const result = normalizeCollectedSwitchMapTables([
      {
        root: 'dot1dBasePortIfIndex',
        rows: [row('1.3.6.1.2.1.17.1.4.1.2.7', 101)],
      },
      {
        root: 'dot1qVlanFdbId',
        rows: [row('1.3.6.1.2.1.17.7.1.4.2.1.3.10', 17)],
      },
      {
        root: 'dot1qTpFdbTable',
        rows: [row('1.3.6.1.2.1.17.7.1.2.2.1.2.17.0.17.34.51.68.85', 7)],
      },
      {
        root: 'ipNetToPhysicalTable',
        rows: [row('1.3.6.1.2.1.4.35.1.4.101.1.192.0.2.10', '00:11:22:33:44:55')],
      },
      {
        root: 'lldpRemTable',
        rows: [
          row('1.0.8802.1.1.2.1.4.1.2.101.7.1', 'switch-b'),
          row('1.0.8802.1.1.2.1.4.1.4.101.7.1', 'Gi1/0/7'),
          row('1.0.8802.1.1.2.1.4.1.6.101.7.1', 'access-b'),
        ],
      },
    ]);
    expect(result.endpoints).toEqual([
      expect.objectContaining({
        vlanId: 10,
        mac: '00:11:22:33:44:55',
        ifIndex: 101,
        ipAddresses: ['192.0.2.10'],
        neighbor: { chassisId: 'switch-b', portId: 'Gi1/0/7', systemName: 'access-b' },
      }),
    ]);
  });

  it('joins runtime IF-MIB names to bridge-port evidence', () => {
    const row = (oid: string, value: string | number) => ({
      oid,
      value,
      type: typeof value === 'number' ? 2 : 4,
      typeName: typeof value === 'number' ? 'Integer' : 'OctetString',
      isError: false,
    });
    const result = normalizeCollectedSwitchMapTables([
      {
        root: 'ifNameTable',
        rows: [row('1.3.6.1.2.1.31.1.1.1.1.101', 'Gi1/0/1')],
      },
      {
        root: 'dot1dBasePortIfIndex',
        rows: [row('1.3.6.1.2.1.17.1.4.1.2.7', 101)],
      },
      {
        root: 'dot1dTpFdbTable',
        rows: [row('1.3.6.1.2.1.17.4.3.1.2.17.34.51.68.85.102', 7)],
      },
    ]);
    expect(result.endpoints[0]).toMatchObject({ interfaceName: 'Gi1/0/1', ifIndex: 101 });
  });
});
