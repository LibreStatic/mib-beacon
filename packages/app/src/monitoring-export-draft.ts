import type {
  MonitoringExportDraft,
  MonitoringExportFormat,
} from '@mibbeacon/core/client';

export type ExportSelection = MonitoringExportDraft['selectedNodes'][number];

export function versionFor(format: MonitoringExportFormat): MonitoringExportDraft['version'] {
  return format === 'prometheus' ? '0.30.1' : '7.4';
}

/** Appends new objects, keeping the existing entry (and its overrides) for repeats. */
export function addSelections(
  selection: readonly ExportSelection[],
  nodes: readonly ExportSelection['node'][],
): ExportSelection[] {
  const seen = new Set(selection.map(({ node }) => node.oid));
  const added = nodes.filter((node) => !seen.has(node.oid) && Boolean(seen.add(node.oid)));
  return [
    ...selection,
    ...added.map((node) => ({
      node,
      walk: node.kind === 'column' || node.kind === 'table',
    })),
  ];
}

const sameIndexes = (a?: string[], b?: string[]) => Boolean(a?.length) && a!.join() === b?.join();

/** Columns that can name the rows of at least one other selected column. */
export function lookupCandidates(selection: readonly ExportSelection[]): ExportSelection[] {
  const columns = selection.filter(({ node }) => node.kind === 'column' && node.indexes?.length);
  return columns.filter((candidate) =>
    columns.some(
      (other) => other !== candidate && sameIndexes(other.node.indexes, candidate.node.indexes),
    ),
  );
}

export function lookupsFor(
  selection: readonly ExportSelection[],
  targets: readonly string[],
): { source: string; target: string }[] {
  return targets.flatMap((target) => {
    const column = selection.find(({ node }) => node.oid === target && node.kind === 'column');
    if (!column) return [];
    return selection
      .filter(
        ({ node }) =>
          node.kind === 'column' &&
          node.oid !== target &&
          sameIndexes(node.indexes, column.node.indexes),
      )
      .map(({ node }) => ({ source: node.oid, target }));
  });
}

/** "site=lab, role=edge" to a label map; entries without a value are rejected by name. */
export function parseLabels(text: string): {
  labels: Record<string, string>;
  invalid: string[];
} {
  const labels: Record<string, string> = {};
  const invalid: string[] = [];
  for (const entry of text.split(/[,\n]/).map((part) => part.trim())) {
    if (!entry) continue;
    const [key = '', ...rest] = entry.split('=');
    const value = rest.join('=').trim();
    if (!key.trim() || !value) invalid.push(entry);
    else labels[key.trim()] = value;
  }
  return { labels, invalid };
}

export function formatLabels(labels: Record<string, string> | undefined): string {
  return Object.entries(labels ?? {})
    .map(([key, value]) => `${key}=${value}`)
    .join(', ');
}

export function withOverride(
  selection: ExportSelection,
  patch: { type?: string; scale?: string; help?: string },
): ExportSelection {
  const current = selection.override ?? {};
  const next = { ...current };
  if (patch.type !== undefined) {
    if (patch.type) next.type = patch.type as NonNullable<typeof next.type>;
    else delete next.type;
  }
  if (patch.scale !== undefined) {
    if (patch.scale.trim()) next.scale = Number(patch.scale);
    else delete next.scale;
  }
  if (patch.help !== undefined) {
    if (patch.help) next.help = patch.help;
    else delete next.help;
  }
  const { override: _previous, ...rest } = selection;
  return Object.keys(next).length ? { ...rest, override: next } : rest;
}
