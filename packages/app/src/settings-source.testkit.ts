/* eslint-disable no-restricted-imports -- test-only helper that reads source files */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const screens = fileURLToPath(new URL('./screens/', import.meta.url));
const read = (path: string) => readFileSync(join(screens, path), 'utf8');

/** The Settings screen source: the shell, its shared parts, its model and every category. */
export function settingsSource(): string {
  const sections = readdirSync(join(screens, 'settings/sections'))
    .sort()
    .map((file) => `settings/sections/${file}`);
  return [
    'SettingsScreen.tsx',
    'settings/shared.tsx',
    'settings/model.tsx',
    'settings/category-list.tsx',
    ...sections,
  ]
    .map(read)
    .join('\n');
}
