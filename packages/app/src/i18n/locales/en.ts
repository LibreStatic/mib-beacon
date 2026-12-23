import { settingsPagesEn } from './settings-pages-ui';
import { automationUiEn } from './automation-ui';
import { sourcesUiEn } from './sources-ui';
import type { MessageCatalog } from '../types';
import { appliance } from './appliance';
import { startup } from './startup';
import { snmp } from './snmp';
import { resolverUiEn } from './resolver-ui';
import { settingsUiEn } from './settings-ui';
import { trapsUiEn } from './traps-ui';
import { queryUiEn } from './query-ui';
import { agentsUiEn } from './agents-ui';
import { toolsUiEn } from './tools-ui';
import { mibWorkspaceUiEn } from './mib-workspace-ui';
import { shellUiEn } from './shell-ui';
import { mibs } from './mibs';

import { toolScreensUiEn } from './tool-screens-ui';
import { liveMibsUiEn } from './live-mibs-ui';
import { mibEditorUiEn } from './mib-editor-ui';
import { toolExportsUiEn } from './tool-exports-ui';
const catalog: MessageCatalog = {
  toolExports: toolExportsUiEn,
  mibEditor: mibEditorUiEn,
  liveMibs: liveMibsUiEn,
  toolScreens: toolScreensUiEn,
  appliance: appliance.en,
  startup: startup.en,
  snmp: snmp.en,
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
  mibs: mibs.en,
  diagnostics: {
    title: 'Local diagnostics',
    noUpload: 'NO AUTO-UPLOAD',
    description: 'Preview and review redacted files before creating a local ZIP. MIB Beacon never sends this bundle automatically.',
    preview: 'Preview bundle',
    create: 'Create local ZIP',
    download: 'Download / share',
    discard: 'Delete ZIP',
    copyTemplate: 'Copy issue template',
    shareTemplate: 'Share issue template',
    openGuide: 'Open issue guide',
    publicWarning: 'GitHub issues and their attachments are public. Review every file before attaching it.',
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
    retention: 'The engine keeps its copy until you delete it or close this panel, and never longer than 24 hours.',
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
    description: 'Generate Prometheus generator input or Zabbix YAML from loaded MIB metadata. Credentials and target addresses never belong in the export.',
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

export default catalog;
