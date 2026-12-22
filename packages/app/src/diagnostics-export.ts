import type { DiagnosticSectionId, DiagnosticsPreview } from '@mibbeacon/core/client';
import type { IssueGuideContext } from './issue-guide';
import type { MessageKey } from './i18n/types';

/** Characters rendered at once by the content viewer; long files are paged, never cut. */
export const DIAGNOSTIC_PAGE_SIZE = 8_000;

export const DIAGNOSTIC_SECTION_MESSAGES: Record<DiagnosticSectionId, MessageKey> = {
  system: 'diagnostics.sectionSystem',
  capabilities: 'diagnostics.sectionCapabilities',
  'settings-redacted': 'diagnostics.sectionSettings',
  'database-summary': 'diagnostics.sectionDatabase',
  'runtime-history': 'diagnostics.sectionRuntime',
  'logs-redacted': 'diagnostics.sectionLogs',
};

export function contentPages(content: string, size = DIAGNOSTIC_PAGE_SIZE): string[] {
  const pages: string[] = [];
  for (let start = 0; start < content.length; start += size)
    pages.push(content.slice(start, start + size));
  return pages.length ? pages : [''];
}

/** Runtime identification for the issue template, read from the previewed system file. */
export function issueContext(
  preview: DiagnosticsPreview | null,
  fallback: Pick<IssueGuideContext, 'engineVersion' | 'host' | 'platform'>,
): Pick<IssueGuideContext, 'engineVersion' | 'host' | 'platform'> {
  const content = preview?.sections.find(({ id }) => id === 'system')?.content;
  if (!content) return fallback;
  try {
    const system = JSON.parse(content) as Partial<IssueGuideContext>;
    return {
      engineVersion: system.engineVersion ?? fallback.engineVersion,
      host: system.host ?? fallback.host,
      platform: system.platform ?? fallback.platform,
    };
  } catch {
    return fallback;
  }
}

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
