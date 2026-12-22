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
function isVolatile(value: CiscoSnapshotCollectedValue): boolean { return /util|usage|percent|load|cpu|memory|temperature|fan|power|uptime/i.test(`${value.name ?? ''} ${value.oid}`); }
function csv(value: string): string { return /[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value; }
function compare(left: string, right: string): number { return left.localeCompare(right, 'en'); }
