import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function read(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
}

describe('GitHub workflow package manager setup', () => {
  it('lets pnpm/action-setup use the packageManager version', () => {
    for (const path of ['.github/workflows/ci.yml', '.github/workflows/release.yml']) {
      const workflow = read(path);
      expect(workflow, path).toContain('pnpm/action-setup@');
      expect(workflow, path).not.toMatch(
        /pnpm\/action-setup@[^\n]*\n\s+with:\s*(?:\{\s*)?version:/,
      );
    }
  });

  it('pins every action to a full commit SHA', () => {
    for (const path of ['.github/workflows/ci.yml', '.github/workflows/release.yml']) {
      const uses = read(path).match(/uses: .+/g) ?? [];
      expect(uses.length, path).toBeGreaterThan(0);
      for (const line of uses) expect(line, path).toMatch(/^uses: [\w./-]+@[0-9a-f]{40} # v\d+$/);
    }
  });

  it('gives only the publish job write access', () => {
    const workflow = read('.github/workflows/release.yml');
    expect(workflow).toContain('permissions:\n  contents: read');
    expect(workflow.match(/contents: write/g)).toHaveLength(1);
    expect(workflow.indexOf('contents: write')).toBeGreaterThan(workflow.indexOf('\n  publish:'));
  });
});
