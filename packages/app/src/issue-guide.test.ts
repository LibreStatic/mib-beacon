import { describe, expect, it } from 'vitest';
import { createIssueTemplate, GITHUB_BUG_REPORT_URL, issueGuideUrl } from './issue-guide';

describe('issue guide', () => {
  it('creates a short manual-attachment template without embedding bundle contents', () => {
    const template = createIssueTemplate({
      engineVersion: '0.6.0',
      host: 'desktop-embedded',
      platform: 'node',
      bundleFileName: 'mib-beacon-diagnostics-1.zip',
      bundleSha256: 'abc123',
    });
    expect(template).toContain('mib-beacon-diagnostics-1.zip (SHA-256: abc123)');
    expect(template).toContain('Attach the file manually');
    expect(template).not.toContain('issues/new?');
    expect(template).toContain('private MIB');
  });

  it('uses the canonical repository issue URL only after user action', () => {
    expect(issueGuideUrl()).toBe(GITHUB_BUG_REPORT_URL);
    expect(new URL(issueGuideUrl()).hostname).toBe('github.com');
  });
});
