import type { ModuleInfo, ModuleView } from '@mibbeacon/core/client';

export type ModuleDiagnostic = NonNullable<ModuleView['diagnostics']>[number];
export const SEVERITY_ORDER = ['error', 'warning', 'recovered', 'info'] as const;

export function groupDiagnostics(diagnostics: readonly ModuleDiagnostic[]) {
  return SEVERITY_ORDER.map((severity) => ({
    severity,
    items: diagnostics.filter((diagnostic) => diagnostic.severity === severity),
  })).filter((group) => group.items.length > 0);
}

/** Plain-text report for bug reports; deliberately unlocalized. */
export function formatDiagnostics(
  module: ModuleInfo,
  diagnostics: readonly ModuleDiagnostic[],
): string {
  const header = [
    `Module: ${module.name}`,
    ...(module.revision ? [`Revision: ${module.revision}`] : []),
    ...(module.organization ? [`Organization: ${module.organization}`] : []),
    `Status: ${module.parseStatus ?? 'ok'}`,
  ];
  const lines = groupDiagnostics(diagnostics).flatMap(({ severity, items }) =>
    items.map(
      (item) => `[${severity}]${item.line ? ` line ${item.line}:` : ''} ${item.message}`,
    ),
  );
  return [...header, ...lines].join('\n');
}
