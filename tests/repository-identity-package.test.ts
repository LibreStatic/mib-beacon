import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const root = new URL('../', import.meta.url);

describe('renamed package references', () => {
  it('leaves no import of the old package scope', () => {
    if (!existsSync(new URL('.git', root))) return;
    let matches = '';
    try {
      matches = execFileSync(
        'git',
        ['grep', '-l', ['@omc', '/'].join(''), '--', 'apps', 'packages'],
        {
          cwd: root,
          encoding: 'utf8',
        },
      );
    } catch {
      // git grep exits with 1 when nothing matches.
    }
    expect(matches).toBe('');
  });

  it('typechecks the tests that import the engine types', () => {
    const config = JSON.parse(
      readFileSync(new URL('packages/app/tsconfig.json', root), 'utf8'),
    ) as { files: string[] };
    expect(config.files).toContain('src/unified-workbench.test.ts');
  });
});
