import { inlineEnglish } from './i18n/english-source.test-helper';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { routeForTab, tabFromUrl } from './routes';
import { KEYBOARD_ACTION_IDS } from './keyboard-action-catalog';

const screen = inlineEnglish(
  readFileSync(new URL('./screens/MibWorkspaceScreen.tsx', import.meta.url), 'utf8'),
);

describe('MIB workspace UI contract', () => {
  it('has a reachable route on every navigation layout', () => {
    expect(routeForTab('mibs')).toBe('#/mibs');
    expect(tabFromUrl('https://localhost/#/mibs')).toBe('mibs');
    expect(screen).toContain('<MibSourceEditor');
  });

  it('keeps prerequisites actionable and exposes the complete keyboard workflow', () => {
    for (const phrase of [
      'New blank document',
      'Upload MIB',
      'Create from pasted source',
      'Clone loaded module',
      'Validate draft',
      'Compare with active',
      'Activate',
      'Export',
      'Server revision history',
    ])
      expect(screen).toContain(phrase);
    for (const id of KEYBOARD_ACTION_IDS.mibWorkspace) expect(screen).toContain(`'${id}'`);
  });
});

// The mounted check needs a DOM, and type checking accepts a component that returns early.
it('mounts the CodeMirror host, left to right', () => {
  const source = readFileSync(
    new URL('./mib-workspace/CodeMirrorSource.tsx', import.meta.url),
    'utf8',
  );
  expect(source).toMatch(/^ {2}return createElement\('div', \{ ref: host, dir: 'ltr'/m);
  expect(source).not.toMatch(/^ *return;/m);
});
