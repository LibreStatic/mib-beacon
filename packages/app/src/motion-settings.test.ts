import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '../../..');
const settings = readFileSync(join(root, 'packages/app/src/screens/SettingsScreen.tsx'), 'utf8');
const catalog = readFileSync(join(root, 'packages/app/src/keyboard-action-catalog.ts'), 'utf8');

describe('motion settings contracts', () => {
  it('exposes a persisted System/Reduce/Full choice and effective state', () => {
    expect(settings).toContain("['system', 'reduce', 'full']");
    expect(settings).toContain('setMotionPreference(value)');
    expect(settings).toContain('motionResolution');
    expect(settings).toContain('motionSystemReducedMotion');
  });

  it('keeps motion preferences discoverable through the global action catalog', () => {
    expect(catalog).toContain("'settings:show-motion'");
    expect(settings).toContain("'settings:show-motion'");
    expect(settings).toContain('Preferences: Motion');
  });
});
