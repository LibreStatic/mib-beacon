export type PreferenceClassification = 'settings-backed' | 'contextual-only' | 'constrained';

export interface PreferenceCatalogEntry {
  id: string;
  name: string;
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
    name: 'Color mode and theme selection',
    classification: 'settings-backed',
    owner: 'appearance',
    settingsSection: 'appearance',
    rationale: 'Persistent visual preference used across every workspace.',
  },
  {
    id: 'appearance.density',
    storageKeys: ['mibbeacon:density'],
    renderedText: 'Density',
    name: 'Interface density',
    classification: 'settings-backed',
    owner: 'appearance',
    settingsSection: 'appearance',
    rationale: 'Persistent touch/compact layout preference with app-wide impact.',
  },
  {
    id: 'notifications.trap-rules',
    storageKeys: ['mibbeacon:notifications:trap-rules'],
    renderedText: 'Trap rule notifications',
    name: 'Trap rule notifications',
    classification: 'settings-backed',
    owner: 'notifications',
    settingsSection: 'notifications',
    rationale: 'Requires explicit user opt-in and platform permission visibility.',
  },
  {
    id: 'notifications.watch-alerts',
    storageKeys: ['mibbeacon:notifications:watch-alerts'],
    renderedText: 'Watch alert notifications',
    name: 'Watch alert notifications',
    classification: 'settings-backed',
    owner: 'notifications',
    settingsSection: 'notifications',
    rationale: 'Requires explicit user opt-in and platform permission visibility.',
  },
  {
    id: 'layout.split-panes',
    storageKeys: ['mibbeacon:split:'],
    renderedText: 'Reset split panes',
    name: 'Split pane ratios',
    classification: 'settings-backed',
    owner: 'layout',
    settingsSection: 'layout',
    rationale: 'Persistent layout state must expose a user reset path.',
  },
  {
    id: 'layout.packet-dock',
    storageKeys: ['mibbeacon:window-2:dock:mib-navigation'],
    renderedText: 'Reset packet dock',
    name: 'Packet dock size',
    classification: 'settings-backed',
    owner: 'layout',
    settingsSection: 'layout',
    rationale: 'Persistent dock sizing must expose a user reset path.',
  },
  {
    id: 'layout.packet-console-placement',
    storageKeys: ['mibbeacon:packet-console-placement'],
    renderedText: 'Packet console in low windows',
    name: 'Packet console placement',
    classification: 'settings-backed',
    owner: 'layout',
    settingsSection: 'layout',
    rationale: 'Wide tables may need the full page width that a side console takes.',
  },
  {
    id: 'activity.packet-retention',
    renderedText: 'Packet capture storage',
    name: 'Packet capture disk retention',
    classification: 'settings-backed',
    owner: 'activity',
    settingsSection: 'activity',
    rationale: 'Persistent disk usage and privacy behavior needs Settings control.',
  },
  {
    id: 'resolver.external-sources',
    renderedText: 'Add source',
    name: 'Resolver external source priority',
    classification: 'settings-backed',
    owner: 'resolver',
    settingsSection: 'sources',
    rationale: 'Controls network access, credentials, and dependency-resolution ordering.',
  },
  {
    id: 'live-mibs.refresh-policy',
    renderedText: 'Refresh strategy',
    name: 'Live MIB refresh policy',
    classification: 'settings-backed',
    owner: 'live-mibs',
    settingsSection: 'liveMibs',
    rationale: 'Persistent polling cadence can affect device load and background behavior.',
  },
  {
    id: 'tools.active-section',
    name: 'Tools active section',
    classification: 'contextual-only',
    owner: 'tools',
    rationale: 'Ephemeral page navigation state; it is not persisted or reused outside Tools.',
  },
  {
    id: 'tools.export-format',
    storageKeys: ['mibbeacon:monitoring-exports:v1'],
    renderedText: 'Default monitoring export format',
    name: 'Monitoring export defaults',
    classification: 'settings-backed',
    owner: 'tools',
    settingsSection: 'tools',
    rationale: 'Export format, cadence, naming, and descriptions affect repeated generated files.',
  },
  {
    id: 'mib-workspace.editor',
    storageKeys: ['mibbeacon:mib-workspace:v1'],
    renderedText: 'Include descriptions in default diff',
    name: 'MIB workspace draft editor behavior',
    classification: 'settings-backed',
    owner: 'mib-workspace',
    settingsSection: 'tools',
    rationale:
      'Autosave, revision retention, diff descriptions, and native size limits affect repeated source editing workflows.',
  },
  {
    id: 'resolver.consent-prompt-response',
    name: 'Per-prompt external access consent response',
    classification: 'constrained',
    owner: 'resolver',
    rationale:
      'Consent is intentionally captured at the disclosure prompt; Settings only exposes revocation.',
  },
  {
    id: 'appearance.motion',
    name: 'Motion',
    classification: 'settings-backed',
    owner: 'appearance',
    settingsSection: 'appearance',
    storageKeys: ['mibbeacon:motion:v1'],
    renderedText: 'Motion',
    rationale: 'Accessibility preference applied to every animated surface.',
  },
  {
    id: 'appearance.pattern-trace-color',
    name: 'Pattern tracer marker color',
    classification: 'settings-backed',
    owner: 'appearance',
    settingsSection: 'appearance',
    storageKeys: ['mibbeacon:pattern-trace-color'],
    renderedText: 'Pattern tracer marker color',
    rationale: 'Persistent marker color used by saved traces.',
  },
  {
    id: 'appearance.theme-catalog',
    name: 'Online theme catalog',
    classification: 'settings-backed',
    owner: 'appearance',
    settingsSection: 'appearance',
    storageKeys: ['mibbeacon:open-vsx-themes-enabled'],
    renderedText: 'Open VSX theme catalog',
    rationale: 'Opts into network access to a third-party registry.',
  },
  {
    id: 'appearance.installed-themes',
    name: 'Imported themes',
    classification: 'settings-backed',
    owner: 'appearance',
    settingsSection: 'appearance',
    storageKeys: ['mibbeacon:installed-themes-v1'],
    renderedText: 'Import VS Code theme',
    rationale: 'Imported themes persist and must be removable.',
  },
  {
    id: 'language.locale',
    name: 'Language',
    classification: 'settings-backed',
    owner: 'language',
    settingsSection: 'language',
    storageKeys: ['mibbeacon:locale:v1'],
    renderedText: 'Language',
    rationale: 'Persistent interface language.',
  },
  {
    id: 'updates.automatic-checks',
    name: 'Automatic update checks',
    classification: 'settings-backed',
    owner: 'updates',
    settingsSection: 'updates',
    renderedText: 'Check for updates automatically',
    rationale: 'Permits background network access; stored by the host.',
  },
  {
    id: 'tools.switch-map',
    name: 'Switch map defaults',
    classification: 'settings-backed',
    owner: 'tools',
    settingsSection: 'tools',
    storageKeys: ['mibbeacon:switch-map:v1'],
    renderedText: 'Include low-confidence rows by default',
    rationale: 'Persistent collection limits and retention.',
  },
  {
    id: 'tools.cisco-snapshot',
    name: 'Cisco snapshot defaults',
    classification: 'settings-backed',
    owner: 'tools',
    settingsSection: 'tools',
    storageKeys: ['mibbeacon:cisco-snapshot:v1'],
    renderedText: 'Show raw OIDs in snapshot detail',
    rationale: 'Persistent collection limits, sections and retention.',
  },
  {
    id: 'tools.graph-range',
    name: 'Graph time range',
    classification: 'settings-backed',
    owner: 'tools',
    settingsSection: 'tools',
    renderedText: 'Default graph time range',
    storageKeys: ['mibbeacon:graph-range'],
    rationale: 'Range graphs open with; the chart control changes the same preference.',
  },
  {
    id: 'query.result-limit',
    name: 'Query result limit',
    classification: 'contextual-only',
    owner: 'query',
    storageKeys: ['mibbeacon:query:result-limit'],
    rationale: 'Chosen next to the results it limits.',
  },
  {
    id: 'appearance.palette-recents',
    name: 'Command Palette recents',
    classification: 'contextual-only',
    owner: 'appearance',
    storageKeys: ['mibbeacon:command-palette:recents:v1'],
    rationale: 'Usage history, not a choice.',
  },
  {
    id: 'language.audit-pseudo-locale',
    name: 'Pseudo-locale audit mode',
    classification: 'contextual-only',
    owner: 'language',
    storageKeys: ['mibbeacon:i18n-audit'],
    rationale: 'Developer aid for layout audits; read only and deliberately not offered to users.',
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
