export const GITHUB_BUG_REPORT_URL = 'https://github.com/LibreStatic/mib-beacon/issues/new?template=bug_report.yml';

export interface IssueGuideContext {
  engineVersion: string;
  host: string;
  platform: string;
  bundleFileName?: string;
  bundleSha256?: string;
}

/** Creates copyable issue text; bundle contents are never embedded in a URL. */
export function createIssueTemplate(context: IssueGuideContext): string {
  const bundle = context.bundleFileName
    ? `${context.bundleFileName}${context.bundleSha256 ? ` (SHA-256: ${context.bundleSha256})` : ''}`
    : '[attach the reviewed diagnostic bundle manually]';
  return [
    '## Environment',
    `- MIB Beacon: ${context.engineVersion}`,
    `- Runtime: ${context.platform} / ${context.host}`,
    '',
    '## Reproduction',
    '1. Describe the smallest reproducible steps.',
    '2. Include the expected and actual result.',
    '',
    '## Diagnostic bundle',
    `- Bundle: ${bundle}`,
    '- Review the bundle before attaching it. Remove credentials, private MIB content, and sensitive packet data.',
    '- Attach the file manually in GitHub; it is intentionally not encoded into this link.',
    '',
    '## Notes',
    '[Add any extra context here.]',
  ].join('\n');
}

export function issueGuideUrl(): string {
  return GITHUB_BUG_REPORT_URL;
}
