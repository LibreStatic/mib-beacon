import { describe, expect, it } from 'vitest';
import { brokenLinks, obsoleteStatements } from '../dev/verify-docs.mjs';

describe('documentation checks', () => {
  it('reports a relative link whose target is missing', () => {
    const content = '[plan](missing.md) [web](https://example.com) `[code](also-missing.md)`';
    expect(brokenLinks('docs/a.md', content, () => false)).toEqual(['missing.md']);
  });

  it('rejects withdrawn instructions where users read them', () => {
    expect(
      obsoleteStatements('README.md', 'sudo setcap cap_net_bind_service=+ep app'),
    ).toHaveLength(1);
    expect(obsoleteStatements('CONTRIBUTING.md', 'git commit --signoff')).toHaveLength(1);
    expect(obsoleteStatements('README.md', 'Do not use `setcap` here.')).toEqual([]);
  });
});
