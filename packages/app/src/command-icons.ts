import type { IconName } from '@mibbeacon/ui/icon-paths';

/** Commands name their mark with a character; the palette draws the matching line icon. */
const ICONS: Readonly<Record<string, IconName>> = {
  '⌕': 'search',
  '↑': 'import',
  '↧': 'download',
  '⇩': 'download',
  '⤓': 'download',
  '⇧': 'upload',
  '◐': 'theme',
  '＋': 'add',
  '+': 'add',
  '?': 'help',
  '⚑': 'flag',
  '↗': 'link',
  '⚙': 'settings',
  '⌫': 'delete',
  '⇄': 'query',
  '⏻': 'sign-out',
  '⌬': 'browse',
  '⌁': 'tools',
  '▦': 'live',
  '◎': 'agents',
  '✎': 'edit',
  '▶': 'play',
  '■': 'stop',
  '×': 'close',
  '✕': 'close',
  '↻': 'refresh',
  '⟳': 'refresh',
  '⧉': 'copy',
};

export function commandIcon(glyph: string): IconName {
  return ICONS[glyph] ?? 'chevron-right';
}
