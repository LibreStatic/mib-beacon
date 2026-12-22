import { canonicalJson } from '../../db/switch-map-store-types';
import type { CiscoSnapshotCollected, CiscoSnapshotCollectedSection, CiscoSnapshotCollectedValue } from './collectors';

export type CiscoSnapshotDiffKind = 'added' | 'removed' | 'changed' | 'support-state-changed';
export interface CiscoSnapshotDiffRow { key: string; section: string; kind: CiscoSnapshotDiffKind; volatile: boolean; before?: CiscoSnapshotCollectedValue; after?: CiscoSnapshotCollectedValue; beforeState?: string; afterState?: string }
export interface CiscoSnapshotDiff { structural: CiscoSnapshotDiffRow[]; volatile: CiscoSnapshotDiffRow[]; support: CiscoSnapshotDiffRow[] }
export function diffCiscoSnapshots(before: CiscoSnapshotCollected, after: CiscoSnapshotCollected): CiscoSnapshotDiff {
  const structural: CiscoSnapshotDiffRow[] = [], volatile: CiscoSnapshotDiffRow[] = [], support: CiscoSnapshotDiffRow[] = [];
  const sections = new Set([...before.sections.map(({ section }) => section), ...after.sections.map(({ section }) => section)]);
  for (const section of [...sections].sort(compare)) {
    const left = before.sections.find((candidate) => candidate.section === section), right = after.sections.find((candidate) => candidate.section === section);
    if (left?.state !== right?.state) support.push({ key: section, section, kind: 'support-state-changed', volatile: false, beforeState: left?.state, afterState: right?.state });
    const l = keyed(left), r = keyed(right);
    for (const key of [...new Set([...l.keys(), ...r.keys()])].sort(compare)) {
      const previous = l.get(key), current = r.get(key);
      const row = !previous && current ? { key, section, kind: 'added' as const, volatile: isVolatile(current), after: current } : previous && !current ? { key, section, kind: 'removed' as const, volatile: isVolatile(previous), before: previous } : previous && current && canonicalJson(previous) !== canonicalJson(current) ? { key, section, kind: 'changed' as const, volatile: isVolatile(previous) || isVolatile(current), before: previous, after: current } : undefined;
      if (row) (row.volatile ? volatile : structural).push(row);
    }
  }
  return { structural, volatile, support };
}
export const diffCiscoSnapshot = diffCiscoSnapshots;
export function exportCiscoSnapshotJson(snapshot: CiscoSnapshotCollected): string { return canonicalJson(snapshot); }
export function exportCiscoSnapshotCsv(snapshot: CiscoSnapshotCollected): string {
  const rows = snapshot.sections.flatMap((section) => section.values.map((value) => [section.section, section.state, value.oid, value.index ?? '', value.name ?? '', String(value.value), value.formattedValue ?? '', value.typeName]));
  return [['section', 'state', 'oid', 'index', 'name', 'value', 'formattedValue', 'typeName'], ...rows.sort((a, b) => a.join('\u0000').localeCompare(b.join('\u0000'), 'en'))].map((row) => row.map(csv).join(',')).join('\n') + '\n';
}
export function exportCiscoSnapshotMarkdown(snapshot: CiscoSnapshotCollected): string { return ['# Cisco Snapshot', '', `Collected: ${snapshot.collectedAt}`, '', ...snapshot.sections.map((section) => `## ${section.section} — ${section.state}\n\n| OID | Index | Name | Value |\n| --- | --- | --- | --- |\n${section.values.slice().sort((a, b) => a.oid.localeCompare(b.oid, 'en')).map((value) => `| ${value.oid} | ${value.index ?? ''} | ${value.name ?? ''} | ${String(value.formattedValue ?? value.value).replaceAll('|', '\\|')} |`).join('\n')}`)].join('\n'); }
function keyed(section?: CiscoSnapshotCollectedSection): Map<string, CiscoSnapshotCollectedValue> { return new Map((section?.values ?? []).map((value) => [`${value.index ?? value.name ?? value.oid}|${value.oid}`, value])); }
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
/** Table entry -> column arcs holding measurements. Every other column is structural. */
const VOLATILE_COLUMNS: readonly [string, readonly number[]][] = [
  ['1.3.6.1.4.1.9.9.109.1.1.1.1', [3, 4, 5, 6, 7, 8, ...range(10, 29)]], // cpmCPUTotalEntry
  ['1.3.6.1.4.1.9.9.221.1.1.1.1', range(7, 24)], // cempMemPoolEntry used/free counters
  ['1.3.6.1.2.1.25.2.3.1', [6]], // hrStorageUsed
  ['1.3.6.1.2.1.99.1.1.1', [4, 7]], // entPhySensorValue, entPhySensorValueTimeStamp
  ['1.3.6.1.4.1.9.9.91.1.1.1.1', [4, 6]], // entSensorValue, entSensorValueTimeStamp
  ['1.3.6.1.4.1.9.9.13.1.2.1', [3]], // ciscoEnvMonVoltageStatusValue
  ['1.3.6.1.4.1.9.9.13.1.3.1', [3]], // ciscoEnvMonTemperatureStatusValue
  ['1.3.6.1.4.1.9.9.23.1.2.1.1', [24]], // cdpCacheLastChange
];
function isVolatile(value: CiscoSnapshotCollectedValue): boolean {
  return VOLATILE_COLUMNS.some(([entry, columns]) => value.oid.startsWith(`${entry}.`) && columns.includes(Number(value.oid.slice(entry.length + 1).split('.')[0])));
}
function csv(value: string): string { return /[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value; }
function compare(left: string, right: string): number { return left.localeCompare(right, 'en'); }
