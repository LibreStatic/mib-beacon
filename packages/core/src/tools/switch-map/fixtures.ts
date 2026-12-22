import type { SwitchMapInput } from './types';

export const switchMapFixtures = {
  classicBridge: {
    fdb: [
      { source: 'dot1d-fdb' as const, mac: '00:11:22:33:44:55', bridgePort: 7 },
      { source: 'dot1d-fdb' as const, mac: [0, 17, 34, 51, 68, 102], bridgePort: 8 },
    ],
    bridgePorts: [
      { bridgePort: 7, ifIndex: 101, interfaceName: 'Gi1/0/7' },
      { bridgePort: 8, ifIndex: 102, interfaceName: 'Gi1/0/8' },
    ],
    neighbors: [{ source: 'legacy-arp' as const, ipAddress: '192.0.2.10', mac: '00-11-22-33-44-55' }],
  } satisfies SwitchMapInput,
  sharedFdb: {
    fdb: [
      {
        source: 'dot1q-fdb' as const,
        fdbId: 17,
        mac: '00:aa:bb:cc:dd:ee',
        bridgePort: 4,
      },
    ],
    vlans: [
      { fdbId: 17, vlanId: 10 },
      { fdbId: 17, vlanId: 20 },
    ],
    bridgePorts: [{ bridgePort: 4, ifIndex: 104, interfaceName: 'Po4', lagIfIndex: 4004 }],
    lldp: [{ localIfIndex: 104, chassisId: 'switch-b', portId: 'Gi1/0/4', systemName: 'access-b' }],
  } satisfies SwitchMapInput,
  partialAndStale: {
    fdb: [
      { source: 'dot1q-fdb' as const, fdbId: 99, mac: '00:aa:bb:cc:dd:ff', stale: true },
      { source: 'dot1q-fdb' as const, fdbId: 100, mac: '00:aa:bb:cc:dd:00', bridgePort: 12, vlanCandidates: [30, 40] },
    ],
    bridgePorts: [],
    missingTables: ['vlan', 'lldp'],
  } satisfies SwitchMapInput,
} as const;

export type SwitchMapFixtureName = keyof typeof switchMapFixtures;
