import { describe, expect, it } from 'vitest';
import { diffSwitchMaps, exportSwitchMapCsv, exportSwitchMapJson } from './diff';
import type { SwitchMapResult } from './types';

const endpoint = {
  vlanId: 10,
  mac: '00:00:00:00:00:01',
  ipAddresses: ['192.0.2.1'],
  bridgePort: 1,
  ifIndex: 11,
  interfaceName: 'Gi1/0/1',
  confidence: 'high' as const,
  evidence: ['bridge-port', 'dot1q-fdb'] as const,
};

describe('switch-map diffs and exports', () => {
  it('classifies structural and evidence changes by VLAN/MAC key', () => {
    const before: SwitchMapResult = { endpoints: [endpoint], warnings: [], diagnostics: [] };
    const after: SwitchMapResult = {
      endpoints: [{ ...endpoint, bridgePort: 2, ifIndex: 12, ipAddresses: ['192.0.2.2'], confidence: 'medium', evidence: ['dot1q-fdb'] }],
      warnings: [],
      diagnostics: [],
    };
    expect(diffSwitchMaps(before, after).map(({ kind }) => kind)).toEqual([
      'moved-port', 'ip-changed', 'confidence-changed', 'evidence-changed',
    ]);
  });

  it('exports deterministic JSON and one CSV row per IP', () => {
    const result: SwitchMapResult = { endpoints: [{ ...endpoint, ipAddresses: ['192.0.2.2', '192.0.2.1'] }], warnings: [], diagnostics: [] };
    expect(exportSwitchMapJson(result)).toBe(exportSwitchMapJson({ ...result, endpoints: [{ ...result.endpoints[0]!, ipAddresses: ['192.0.2.2', '192.0.2.1'] }] }));
    expect(exportSwitchMapCsv(result).split('\n')).toHaveLength(4);
    expect(exportSwitchMapCsv(result)).toContain('192.0.2.1');
    expect(exportSwitchMapCsv(result)).toContain('192.0.2.2');
  });
});
