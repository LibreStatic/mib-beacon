export type PreferenceClassification = 'settings-backed' | 'contextual-only' | 'constrained';

export interface PreferenceCatalogEntry {
  id: string;
  label: string;
  classification: PreferenceClassification;
  owner:
    | 'appearance'
    | 'notifications'
    | 'layout'
    | 'activity'
    | 'resolver'
    | 'language'
    | 'updates'
    | 'query'
    | 'live-mibs'
    | 'tools'
    | 'mib-workspace';
  rationale: string;
  settingsSection?: string;
  /** Storage keys this preference persists; a test fails on any key no entry claims. */
  storageKeys?: readonly string[];
  /** English text of the control in its Settings category; a mounted test looks for it. */
  renderedText?: string;
}

export const PREFERENCE_CATALOG = [
  {
    id: 'appearance.theme-mode',
    storageKeys: ['mibbeacon:theme', 'mibbeacon:theme-light', 'mibbeacon:theme-dark'],
    renderedText: 'Color mode',
    label: 'Color mode and theme selection',
    classification: 'settings-backed',
    owner: 'appearance',
    settingsSection: 'appearance',
    rationale: 'Persistent visual preference used across every workspace.',
  },
  {
    id: 'appearance.density',
    storageKeys: ['mibbeacon:density'],
    renderedText: 'Density',
    label: 'Interface density',
    classification: 'settings-backed',
    owner: 'appearance',
    settingsSection: 'appearance',
    rationale: 'Persistent touch/compact layout preference with app-wide impact.',
  },
  {
    id: 'notifications.trap-rules',
    storageKeys: ['mibbeacon:notifications:trap-rules'],
    renderedText: 'Trap rule notifications',
    label: 'Trap rule notifications',
    classification: 'settings-backed',
    owner: 'notifications',
    settingsSection: 'notifications',
    rationale: 'Requires explicit user opt-in and platform permission visibility.',
  },
  {
    id: 'notifications.watch-alerts',
    storageKeys: ['mibbeacon:notifications:watch-alerts'],
    renderedText: 'Watch alert notifications',
    label: 'Watch alert notifications',
    classification: 'settings-backed',
    owner: 'notifications',
    settingsSection: 'notifications',
    rationale: 'Requires explicit user opt-in and platform permission visibility.',
  },
  {
    id: 'layout.split-panes',
    storageKeys: ['mibbeacon:split:'],
    renderedText: 'Reset split panes',
    label: 'Split pane ratios',
    classification: 'settings-backed',
    owner: 'layout',
    settingsSection: 'layout',
    rationale: 'Persistent layout state must expose a user reset path.',
  },
  {
    id: 'layout.packet-dock',
    storageKeys: ['mibbeacon:window-2:dock:mib-navigation'],
    renderedText: 'Reset packet dock',
    label: 'Packet dock size',
    classification: 'settings-backed',
    owner: 'layout',
    settingsSection: 'layout',
    rationale: 'Persistent dock sizing must expose a user reset path.',
  },
  {
    id: 'activity.packet-retention',
    renderedText: 'Packet capture storage',
    label: 'Packet capture disk retention',
    classification: 'settings-backed',
    owner: 'activity',
    settingsSection: 'activity',
    rationale: 'Persistent disk usage and privacy behavior needs Settings control.',
  },
  {
    id: 'resolver.external-sources',
    renderedText: 'Add source',
    label: 'Resolver external source priority',
    classification: 'settings-backed',
    owner: 'resolver',
    settingsSection: 'sources',
    rationale: 'Controls network access, credentials, and dependency-resolution ordering.',
  },
  {
    id: 'live-mibs.refresh-policy',
    renderedText: 'Refresh strategy',
    label: 'Live MIB refresh policy',
    classification: 'settings-backed',
    owner: 'live-mibs',
    settingsSection: 'liveMibs',
    rationale: 'Persistent polling cadence can affect device load and background behavior.',
  },
  {
    id: 'tools.active-section',
    label: 'Tools active section',
    classification: 'contextual-only',
    owner: 'tools',
    rationale: 'Ephemeral page navigation state; it is not persisted or reused outside Tools.',
  },
  {
    id: 'tools.export-format',
    storageKeys: ['mibbeacon:monitoring-exports:v1'],
    renderedText: 'Default monitoring export format',
    label: 'Monitoring export defaults',
    classification: 'settings-backed',
    owner: 'tools',
    settingsSection: 'tools',
    rationale: 'Export format, cadence, naming, and descriptions affect repeated generated files.',
  },
  {
    id: 'mib-workspace.editor',
    storageKeys: ['mibbeacon:mib-workspace:v1'],
    renderedText: 'Include descriptions in default diff',
    label: 'MIB workspace draft editor behavior',
    classification: 'settings-backed',
    owner: 'mib-workspace',
    settingsSection: 'tools',
    rationale:
      'Autosave, revision retention, diff descriptions, and native size limits affect repeated source editing workflows.',
  },
  {
    id: 'resolver.consent-prompt-response',
    label: 'Per-prompt external access consent response',
    classification: 'constrained',
    owner: 'resolver',
    rationale:
      'Consent is intentionally captured at the disclosure prompt; Settings only exposes revocation.',
  },
  {
    id: 'appearance.motion',
    label: 'Motion',
    classification: 'settings-backed',
    owner: 'appearance',
    settingsSection: 'appearance',
    storageKeys: ['mibbeacon:motion:v1'],
    renderedText: 'Motion',
    rationale: 'Accessibility preference applied to every animated surface.',
  },
  {
    id: 'appearance.pattern-trace-color',
    label: 'Pattern tracer marker color',
    classification: 'settings-backed',
    owner: 'appearance',
    settingsSection: 'appearance',
    storageKeys: ['mibbeacon:pattern-trace-color'],
    renderedText: 'Pattern tracer marker color',
    rationale: 'Persistent marker color used by saved traces.',
  },
  {
    id: 'appearance.theme-catalog',
    label: 'Online theme catalog',
    classification: 'settings-backed',
    owner: 'appearance',
    settingsSection: 'appearance',
    storageKeys: ['mibbeacon:open-vsx-themes-enabled'],
    renderedText: 'Open VSX theme catalog',
    rationale: 'Opts into network access to a third-party registry.',
  },
  {
    id: 'appearance.installed-themes',
    label: 'Imported themes',
    classification: 'settings-backed',
    owner: 'appearance',
    settingsSection: 'appearance',
    storageKeys: ['mibbeacon:installed-themes-v1'],
    renderedText: 'Import VS Code theme',
    rationale: 'Imported themes persist and must be removable.',
  },
  {
    id: 'language.locale',
    label: 'Language',
    classification: 'settings-backed',
    owner: 'language',
    settingsSection: 'language',
    storageKeys: ['mibbeacon:locale:v1'],
    renderedText: 'Language',
    rationale: 'Persistent interface language.',
  },
  {
    id: 'updates.automatic-checks',
    label: 'Automatic update checks',
    classification: 'settings-backed',
    owner: 'updates',
    settingsSection: 'updates',
    renderedText: 'Check for updates automatically',
    rationale: 'Permits background network access; stored by the host.',
  },
  {
    id: 'tools.switch-map',
    label: 'Switch map defaults',
    classification: 'settings-backed',
    owner: 'tools',
    settingsSection: 'tools',
    storageKeys: ['mibbeacon:switch-map:v1'],
    renderedText: 'Include low-confidence rows by default',
    rationale: 'Persistent collection limits and retention.',
  },
  {
    id: 'tools.cisco-snapshot',
    label: 'Cisco snapshot defaults',
    classification: 'settings-backed',
    owner: 'tools',
    settingsSection: 'tools',
    storageKeys: ['mibbeacon:cisco-snapshot:v1'],
    renderedText: 'Show raw OIDs in snapshot detail',
    rationale: 'Persistent collection limits, sections and retention.',
  },
  {
    id: 'tools.graph-range',
    label: 'Graph time range',
    classification: 'contextual-only',
    owner: 'tools',
    storageKeys: ['mibbeacon:graph-range'],
    rationale: 'Chosen on the graph itself and only affects that view.',
  },
  {
    id: 'query.result-limit',
    label: 'Query result limit',
    classification: 'contextual-only',
    owner: 'query',
    storageKeys: ['mibbeacon:query:result-limit'],
    rationale: 'Chosen next to the results it limits.',
  },
  {
    id: 'appearance.palette-recents',
    label: 'Command Palette recents',
    classification: 'contextual-only',
    owner: 'appearance',
    storageKeys: ['mibbeacon:command-palette:recents:v1'],
    rationale: 'Usage history, not a choice.',
  },
] as const satisfies readonly PreferenceCatalogEntry[];

export function settingsBackedPreferenceIds(
  entries: readonly PreferenceCatalogEntry[] = PREFERENCE_CATALOG,
): string[] {
  return entries
    .filter((entry) => entry.classification === 'settings-backed')
    .map((entry) => entry.id)
    .sort();
}

export function assertPreferenceCatalogCoverage(
  entries: readonly PreferenceCatalogEntry[] = PREFERENCE_CATALOG,
): void {
  const ids = new Set<string>();
  for (const entry of entries) {
    if (ids.has(entry.id)) throw new Error(`Duplicate preference catalog id: ${entry.id}`);
    ids.add(entry.id);
    if (!entry.rationale.trim()) throw new Error(`Missing rationale for ${entry.id}`);
    if (entry.classification === 'settings-backed' && !entry.settingsSection) {
      throw new Error(`Settings-backed preference ${entry.id} needs a settingsSection`);
    }
  }
}
