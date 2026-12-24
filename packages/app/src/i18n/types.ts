import { appliance, type ApplianceMessages } from './locales/appliance';
import { startup, type StartupMessages } from './locales/startup';
import { snmp, type SnmpMessages } from './locales/snmp';
import { mibs, type MibsMessages } from './locales/mibs';
import { resolverUiEn, type ResolverUiMessages } from './locales/resolver-ui';
import { settingsUiEn, type SettingsUiMessages } from './locales/settings-ui';
import { trapsUiEn, type TrapsUiMessages } from './locales/traps-ui';
import { queryUiEn, type QueryUiMessages } from './locales/query-ui';
import { agentsUiEn, type AgentsUiMessages } from './locales/agents-ui';
import { toolsUiEn, type ToolsUiMessages } from './locales/tools-ui';
import { settingsPagesEn, type SettingsPagesMessages } from './locales/settings-pages-ui';
import { automationUiEn, type AutomationUiMessages } from './locales/automation-ui';
import { sourcesUiEn, type SourcesUiMessages } from './locales/sources-ui';
import { mibWorkspaceUiEn, type MibWorkspaceUiMessages } from './locales/mib-workspace-ui';
import { shellUiEn, type ShellUiMessages } from './locales/shell-ui';

import { toolScreensUiEn, type ToolScreensUiMessages } from './locales/tool-screens-ui';

import { liveMibsUiEn, type LiveMibsUiMessages } from './locales/live-mibs-ui';

import { mibEditorUiEn, type MibEditorUiMessages } from './locales/mib-editor-ui';

import { toolExportsUiEn, type ToolExportsUiMessages } from './locales/tool-exports-ui';

export interface MessageCatalog {
  appliance: ApplianceMessages;
  startup: StartupMessages;
  resolverUi: ResolverUiMessages;
  settingsUi: SettingsUiMessages;
  settingsPages: SettingsPagesMessages;
  automationUi: AutomationUiMessages;
  sourcesUi: SourcesUiMessages;
  trapsUi: TrapsUiMessages;
  queryUi: QueryUiMessages;
  agentsUi: AgentsUiMessages;
  toolsUi: ToolsUiMessages;
  mibWorkspaceUi: MibWorkspaceUiMessages;
  shellUi: ShellUiMessages;
  toolScreens: ToolScreensUiMessages;
  liveMibs: LiveMibsUiMessages;
  mibEditor: MibEditorUiMessages;
  toolExports: ToolExportsUiMessages;
  snmp: SnmpMessages;
  mibs: MibsMessages;
  common: {
    greeting: string;
    item_one: string;
    item_other: string;
    item_zero: string;
    item_two: string;
    item_few: string;
    item_many: string;
    escapedValue: string;
  };
  settings: {
    language: string;
    system: string;
    languageDescription: string;
    languageReady: string;
    languageLoading: string;
    layoutDirectionRestartRequired: string;
    layoutDirectionRestartAction: string;
    layoutDirectionRestartTitle: string;
    layoutDirectionRestartDescription: string;
    layoutDirectionRestartError: string;
  };
  diagnostics: {
    title: string;
    noUpload: string;
    description: string;
    preview: string;
    create: string;
    download: string;
    discard: string;
    copyTemplate: string;
    shareTemplate: string;
    openGuide: string;
    publicWarning: string;
    include: string;
    inspect: string;
    identifiers: string;
    preserve: string;
    redact: string;
    network: string;
    filesystem: string;
    identity: string;
    secret: string;
    command: string;
    redactions: string;
    note: string;
    noPreview: string;
    previousPage: string;
    nextPage: string;
    queued: string;
    updating: string;
    previewReady: string;
    zipReady: string;
    retention: string;
    uncertain: string;
    copied: string;
    shareUnavailable: string;
    sectionSystem: string;
    sectionCapabilities: string;
    sectionSettings: string;
    sectionDatabase: string;
    sectionRuntime: string;
    sectionLogs: string;
  };
  monitoring: {
    title: string;
    description: string;
    includeDescriptions: string;
    exportName: string;
    interval: string;
    labels: string;
    invalidLabels: string;
    oid: string;
    add: string;
    import: string;
    notFound: string;
    unsupported: string;
    selected: string;
    empty: string;
    remove: string;
    clear: string;
    override: string;
    typeAuto: string;
    scale: string;
    help: string;
    lookups: string;
    preview: string;
    validate: string;
    save: string;
    render: string;
    download: string;
    delete: string;
    unsaved: string;
    acknowledge: string;
    ready: string;
    working: string;
    revision: string;
    saved: string;
    shareUnavailable: string;
  };
}

export const ENGLISH_CATALOG: MessageCatalog = {
  toolExports: toolExportsUiEn,
  mibEditor: mibEditorUiEn,
  liveMibs: liveMibsUiEn,
  toolScreens: toolScreensUiEn,
  appliance: appliance.en,
  startup: startup.en,
  resolverUi: resolverUiEn,
  settingsUi: settingsUiEn,
  settingsPages: settingsPagesEn,
  automationUi: automationUiEn,
  sourcesUi: sourcesUiEn,
  trapsUi: trapsUiEn,
  queryUi: queryUiEn,
  agentsUi: agentsUiEn,
  toolsUi: toolsUiEn,
  mibWorkspaceUi: mibWorkspaceUiEn,
  shellUi: shellUiEn,
  snmp: snmp.en,
  mibs: mibs.en,
  common: {
    greeting: 'Hello, {{name}}!',
    item_one: '{{count}} item',
    item_other: '{{count}} items',
    item_zero: 'No items',
    item_two: '{{count}} items',
    item_few: '{{count}} items',
    item_many: '{{count}} items',
    escapedValue: 'Value: {{value}}',
  },
  settings: {
    language: 'Language & region',
    system: 'System default',
    languageDescription:
      'Choose an app language. System mode follows the host locale. Native right-to-left direction changes require a confirmed restart.',
    languageReady: 'Language preference saved and layout direction applied.',
    languageLoading: 'Loading saved language preference…',
    layoutDirectionRestartRequired:
      'The language is saved, but its layout direction needs an app restart before it is applied.',
    layoutDirectionRestartAction: 'Restart and apply direction',
    layoutDirectionRestartTitle: 'Restart MIB Beacon?',
    layoutDirectionRestartDescription:
      'The app will restart now to apply the selected language direction. Unsaved drafts may be lost.',
    layoutDirectionRestartError: 'MIB Beacon could not restart automatically.',
  },
  diagnostics: {
    title: 'Local diagnostics',
    noUpload: 'NO AUTO-UPLOAD',
    description:
      'Preview and review redacted files before creating a local ZIP. MIB Beacon never sends this bundle automatically.',
    preview: 'Preview bundle',
    create: 'Create local ZIP',
    download: 'Download / share',
    discard: 'Delete ZIP',
    copyTemplate: 'Copy issue template',
    shareTemplate: 'Share issue template',
    openGuide: 'Open issue guide',
    publicWarning:
      'GitHub issues and their attachments are public. Review every file before attaching it.',
    include: 'Include files',
    inspect: 'Inspect redacted content',
    identifiers: 'Optional identifier preservation (secrets are always redacted)',
    preserve: 'Preserve',
    redact: 'Redact',
    network: 'network',
    filesystem: 'filesystem',
    identity: 'identity',
    secret: 'secrets',
    command: 'commands',
    redactions: 'Redactions',
    note: 'Optional note (redacted before export)',
    noPreview: 'No preview yet. Preview the bundle to inspect every output file.',
    previousPage: 'Previous page',
    nextPage: 'Next page',
    queued: 'Queued',
    updating: 'Working…',
    previewReady: 'Preview ready. Create the ZIP to export exactly this content.',
    zipReady: 'ZIP ready locally',
    retention:
      'The engine keeps its copy until you delete it or close this panel, and never longer than 24 hours.',
    uncertain: 'The bundle was not regenerated. Retry download or share with the existing ZIP.',
    copied: 'Issue template copied.',
    shareUnavailable: 'File sharing is unavailable on this host.',
    sectionSystem: 'System',
    sectionCapabilities: 'Capabilities',
    sectionSettings: 'Settings (redacted)',
    sectionDatabase: 'Database summary',
    sectionRuntime: 'Runtime history',
    sectionLogs: 'Logs (redacted)',
  },
  monitoring: {
    title: 'Monitoring exports',
    description:
      'Generate Prometheus generator input or Zabbix YAML from loaded MIB metadata. Credentials and target addresses never belong in the export.',
    includeDescriptions: 'Include descriptions',
    exportName: 'Export name',
    interval: 'Polling seconds (5–86400)',
    labels: 'Static labels (key=value, comma separated)',
    invalidLabels: 'Invalid labels',
    oid: 'OID or name of a loaded object',
    add: 'Add object',
    import: 'Import / resolve MIB',
    notFound: 'No loaded MIB object matches. Import or resolve a MIB first.',
    unsupported: 'Only scalars, columns, tables and rows can be exported.',
    selected: 'Selected objects',
    empty: 'Nothing selected yet. Add an object by OID or name.',
    remove: 'Remove',
    clear: 'Clear selection',
    override: 'Override',
    typeAuto: 'Type from MIB',
    scale: 'Scale factor',
    help: 'Help text',
    lookups: 'Label table rows with',
    preview: 'Preview files',
    validate: 'Validate',
    save: 'Save confirmed draft',
    render: 'Render files',
    download: 'Download / share',
    delete: 'Delete draft',
    unsaved: 'Unsaved changes: rendering is disabled until the draft is saved.',
    acknowledge: 'I acknowledge export warnings',
    ready: 'Ready',
    working: 'Working…',
    revision: 'Revision',
    saved: 'Saved confirmed drafts',
    shareUnavailable: 'File sharing is unavailable on this host.',
  },
};

type LeafKeys<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${Prefix}${K}` : LeafKeys<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

export type MessageKey = LeafKeys<MessageCatalog>;

/** Base of a plural key family (`x_one`, `x_other`, ...); translate it with `count`. */
export type PluralKey = MessageKey extends infer K
  ? K extends `${infer Base}_other`
    ? Base
    : never
  : never;

export type TranslationKey = MessageKey | PluralKey;

export type SupportedLocale = 'en' | 'es' | 'pt' | 'fr' | 'ar';
export type PseudoLocale = 'en-XA' | 'ar-XB';
export type RuntimeLocale = SupportedLocale | PseudoLocale;

export interface LocalePreference {
  mode: 'system' | 'explicit';
  locale?: SupportedLocale;
}
