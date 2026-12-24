import type { SettingsSectionId } from '../../settings-navigation';

export interface SettingsGroup {
  title: 'groupGeneral' | 'groupSnmp' | 'groupData' | 'groupApp';
  sections: readonly SettingsSectionId[];
}

/** Every Settings section belongs to exactly one group; a test enforces it. */
export const SETTINGS_GROUPS: readonly SettingsGroup[] = [
  {
    title: 'groupGeneral',
    sections: ['appearance', 'language', 'notifications', 'layout', 'runtime'],
  },
  { title: 'groupSnmp', sections: ['liveMibs', 'tools', 'sources', 'cache'] },
  { title: 'groupData', sections: ['privacy', 'transfer', 'activity'] },
  { title: 'groupApp', sections: ['updates', 'about'] },
];

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase();

/** True when every word of the query appears in the category's title or keywords. */
export function matchesSettingsQuery(query: string, ...texts: string[]): boolean {
  const haystack = fold(texts.join(' '));
  return fold(query)
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}
