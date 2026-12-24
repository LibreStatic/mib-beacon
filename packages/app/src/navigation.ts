import type { IconName } from '@mibbeacon/ui/icon-paths';
import type { ResponsiveMode } from './responsive-layout';
import { translateNow } from './i18n/runtime';
import type { Tab } from './store';

export interface NavigationTab {
  key: Tab;
  glyph: string;
  icon: IconName;
  label: string;
  description?: string;
}

export interface CompactNavigationItem {
  key: Tab | 'more';
  glyph: string;
  icon: IconName;
  label: string;
}

export const BROWSE_TITLE = 'Browse';

const GLYPHS: Record<Tab, string> = {
  browse: '⌬',
  query: '⇄',
  traps: '⚑',
  tools: '⌁',
  liveMibs: '▦',
  agents: '◎',
  settings: '⚙',
  mibs: '✎',
};

const ICONS: Record<Tab, IconName> = {
  browse: 'browse',
  query: 'query',
  traps: 'flag',
  tools: 'tools',
  liveMibs: 'live',
  agents: 'agents',
  settings: 'settings',
  mibs: 'edit',
};

const NAME_KEYS = {
  browse: 'browse',
  query: 'query',
  traps: 'traps',
  tools: 'tools',
  liveMibs: 'liveMibs',
  agents: 'agents',
  settings: 'settings',
  mibs: 'mibWorkspace',
} as const satisfies Record<Tab, string>;

// Labels are resolved on each call: the language can change at runtime.
function workbenchTab(key: Tab): NavigationTab {
  return {
    key,
    glyph: GLYPHS[key],
    icon: ICONS[key],
    label: translateNow(`shellUi.nav.${NAME_KEYS[key]}`),
  };
}

function overflowTab(key: 'liveMibs' | 'agents' | 'settings' | 'mibs'): NavigationTab {
  return {
    ...workbenchTab(key),
    description: translateNow(`shellUi.nav.${NAME_KEYS[key]}Description`),
  };
}

const COMPACT_OVERFLOW_TABS = ['liveMibs', 'agents', 'settings', 'mibs'] as const;

const compactTabs = (): NavigationTab[] => [
  workbenchTab('browse'),
  overflowTab('liveMibs'),
  workbenchTab('query'),
  overflowTab('agents'),
  workbenchTab('traps'),
  workbenchTab('tools'),
  overflowTab('settings'),
  overflowTab('mibs'),
];

const WORKBENCH_ORDER: readonly Tab[] = [
  'browse',
  'mibs',
  'liveMibs',
  'query',
  'agents',
  'traps',
  'tools',
  'settings',
];

export function getNavigationTabs(mode: ResponsiveMode): NavigationTab[] {
  return mode === 'compact' ? compactTabs() : WORKBENCH_ORDER.map(workbenchTab);
}

export function getCompactBottomNavigationItems(): CompactNavigationItem[] {
  return [
    ...(['browse', 'query', 'traps', 'tools'] as const).map(workbenchTab),
    { key: 'more', glyph: '⋯', icon: 'more', label: translateNow('shellUi.nav.more') },
  ];
}

export function getCompactOverflowTabs(): NavigationTab[] {
  return COMPACT_OVERFLOW_TABS.map(overflowTab);
}

export function isCompactOverflowTab(tab: Tab): boolean {
  return (COMPACT_OVERFLOW_TABS as readonly Tab[]).includes(tab);
}
