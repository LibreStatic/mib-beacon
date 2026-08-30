import type { DiagnosticSectionId } from '@mibbeacon/core/client';

export const REDACTION_CATEGORIES = ['network', 'filesystem', 'identity'] as const;
export const DIAGNOSTIC_SECTION_LABELS: Record<DiagnosticSectionId, string> = {
  system: 'System',
  capabilities: 'Capabilities',
  'settings-redacted': 'Settings (redacted)',
  'database-summary': 'Database summary',
  'runtime-history': 'Runtime history',
  'logs-redacted': 'Logs (redacted)',
};

export function diagnosticSectionLabel(id: DiagnosticSectionId): string {
  return DIAGNOSTIC_SECTION_LABELS[id];
}

export function toggleDiagnosticSection(
  selected: readonly DiagnosticSectionId[],
  id: DiagnosticSectionId,
): DiagnosticSectionId[] {
  return selected.includes(id)
    ? selected.filter((candidate) => candidate !== id)
    : [...selected, id];
}
