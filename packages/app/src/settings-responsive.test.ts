import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('settings responsive layout', () => {
  it('lets the heading copy shrink beside its status pill on narrow phones', () => {
    const source = readFileSync(
      new URL('./screens/settings/setting-row.tsx', import.meta.url),
      'utf8',
    );

    expect(source).toContain('<View style={styles.headCopy}>');
    expect(source).toMatch(/headCopy:\s*\{[^}]*flexShrink:\s*1[^}]*minWidth:\s*0[^}]*\}/s);
  });
});
