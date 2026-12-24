import { describe, expect, it } from 'vitest';
import { diffCiscoSnapshots, exportCiscoSnapshotCsv, exportCiscoSnapshotJson, exportCiscoSnapshotMarkdown } from './diff';
import type { CiscoSnapshotCollected } from './collectors';
const make = (value: string): CiscoSnapshotCollected => ({ collectedAt: 1, detection: { vendor: 'cisco', family: 'ios', isCiscoEnterprise: true, standardsOnly: false, diagnostics: [] }, sections: [{ section: 'cpu', state: 'supported', values: [{ oid: '1.3.6.1.4.1.9.9.109.1.1.1.1.5.1', index: '1.5.1', value, typeName: 'Gauge', sourceOid: '1.3.6.1.4.1.9.9.109.1.1.1' }], sources: ['1.1'], diagnostics: [], collectedAt: 1, truncated: false }] });
describe('Cisco snapshot diff/export', () => { it('separates volatile changes and exports deterministically', () => { const diff = diffCiscoSnapshots(make('1'), make('2')); expect(diff.structural).toHaveLength(0); expect(diff.volatile).toHaveLength(1); expect(exportCiscoSnapshotJson(make('1'))).toBe(exportCiscoSnapshotJson(make('1'))); expect(exportCiscoSnapshotCsv(make('1'))).toContain('section,state,oid'); expect(exportCiscoSnapshotMarkdown(make('1'))).toContain('# Cisco Snapshot'); }); });

it('classifies real column OIDs without names', () => {
  const snapshot = (load: string, serial: string): CiscoSnapshotCollected => ({
    ...make('1'),
    sections: [
      {
        section: 'cpu',
        state: 'supported',
        sources: [],
        diagnostics: [],
        collectedAt: 1,
        truncated: false,
        values: [
          { oid: '1.3.6.1.4.1.9.9.109.1.1.1.1.7.1', index: '7.1', value: load, typeName: 'Gauge', sourceOid: '1.3.6.1.4.1.9.9.109.1.1.1' },
          { oid: '1.3.6.1.2.1.47.1.1.1.1.11.1001', index: '11.1001', value: serial, typeName: 'OctetString', sourceOid: '1.3.6.1.2.1.47.1.1.1.1' },
        ],
      },
    ],
  });
  const diff = diffCiscoSnapshots(snapshot('12', 'A'), snapshot('90', 'B'));
  expect(diff.volatile.map((row) => row.after?.value)).toEqual(['90']);
  expect(diff.structural.map((row) => row.after?.value)).toEqual(['B']);
});

