/* eslint-disable no-restricted-imports -- test-only helper that reads source files */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENGLISH_CATALOG } from './i18n/types';

/** Source with every catalog call replaced by its English message, as the reader sees it. */
export function englishSource(code: string): string {
  const message = (key: string): string | undefined => {
    let node: unknown = ENGLISH_CATALOG;
    for (const part of key.split('.')) node = (node as Record<string, unknown> | undefined)?.[part];
    return typeof node === 'string' ? node : undefined;
  };
  const call = String.raw`(?:tr|translate|translateNow)\(\s*'([\w.-]+)'(?:,\s*\{[^{}]*\})?,?\s*\)`;
  return code
    .replace(new RegExp(String.raw`=\{\s*${call}\s*\}`, 'g'), (all, key: string) => {
      const text = message(key);
      return text === undefined ? all : `="${text}"`;
    })
    .replace(new RegExp(String.raw`>\s*\{\s*${call}\s*\}\s*<`, 'g'), (all, key: string) => {
      const text = message(key);
      return text === undefined ? all : `>${text}<`;
    })
    .replace(new RegExp(call, 'g'), (all, key: string) => {
      const text = message(key);
      return text === undefined ? all : `'${text}'`;
    });
}

const screens = fileURLToPath(new URL('./screens/', import.meta.url));
const read = (path: string) => readFileSync(join(screens, path), 'utf8');

/** The Settings screen source: the shell, its shared parts, its model and every category. */
export function settingsSource(): string {
  const sections = readdirSync(join(screens, 'settings/sections'))
    .sort()
    .map((file) => `settings/sections/${file}`);
  return englishSource(
    [
      'SettingsScreen.tsx',
      'settings/shared.tsx',
      'settings/model.tsx',
      'settings/category-list.tsx',
      ...sections,
    ]
      .map(read)
      .join('\n'),
  );
}
