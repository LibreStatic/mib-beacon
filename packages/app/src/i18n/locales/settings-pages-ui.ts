/** Settings categories: page content, source editor and theme import. */
export interface SettingsPagesMessages {
  liveIntro: string;
  liveAgentOverride: string;
  liveGlobalDefault: string;
  liveStatus_confirmed: string;
  liveStatus_dirty: string;
  liveStatus_queued: string;
  liveStatus_updating: string;
  liveStatus_success: string;
  'liveStatus_error-reverted': string;
  liveStatus_uncertain: string;
  liveStatus_conflict: string;
  liveBoolean_auto: string;
  liveBoolean_switch: string;
  liveBoolean_select: string;
  resolverStatus_uncertain: string;
  prefStatus_confirmed: string;
  prefStatus_dirty: string;
  prefStatus_queued: string;
  prefStatus_updating: string;
  prefStatus_success: string;
  'prefStatus_error-reverted': string;
  prefStatus_uncertain: string;
  prefStatus_conflict: string;
  prefNoAuthority: string;
  prefHostRejected: string;
  retentionStatus_confirmed: string;
  retentionStatus_dirty: string;
  retentionStatus_queued: string;
  retentionStatus_updating: string;
  retentionStatus_success: string;
  'retentionStatus_error-reverted': string;
  retentionStatus_uncertain: string;
  retentionStatus_conflict: string;
  retentionDiffers: string;
  retentionDegraded: string;
  cacheStatus_confirmed: string;
  cacheStatus_queued: string;
  cacheStatus_updating: string;
  cacheStatus_success: string;
  'cacheStatus_error-reverted': string;
  cacheStatus_uncertain: string;
  cacheStatus_conflict: string;
  cacheDiffers: string;
  cacheStillFull: string;
  engineDestination: string;
  desktopDestination: string;
  lanDestination: string;
  switchMapNeedsTwo: string;
  vsThemeTooLarge: string;
  vsThemeBadJson: string;
  vsThemeNotObject: string;
  vsThemeName: string;
  vsThemeIncludePath: string;
  vsThemeColors: string;
  vsThemeDepth: string;
  vsThemeIncludeUnsafe: string;
  vsThemeCycle: string;
  liveName_refreshIntervalMs: string;
  liveName_staleAfterMs: string;
  liveName_writeDebounceMs: string;
  liveName_documentAutoCollapseThreshold: string;
  liveName_maximumUploadBytes: string;
  liveScope: string;
  liveGlobalDefaults: string;
  liveResetOverrides: string;
  liveScopeFailed: string;
  liveLoading: string;
  liveRetryLoading: string;
  liveRefreshStrategy: string;
  liveInterval: string;
  liveStaleAfter: string;
  livePauseHidden: string;
  livePauseHiddenHint: string;
  liveWorkers: string;
  liveSequential: string;
  liveConcurrent: string;
  liveConcurrentNote: string;
  liveShowReadOnly: string;
  liveShowReadOnlyHint: string;
  liveWriteTrigger: string;
  liveConfirmSet: string;
  liveSendBlur: string;
  liveSendChange: string;
  liveDebounce: string;
  liveVerifySets: string;
  liveVerifySetsHint: string;
  liveTwoState: string;
  livePreferFormatted: string;
  livePreferFormattedHint: string;
  liveAutoCollapse: string;
  liveFileTransfer: string;
  liveFileTransferHint: string;
  liveMaxUpload: string;
  saveChanges: string;
  cancelRevert: string;
  retry: string;
  acknowledge: string;
  checkRemote: string;
  aboutHeading: string;
  version: string;
  copyright: string;
  sourceForVersion: string;
  hideLicenses: string;
  showLicenses: string;
  buildExclusions: string;
  packetStorage: string;
  packetStorageNote: string;
  retentionLoading: string;
  retentionFailed: string;
  retentionLabel: string;
  saveLimit: string;
  openConsole: string;
  retryingDisk: string;
  retryDisk: string;
  diskRetryStatus: string;
  persisted: string;
  rawSnmpWarning: string;
  resolverActivity: string;
  noResolverOps: string;
  cacheModules_zero: string;
  cacheModules_one: string;
  cacheModules_two: string;
  cacheModules_few: string;
  cacheModules_many: string;
  cacheModules_other: string;
  cacheBytes: string;
  clearCache: string;
  retryClear: string;
  dismiss: string;
  checkCache: string;
  layoutNote: string;
  resetSplit: string;
  resetDock: string;
  consolePlacement: string;
  consolePlacementHint: string;
  consolePlacement_auto: string;
  consolePlacement_bottom: string;
  cmdConsolePlacement: string;
  notifyIntro: string;
  notifyUnsupported: string;
  trapNotify: string;
  trapNotifyHint: string;
  watchNotify: string;
  watchNotifyHint: string;
  permissionState: string;
  permissionGranted: string;
  requestPermission: string;
  testNotification: string;
  resolverRoom: string;
  resolverRoomSubtitle: string;
  privacyHeading: string;
  resolverSettingsLoading: string;
  resolverSettingsFailed: string;
  enableResolver: string;
  enableResolverHint: string;
  autoResolve: string;
  autoResolveHint: string;
  externalConsent: string;
  consentNote: string;
  revoke: string;
  askEveryTime: string;
  capsLoading: string;
  runtimeCaps: string;
  runtimeCapsNote: string;
  hostName: string;
  available: string;
  sourcePriority: string;
  sourcePriorityNote: string;
  addSource: string;
  testModule: string;
  testModuleExample: string;
  refresh: string;
  ackContinue: string;
  reconcileEngine: string;
  transferHeading: string;
  transferNote: string;
  transferPlaceholder: string;
  generateExport: string;
  importPasted: string;
  desktopUpdates: string;
  updatePrefLoading: string;
  updatePrefFailed: string;
  autoCheck: string;
  autoCheckHint: string;
  savePreference: string;
  checking: string;
  checkNow: string;
  downloadUpdate: string;
  restartInstall: string;
  updaterNote: string;
  platformUpdates: string;
  toolsExportsHeading: string;
  toolsDefaultsNote: string;
  exportFormat: string;
  exportName: string;
  exportPoll: string;
  exportDescriptions: string;
  exportDefaultsSaved: string;
  portMapper: string;
  portMapperNote: string;
  rowCap: string;
  staleThreshold: string;
  snapshotRetention: string;
  includeLowConfidence: string;
  ciscoSnapshot: string;
  ciscoNote: string;
  rowsPerSection: string;
  sectionTimeout: string;
  diffThreshold: string;
  rawOids: string;
  mibWorkspace: string;
  mibWorkspaceNote: string;
  autosaveDelay: string;
  revisionRetention: string;
  nativeLimit: string;
  diffDescriptions: string;
  nativeCap: string;
  loadError: string;
  loadingCaps: string;
  online: string;
  disabledCaps: string;
  expectedSources: string;
  importedSources_zero: string;
  importedSources_one: string;
  importedSources_two: string;
  importedSources_few: string;
  importedSources_many: string;
  importedSources_other: string;
  exportReady: string;
  notifyNotSupported: string;
  restartUnavailable: string;
  cmdShowSection: string;
  cmdMotion: string;
  restarting: string;
  directionActive: string;
  permissionAlready: string;
  grantBeforeTest: string;
  testTitle: string;
  testBody: string;
  testSent: string;
  grantFirst: string;
  cmdResetSplit: string;
  splitRestored: string;
  confirmResetSplit: string;
  splitSizesDefault: string;
  cmdResetDock: string;
  dockRestored: string;
  confirmResetDock: string;
  dockSizeDefault: string;
  cmdOpenDiagnostics: string;
  cmdCheckUpdates: string;
  updatesUnavailable: string;
  updateRunning: string;
  cmdSaveLive: string;
  liveNoChanges: string;
  liveInvalid: string;
  confirmSaveLive: string;
  cmdCancelLive: string;
  liveNoDraft: string;
  cmdRetryLive: string;
  liveNoRejected: string;
  confirmRetryLive: string;
  cmdReconcileLive: string;
  liveNotUncertain: string;
  cmdAckLive: string;
  liveNoAck: string;
  confirmAckLive: string;
  cmdSaveUpdatePref: string;
  updateNoChange: string;
  confirmSaveUpdate: string;
  cmdCancelUpdate: string;
  updateNoDraft: string;
  cmdRetryUpdate: string;
  updateNoRejected: string;
  confirmRetryUpdate: string;
  cmdReconcileUpdate: string;
  updateNotUncertain: string;
  cmdAckUpdate: string;
  updateNoAck: string;
  cmdSaveResolver: string;
  resolverNoChanges: string;
  confirmSaveResolver: string;
  cmdCancelResolver: string;
  resolverNoDraft: string;
  cmdRetryResolver: string;
  resolverNoRejected: string;
  confirmRetryResolver: string;
  cmdReconcileResolver: string;
  resolverNotUncertain: string;
  cmdAckResolver: string;
  resolverNoAck: string;
  cmdSaveRetention: string;
  retentionNoChange: string;
  retentionInvalid: string;
  confirmSaveRetention: string;
  cmdCancelRetention: string;
  retentionNoDraft: string;
  cmdRetryRetention: string;
  retentionNoRejected: string;
  confirmRetryRetention: string;
  cmdReconcileRetention: string;
  retentionNotUncertain: string;
  cmdAckRetention: string;
  retentionNoAck: string;
  themesInstalled_zero: string;
  themesInstalled_one: string;
  themesInstalled_two: string;
  themesInstalled_few: string;
  themesInstalled_many: string;
  themesInstalled_other: string;
  themeUnsafePath: string;
  themeTooLarge: string;
  vsixBadZip: string;
  vsixZip64: string;
  vsixTooMany: string;
  vsixBadBounds: string;
  vsixBadEntry: string;
  vsixEncrypted: string;
  vsixZip64Entry: string;
  vsixEntryBounds: string;
  vsixExpanded: string;
  vsixDirSize: string;
  vsixRatio: string;
  vsixBytes: string;
  vsixInvalid: string;
  vsixNoPackage: string;
  vsixPackageBig: string;
  vsixPackageJson: string;
  vsixNoThemes: string;
  vsixManyThemes: string;
  themeBadContribution: string;
  themeNoPath: string;
  themeMissingFile: string;
  vsixNoUsable: string;
  themeNoLicense: string;
  themeChooseFile: string;
  dragSource: string;
  dragSourceHint: string;
  moveEarlier: string;
  moveLater: string;
  builtIn: string;
  foundAt: string;
  httpStatus: string;
  alwaysFirst: string;
  enableSource: string;
  testing: string;
  testSource: string;
  edit: string;
  previewJsonOnly: string;
  editSource: string;
  moveNeedsCredentials: string;
  newSource: string;
  connectCatalog: string;
  sourceType: string;
  sourceId: string;
  displayName: string;
  urlTemplate: string;
  fixedExtension: string;
  moduleRegex: string;
  webdavUrl: string;
  remoteRoot: string;
  webdavNote: string;
  host: string;
  port: string;
  transportSecurity: string;
  explicitFtps: string;
  anonymous: string;
  ftpsMobile: string;
  username: string;
  password: string;
  keepExisting: string;
  pathTemplate: string;
  credentialType: string;
  privateKey: string;
  sshPassword: string;
  storedKeep: string;
  privateKeyWrite: string;
  passphrase: string;
  credentialWillClear: string;
  credentialStored: string;
  keepCredential: string;
  clearCredential: string;
  scpTemplate: string;
  hostFingerprint: string;
  fingerprintPlaceholder: string;
  catalogUrl: string;
  urlJsonPath: string;
  nameJsonPath: string;
  indexRefresh: string;
  fetchingPreview: string;
  previewMapping: string;
  previewLiveNote: string;
  livePreview: string;
  noMapped: string;
  rawSnippet: string;
  owner: string;
  repository: string;
  branch: string;
  pathPrefix: string;
  githubToken: string;
  optionalToken: string;
  tokenWillClear: string;
  tokenStored: string;
  keepToken: string;
  clearToken: string;
  treeRefresh: string;
  retryRejected: string;
  ackResume: string;
  saving: string;
  saveSource: string;
  working: string;
  deleteSource: string;
  deleteSourceConfirm: string;
  confirmDelete: string;
  keepSource: string;
  authentication: string;
  noAuth: string;
  basicAuth: string;
  publicHeaders: string;
  secretHeaders: string;
  headersStoredHint: string;
  headersWillClear: string;
  headersStored: string;
  keepHeaders: string;
  clearHeaders: string;
  errIdName: string;
  errHttpTemplate: string;
  errFtp: string;
  errFtpsMobile: string;
  errSsh: string;
  errFingerprint: string;
  errScp: string;
  errCatalog: string;
  errWebdav: string;
  errWebdavScheme: string;
  errGithub: string;
  errHeaders: string;
  privateCache: string;
  kindHttp: string;
  kindJson: string;
  kindGithub: string;
  lastUsed: string;
  neverUsed: string;
  noResult: string;
  cacheHits_zero: string;
  cacheHits_one: string;
  cacheHits_two: string;
  cacheHits_few: string;
  cacheHits_many: string;
  cacheHits_other: string;
  cisco_inventory: string;
  cisco_sensors: string;
  cisco_memory: string;
  cisco_software: string;
  cisco_neighbors: string;
  cisco_stack: string;
  currentVersion: string;
  availableVersion: string;
  cisco_identity: string;
  kwMotion: string;
  kwDirection: string;
  kwNotify: string;
  kwDiagnostics: string;
  cisco_cpu: string;
  themeNoPicker: string;
  themeFileTooBig: string;
  infoUncertain: string;
  graphsHeading: string;
  graphRange: string;
  refresh_adaptive: string;
  refresh_fixed: string;
  refresh_manual: string;
  diskPhase_error: string;
  diskPhase_uncertain: string;
  permission_default: string;
  permission_denied: string;
  permission_unsupported: string;
  permission_granted: string;
}

export const settingsPagesEn: SettingsPagesMessages = {
  liveIntro: 'Safe global defaults with optional overrides for each saved agent.',
  liveAgentOverride: 'AGENT OVERRIDE',
  liveGlobalDefault: 'GLOBAL DEFAULT',
  liveStatus_confirmed: 'Saved and confirmed.',
  liveStatus_dirty: 'Unsaved changes.',
  liveStatus_queued: 'Save queued.',
  liveStatus_updating: 'Saving…',
  liveStatus_success: 'Saved successfully.',
  'liveStatus_error-reverted': 'Save rejected; restored the last confirmed values. {{reason}}',
  liveStatus_uncertain: 'Save outcome uncertain; checking the remote settings. {{reason}}',
  liveStatus_conflict: 'Remote settings differ from the submitted values. {{reason}}',
  liveBoolean_auto: 'auto',
  liveBoolean_switch: 'switch',
  liveBoolean_select: 'list',
  resolverStatus_uncertain: 'Save outcome uncertain; check the remote settings. {{reason}}',
  prefStatus_confirmed: 'Saved and confirmed.',
  prefStatus_dirty: 'Unsaved preference change.',
  prefStatus_queued: 'Preference save queued.',
  prefStatus_updating: 'Saving preference…',
  prefStatus_success: 'Preference saved successfully.',
  'prefStatus_error-reverted': 'Preference rejected; restored the last confirmed value. {{reason}}',
  prefStatus_uncertain: 'Preference outcome uncertain; check the remote value. {{reason}}',
  prefStatus_conflict: 'Remote preference differs from the submitted value. {{reason}}',
  prefNoAuthority: 'The desktop host did not return an authoritative update preference.',
  prefHostRejected: 'The desktop host rejected the preference update.',
  retentionStatus_confirmed: 'Saved and confirmed.',
  retentionStatus_dirty: 'Unsaved retention change.',
  retentionStatus_queued: 'Retention save queued.',
  retentionStatus_updating: 'Saving retention…',
  retentionStatus_success: 'Retention saved successfully.',
  'retentionStatus_error-reverted':
    'Retention rejected; restored the last confirmed value. {{reason}}',
  retentionStatus_uncertain: 'Retention outcome uncertain; check the engine status. {{reason}}',
  retentionStatus_conflict: 'Engine retention differs from the submitted value. {{reason}}',
  retentionDiffers: 'The engine returned a different retention value.',
  retentionDegraded: 'Packet persistence remains degraded.',
  cacheStatus_confirmed: 'Cache state confirmed.',
  cacheStatus_queued: 'Cache clear queued.',
  cacheStatus_updating: 'Clearing dependency cache…',
  cacheStatus_success: 'Dependency cache cleared successfully.',
  'cacheStatus_error-reverted': 'Clear rejected; restored the last confirmed cache. {{reason}}',
  cacheStatus_uncertain: 'Clear outcome uncertain; check the engine cache. {{reason}}',
  cacheStatus_conflict: 'Engine cache conflicts with the clear request. {{reason}}',
  cacheDiffers:
    'The engine cache differs from both the submitted clear and the last confirmed state.',
  cacheStillFull: 'The engine accepted the clear but still reports cached entries.',
  engineDestination: 'Connected engine',
  desktopDestination: 'Desktop engine on this computer',
  lanDestination: 'LAN server at {{host}}',
  switchMapNeedsTwo: 'At least two switch map snapshots are required.',
  vsThemeTooLarge: 'Theme exceeds the {{limit}}-byte safety limit.',
  vsThemeBadJson: 'Invalid theme JSONC: {{detail}}.',
  vsThemeNotObject: 'A VS Code theme must be a JSON object.',
  vsThemeName: 'Theme name must be a string no longer than 120 characters.',
  vsThemeIncludePath: 'Theme include must be a safe relative path.',
  vsThemeColors: 'Theme colors must be an object.',
  vsThemeDepth: 'Theme include depth exceeds {{limit}}.',
  vsThemeIncludeUnsafe: 'Theme include is unsafe.',
  vsThemeCycle: 'Theme include cycle detected.',
  liveName_refreshIntervalMs: 'Refresh interval',
  liveName_staleAfterMs: 'Stale-after interval',
  liveName_writeDebounceMs: 'Change debounce',
  liveName_documentAutoCollapseThreshold: 'Auto-collapse threshold',
  liveName_maximumUploadBytes: 'Maximum staged upload bytes',
  liveScope: 'Configuration scope',
  liveGlobalDefaults: 'Global defaults',
  liveResetOverrides: 'Reset agent overrides',
  liveScopeFailed: 'Unable to load this scope: {{error}}',
  liveLoading: 'Loading authoritative Live MIB settings…',
  liveRetryLoading: 'Retry loading',
  liveRefreshStrategy: 'Refresh strategy',
  liveInterval: 'Refresh interval (ms)',
  liveStaleAfter: 'Stale after (ms)',
  livePauseHidden: 'Pause adaptive polling while hidden',
  livePauseHiddenHint: 'Avoid background device load when the Live MIBs workspace is not visible.',
  liveWorkers: 'Scan workers',
  liveSequential: '1 · sequential',
  liveConcurrent: '{{scanConcurrency}} · concurrent',
  liveConcurrentNote:
    'Concurrent scans open multiple SNMP sessions to this agent. Reduce the setting if the device drops requests or becomes CPU constrained.',
  liveShowReadOnly: 'Show read-only objects',
  liveShowReadOnlyHint:
    'Off keeps the document tree focused on editable values. Locked values remain available when enabled.',
  liveWriteTrigger: 'Write trigger',
  liveConfirmSet: 'Confirm every Set',
  liveSendBlur: 'Send on blur',
  liveSendChange: 'Send on change',
  liveDebounce: 'Change debounce (0–2000 ms)',
  liveVerifySets: 'Verify successful Sets',
  liveVerifySetsHint: 'Read the value back from the device before showing the edit as confirmed.',
  liveTwoState: 'Two-state values',
  livePreferFormatted: 'Prefer formatted values',
  livePreferFormattedHint:
    'Use enum labels and DISPLAY-HINT output while preserving raw values underneath.',
  liveAutoCollapse: 'Auto-collapse object after instances',
  liveFileTransfer: 'Enable managed file-transfer workflows',
  liveFileTransferHint:
    'Required for vendor adapters that stage a file outside the SNMP message. Off by default.',
  liveMaxUpload: 'Maximum staged upload bytes',
  saveChanges: 'Save changes',
  cancelRevert: 'Cancel / revert',
  retry: 'Retry',
  acknowledge: 'Acknowledge',
  checkRemote: 'Check remote value',
  aboutHeading: 'About MIB Beacon',
  version: 'Version {{version}}',
  copyright:
    'Copyright LibreStatic contributors. Licensed under {{license}}. This software comes with no warranty.',
  sourceForVersion: 'Source for this exact version',
  hideLicenses: 'Hide dependency licenses',
  showLicenses: 'Dependency licenses ({{length}})',
  buildExclusions:
    'Build-only exclusions are recorded in the generated inventory and are not linked into release applications.',
  packetStorage: 'Packet capture storage',
  packetStorageNote:
    'The live console keeps a bounded RAM feed. Final packet records are also stored as rolling JSON Lines text up to this limit; 0 disables disk persistence.',
  retentionLoading: 'Loading the authoritative packet retention status…',
  retentionFailed: 'Packet retention could not be loaded. {{error}}',
  retentionLabel: 'Retention (MiB, 0–256)',
  saveLimit: 'Save limit',
  openConsole: 'Open packet console',
  retryingDisk: 'Retrying disk writes…',
  retryDisk: 'Retry disk writes',
  diskRetryStatus: 'Disk-write retry {{phase}}. {{error}}',
  persisted: '{{value}} MiB persisted',
  rawSnmpWarning:
    'Raw SNMP can contain community strings and unencrypted values. PCAPNG exports keep exact UDP payload bytes and mark reconstructed IP/UDP headers in packet comments.',
  resolverActivity: 'Recent resolver activity',
  noResolverOps: 'No resolver operations yet.',
  cacheModules_zero: '{{count}} modules',
  cacheModules_one: '{{count}} module',
  cacheModules_two: '{{count}} modules',
  cacheModules_few: '{{count}} modules',
  cacheModules_many: '{{count}} modules',
  cacheModules_other: '{{count}} modules',
  cacheBytes: '{{bytes}} on the engine host',
  clearCache: 'Clear cache',
  retryClear: 'Retry clear',
  dismiss: 'Dismiss',
  checkCache: 'Check engine cache',
  layoutNote:
    'Reset persisted split-pane ratios and packet dock sizing back to the responsive defaults. Current panes keep working; the defaults apply as panes remount or resize.',
  resetSplit: 'Reset split panes',
  resetDock: 'Reset packet dock',
  consolePlacement: 'Packet console in low windows',
  consolePlacementHint:
    'Automatic opens the console beside the page when the window is wide and lower than 480 pixels. Below the page keeps the full page width.',
  consolePlacement_auto: 'Automatic',
  consolePlacement_bottom: 'Below the page',
  cmdConsolePlacement: 'Change where the packet console opens in low windows',
  notifyIntro: 'Explicit opt-in controls for local trap-rule and watch-alert notifications.',
  notifyUnsupported:
    'Notifications are not supported by this host. Rule and watch notifications stay disabled until the platform provides a notification adapter.',
  trapNotify: 'Trap rule notifications',
  trapNotifyHint: 'Show a local notification when a received trap matches a saved rule.',
  watchNotify: 'Watch alert notifications',
  watchNotifyHint: 'Show a local notification when a Tool watch threshold fires.',
  permissionState:
    'Permission is {{notificationPermission}}. Enable notifications explicitly before notification toggles can be changed.',
  permissionGranted:
    'Permission granted. Enabled classes can notify without requesting permission from trap or watch events.',
  requestPermission: 'Request notification permission',
  testNotification: 'Send test notification',
  resolverRoom: 'Resolver control room',
  resolverRoomSubtitle: 'Privacy, source order, cache, and external evidence',
  privacyHeading: 'Privacy & automation',
  resolverSettingsLoading: 'Loading the authoritative resolver settings…',
  resolverSettingsFailed: 'Resolver settings could not be loaded. {{error}}',
  enableResolver: 'Enable resolver',
  enableResolverHint: 'Allow cache and configured sources to resolve modules.',
  autoResolve: 'Resolve missing imports automatically',
  autoResolveHint: 'Runs only after a local import reports missing dependencies.',
  externalConsent: 'External access consent',
  consentNote:
    'Consent can only be remembered from the disclosure prompt. Revoke it here at any time.',
  revoke: 'Revoke',
  askEveryTime: 'Ask every time',
  capsLoading: 'Engine capability information is still loading.',
  runtimeCaps: 'Runtime capabilities',
  runtimeCapsNote:
    'Host-specific features are declared here before dependent screens try to use them. Configuration and unavailable states keep the next action visible.',
  hostName: 'Host: {{host}}',
  available: 'Available',
  sourcePriority: 'Source priority',
  sourcePriorityNote:
    'Engine cache is always checked first; configured external sources follow in this order.',
  addSource: 'Add source',
  testModule: 'Test module',
  testModuleExample: 'IF-MIB',
  refresh: 'Refresh',
  ackContinue: 'Acknowledge and continue',
  reconcileEngine: 'Reconcile with engine',
  transferHeading: 'Import / export custom sources',
  transferNote:
    'Exports are intentionally redacted. Credentials stay in the engine host secret store and must be entered again on another engine.',
  transferPlaceholder: 'Exported JSON appears here, or paste a configuration to import…',
  generateExport: 'Generate redacted export',
  importPasted: 'Import pasted config',
  desktopUpdates: 'Desktop updates',
  updatePrefLoading: 'Loading the authoritative update preference…',
  updatePrefFailed: 'Update preference could not be loaded. {{error}}',
  autoCheck: 'Check for updates automatically',
  autoCheckHint:
    'Off by default. Enabling this permits packaged desktop builds to contact GitHub Releases after startup.',
  savePreference: 'Save preference',
  checking: 'Checking…',
  checkNow: 'Check now',
  downloadUpdate: 'Download update',
  restartInstall: 'Restart and install',
  updaterNote:
    'AppImage, NSIS, and dmg builds use this updater. deb/rpm update manually; Flatpak updates through Flathub.',
  platformUpdates:
    "Application updates are managed by this platform's package or app-store mechanism.",
  toolsExportsHeading: 'Tools & exports',
  toolsDefaultsNote:
    'Defaults are used when opening a new monitoring export. They never add credentials, target addresses, or secret references to generated files.',
  exportFormat: 'Default monitoring export format',
  exportName: 'Default export name',
  exportPoll: 'Default polling seconds (5–86400)',
  exportDescriptions: 'Include descriptions by default',
  exportDefaultsSaved:
    'Defaults are saved locally and can be changed without affecting confirmed drafts.',
  portMapper: 'Switch port mapper',
  portMapperNote:
    'Bound discovery work and snapshot history locally. Low-confidence rows stay visible by default but are always marked as non-authoritative.',
  rowCap: 'Raw row cap (1,000–100,000)',
  staleThreshold: 'Stale evidence threshold ms (0–86400000)',
  snapshotRetention: 'Snapshot retention (1–100)',
  includeLowConfidence: 'Include low-confidence rows by default',
  ciscoSnapshot: 'Cisco device snapshot',
  ciscoNote:
    'Choose independent read-only sections and keep collection limits explicit. Missing proprietary MIB text never disables standard identity or inventory data.',
  rowsPerSection: 'Rows per section (100–100000)',
  sectionTimeout: 'Section timeout ms (1000–120000)',
  diffThreshold: 'Volatile diff threshold % (0–100)',
  rawOids: 'Show raw OIDs in snapshot detail',
  mibWorkspace: 'MIB source workspace',
  mibWorkspaceNote:
    'Tune draft editing without changing the active catalog. Values are clamped to safe local limits.',
  autosaveDelay: 'Autosave delay ms (0–5000)',
  revisionRetention: 'Visible revision retention (5–30)',
  nativeLimit: 'Native editor limit bytes (16 KiB–256 KiB)',
  diffDescriptions: 'Include descriptions in default diff',
  nativeCap: 'Native cap {{nativeEditorLimitBytes}} KiB',
  loadError: 'LOAD ERROR',
  loadingCaps: 'LOADING',
  online: 'ONLINE',
  disabledCaps: 'DISABLED',
  expectedSources: 'Expected an exported sources array.',
  importedSources_zero: 'Imported {{count}} custom source definitions.',
  importedSources_one: 'Imported {{count}} custom source definition.',
  importedSources_two: 'Imported {{count}} custom source definitions.',
  importedSources_few: 'Imported {{count}} custom source definitions.',
  importedSources_many: 'Imported {{count}} custom source definitions.',
  importedSources_other: 'Imported {{count}} custom source definitions.',
  exportReady: 'Export ready. Passwords, tokens, and secret headers are excluded.',
  notifyNotSupported: 'Notifications are not supported by this host.',
  restartUnavailable: 'Layout restart is unavailable on this host.',
  cmdShowSection: 'Show {{label}} settings',
  cmdMotion: 'Preferences: Motion',
  restarting: 'MIB Beacon is restarting.',
  directionActive: 'The selected language direction is already active.',
  permissionAlready: 'Notification permission is already granted.',
  grantBeforeTest: 'Grant notification permission before sending a test.',
  testTitle: 'MIB Beacon test notification',
  testBody: 'Local notification delivery is working.',
  testSent: 'Test notification sent',
  grantFirst: 'Grant notification permission first.',
  cmdResetSplit: 'Reset split pane layout',
  splitRestored: 'Split pane layout defaults restored',
  confirmResetSplit: 'Reset split pane layout?',
  splitSizesDefault: 'Saved split-pane sizes will return to their defaults.',
  cmdResetDock: 'Reset packet dock layout',
  dockRestored: 'Packet dock layout defaults restored',
  confirmResetDock: 'Reset packet dock layout?',
  dockSizeDefault: 'The saved packet dock size will return to its default.',
  cmdOpenDiagnostics: 'Open local diagnostics',
  cmdCheckUpdates: 'Check for application updates',
  updatesUnavailable: 'Application updates are unavailable on this host.',
  updateRunning: 'An update check is already running.',
  cmdSaveLive: 'Save Live MIB settings',
  liveNoChanges: 'The current Live MIB settings scope has no unsaved changes.',
  liveInvalid: 'Live MIB settings are invalid.',
  confirmSaveLive: 'Save Live MIB settings?',
  cmdCancelLive: 'Cancel Live MIB settings changes',
  liveNoDraft: 'The current Live MIB settings scope has no cancellable draft.',
  cmdRetryLive: 'Retry Live MIB settings change',
  liveNoRejected: 'The current Live MIB settings scope has no rejected change to retry.',
  confirmRetryLive: 'Retry Live MIB settings change?',
  cmdReconcileLive: 'Reconcile Live MIB settings',
  liveNotUncertain: 'The current Live MIB settings scope is not uncertain.',
  cmdAckLive: 'Acknowledge Live MIB settings rejection',
  liveNoAck: 'The current Live MIB settings scope has no rejection to acknowledge.',
  confirmAckLive: 'Acknowledge and resume Live MIB settings?',
  cmdSaveUpdatePref: 'Save update preference',
  updateNoChange: 'The update preference has no unsaved change.',
  confirmSaveUpdate: 'Save update preference?',
  cmdCancelUpdate: 'Cancel update preference change',
  updateNoDraft: 'The update preference has no cancellable draft.',
  cmdRetryUpdate: 'Retry update preference change',
  updateNoRejected: 'The update preference has no rejected change to retry.',
  confirmRetryUpdate: 'Retry update preference change?',
  cmdReconcileUpdate: 'Reconcile update preference',
  updateNotUncertain: 'The update preference is not uncertain.',
  cmdAckUpdate: 'Acknowledge update preference rejection',
  updateNoAck: 'The update preference has no rejection to acknowledge.',
  cmdSaveResolver: 'Save resolver settings',
  resolverNoChanges: 'Resolver settings have no unsaved changes.',
  confirmSaveResolver: 'Save resolver settings?',
  cmdCancelResolver: 'Cancel resolver settings changes',
  resolverNoDraft: 'Resolver settings have no cancellable draft.',
  cmdRetryResolver: 'Retry resolver settings change',
  resolverNoRejected: 'Resolver settings have no rejected change to retry.',
  confirmRetryResolver: 'Retry resolver settings change?',
  cmdReconcileResolver: 'Reconcile resolver settings',
  resolverNotUncertain: 'Resolver settings are not uncertain.',
  cmdAckResolver: 'Acknowledge resolver settings rejection',
  resolverNoAck: 'Resolver settings have no rejection to acknowledge.',
  cmdSaveRetention: 'Save packet retention limit',
  retentionNoChange: 'Packet retention has no unsaved change.',
  retentionInvalid: 'Packet retention is invalid.',
  confirmSaveRetention: 'Save packet retention limit?',
  cmdCancelRetention: 'Cancel packet retention change',
  retentionNoDraft: 'Packet retention has no cancellable draft.',
  cmdRetryRetention: 'Retry packet retention change',
  retentionNoRejected: 'Packet retention has no rejected change to retry.',
  confirmRetryRetention: 'Retry packet retention change?',
  cmdReconcileRetention: 'Reconcile packet retention',
  retentionNotUncertain: 'Packet retention is not uncertain.',
  cmdAckRetention: 'Acknowledge packet retention rejection',
  retentionNoAck: 'Packet retention has no rejection to acknowledge.',
  themesInstalled_zero: 'Installed {{count}} themes',
  themesInstalled_one: 'Installed {{count}} theme',
  themesInstalled_two: 'Installed {{count}} themes',
  themesInstalled_few: 'Installed {{count}} themes',
  themesInstalled_many: 'Installed {{count}} themes',
  themesInstalled_other: 'Installed {{count}} themes',
  themeUnsafePath: 'Unsafe archive path: {{path}}.',
  themeTooLarge: '{{name}} exceeds the {{VSCODE_THEME_MAX_BYTES}}-byte safety limit.',
  vsixBadZip: 'Invalid VSIX ZIP directory.',
  vsixZip64: 'ZIP64 VSIX archives are not supported.',
  vsixTooMany: 'VSIX contains more than {{maxEntries}} entries.',
  vsixBadBounds: 'Invalid VSIX ZIP directory bounds.',
  vsixBadEntry: 'Invalid VSIX ZIP directory entry.',
  vsixEncrypted: 'Encrypted VSIX entries are not supported.',
  vsixZip64Entry: 'ZIP64 VSIX entries are not supported.',
  vsixEntryBounds: 'Invalid VSIX ZIP directory entry bounds.',
  vsixExpanded: 'VSIX expanded data exceeds the safety limit.',
  vsixDirSize: 'Invalid VSIX ZIP directory size.',
  vsixRatio: 'VSIX compression ratio exceeds the safety limit.',
  vsixBytes: 'VSIX exceeds the {{maxArchiveBytes}}-byte safety limit.',
  vsixInvalid: 'Invalid or unsupported VSIX archive: {{value}}',
  vsixNoPackage: 'VSIX does not contain an extension package.json.',
  vsixPackageBig: 'VSIX package.json is too large.',
  vsixPackageJson: 'VSIX package.json is not valid JSON.',
  vsixNoThemes: 'VSIX contains no color theme contributions.',
  vsixManyThemes: 'VSIX contributes too many color themes.',
  themeBadContribution: 'Ignored an invalid theme contribution.',
  themeNoPath: 'Ignored a theme contribution without a valid path.',
  themeMissingFile: 'Theme contribution {{contributedPath}} is missing or invalid.',
  vsixNoUsable: 'VSIX has no usable color themes.',
  themeNoLicense: 'The extension does not declare a license.',
  themeChooseFile: 'Choose a VS Code .json, .jsonc, or theme-only .vsix file.',
  dragSource: 'Drag {{name}} to change source priority',
  dragSourceHint: 'Drag vertically; keyboard and screen-reader users can use the arrow buttons',
  moveEarlier: 'Move {{name}} earlier',
  moveLater: 'Move {{name}} later',
  builtIn: 'built-in',
  foundAt: 'Found at {{location}}',
  httpStatus: ' · HTTP {{httpStatus}}',
  alwaysFirst: 'ALWAYS FIRST',
  enableSource: 'Enable {{name}}',
  testing: 'Testing…',
  testSource: 'Test',
  edit: 'Edit',
  previewJsonOnly: 'Preview is available for JSON catalogs only.',
  editSource: 'Edit custom source',
  moveNeedsCredentials:
    'Changing the server, port, or protocol requires entering the stored credentials again.',
  newSource: 'New custom source',
  connectCatalog: 'Connect a catalog',
  sourceType: 'Source type',
  sourceId: 'Source ID',
  displayName: 'Display name',
  urlTemplate: 'URL template',
  fixedExtension: 'Fixed extension',
  moduleRegex: 'Module regex (optional)',
  webdavUrl: 'WebDAV base URL',
  remoteRoot: 'Remote root',
  webdavNote:
    'WebDAV browsing is bounded to one directory level; paths stay inside this root and never execute remote content.',
  host: 'Host',
  port: 'Port',
  transportSecurity: 'Transport security',
  explicitFtps: 'Explicit FTPS',
  anonymous: 'Anonymous',
  ftpsMobile:
    'Explicit FTPS is unavailable on mobile because certificate and hostname verification is not supported. Use FTP or configure this source on a Node/Electron engine host.',
  username: 'Username',
  password: 'Password',
  keepExisting: 'Leave blank to keep existing',
  pathTemplate: 'Path template',
  credentialType: 'Credential type',
  privateKey: 'Private key',
  sshPassword: 'SSH password (write-only)',
  storedKeep: 'Stored securely · leave blank to keep',
  privateKeyWrite: 'Private key (write-only)',
  passphrase: 'Passphrase (write-only, optional)',
  credentialWillClear: 'CREDENTIAL WILL BE CLEARED',
  credentialStored: 'CREDENTIAL STORED',
  keepCredential: 'Keep stored credential',
  clearCredential: 'Clear stored credential',
  scpTemplate: 'SCP path template',
  hostFingerprint: 'Pinned host-key SHA-256 fingerprint',
  fingerprintPlaceholder: 'base64 fingerprint, without sha256:',
  catalogUrl: 'Catalog URL',
  urlJsonPath: 'URL JSONPath',
  nameJsonPath: 'Name JSONPath (optional)',
  indexRefresh: 'Index refresh days',
  fetchingPreview: 'Fetching preview…',
  previewMapping: 'Preview catalog mapping',
  previewLiveNote: 'Preview uses the live catalog endpoint without saving this source.',
  livePreview: 'Live catalog preview',
  noMapped: 'The catalog returned no mapped entries.',
  rawSnippet: 'RAW JSON SNIPPET (FIRST 4 KIB)',
  owner: 'Owner',
  repository: 'Repository',
  branch: 'Branch',
  pathPrefix: 'Path prefix',
  githubToken: 'GitHub token (optional)',
  optionalToken: 'Optional token',
  tokenWillClear: 'TOKEN WILL BE CLEARED',
  tokenStored: 'TOKEN STORED',
  keepToken: 'Keep stored token',
  clearToken: 'Clear stored token',
  treeRefresh: 'Tree refresh days',
  retryRejected: 'Retry rejected change',
  ackResume: 'Acknowledge and resume queued save',
  saving: 'Saving…',
  saveSource: 'Save source',
  working: 'Working…',
  deleteSource: 'Delete source',
  deleteSourceConfirm: 'Delete {{name}}? This cannot be undone.',
  confirmDelete: 'Delete permanently',
  keepSource: 'Keep source',
  authentication: 'Authentication',
  noAuth: 'No authentication',
  basicAuth: 'Basic authentication',
  publicHeaders: 'Public headers (JSON)',
  secretHeaders: 'Secret headers (JSON)',
  headersStoredHint: '{{storedSecretHeaders}} secret header(s) stored · enter JSON to replace',
  headersWillClear: 'HEADERS WILL BE CLEARED',
  headersStored: '{{storedSecretHeaders}} SECRET HEADER(S) STORED',
  keepHeaders: 'Keep stored headers',
  clearHeaders: 'Clear stored headers',
  errIdName: 'Source ID and name are required.',
  errHttpTemplate: 'HTTP URL template must contain @mib@.',
  errFtp: 'FTP host and a path containing @mib@ are required.',
  errFtpsMobile:
    'Explicit FTPS is unavailable on mobile because certificate and hostname verification is not supported.',
  errSsh: 'SSH host, username, and root are required.',
  errFingerprint: 'Confirm the observed SSH host-key SHA-256 fingerprint before saving.',
  errScp: 'SCP path template must contain @mib@.',
  errCatalog: 'Catalog URL and URL JSONPath are required.',
  errWebdav: 'WebDAV base URL and remote root are required.',
  errWebdavScheme: 'WebDAV base URL must use HTTP or HTTPS.',
  errGithub: 'GitHub owner, repository, and branch are required.',
  errHeaders: 'Headers must be a JSON object with string values.',
  privateCache: 'Private content-addressed engine cache',
  kindHttp: 'HTTP template',
  kindJson: 'JSON catalog',
  kindGithub: 'GitHub tree',
  lastUsed: 'Last used {{when}}',
  neverUsed: 'Never used',
  noResult: 'No result',
  cacheHits_zero: '{{count}} cache hits',
  cacheHits_one: '{{count}} cache hit',
  cacheHits_two: '{{count}} cache hits',
  cacheHits_few: '{{count}} cache hits',
  cacheHits_many: '{{count}} cache hits',
  cacheHits_other: '{{count}} cache hits',
  cisco_inventory: 'Inventory',
  cisco_sensors: 'Sensors',
  cisco_memory: 'Memory',
  cisco_software: 'Software',
  cisco_neighbors: 'Neighbors',
  cisco_stack: 'Stack',
  currentVersion: 'Current {{version}}',
  availableVersion: 'available {{version}}',
  cisco_identity: 'Identity',
  kwMotion: 'appearance, accessibility, reduced motion, animation',
  kwDirection: 'settings, language, locale, rtl, ltr, restart',
  kwNotify: 'settings, notification, test, alert',
  kwDiagnostics: 'diagnostics, support, issue',
  cisco_cpu: 'CPU',
  themeNoPicker: 'A native theme picker is not configured.',
  themeFileTooBig: '{{name}} exceeds the theme import size limit.',
  infoUncertain: 'The host did not answer: {{reason}}. Asking again shortly.',
  graphsHeading: 'Graphs',
  graphRange: 'Default graph time range',
  refresh_adaptive: 'Adaptive',
  refresh_fixed: 'Fixed',
  refresh_manual: 'Manual refresh',
  diskPhase_error: 'failed',
  diskPhase_uncertain: 'outcome unknown',
  permission_default: 'not requested',
  permission_denied: 'denied',
  permission_unsupported: 'unsupported',
  permission_granted: 'granted',
};

export const settingsPagesEs: SettingsPagesMessages = {
  liveIntro: 'Valores globales seguros con ajustes opcionales para cada agente guardado.',
  liveAgentOverride: 'AJUSTE DEL AGENTE',
  liveGlobalDefault: 'VALOR GLOBAL',
  liveStatus_confirmed: 'Guardado y confirmado.',
  liveStatus_dirty: 'Hay cambios sin guardar.',
  liveStatus_queued: 'Guardado en cola.',
  liveStatus_updating: 'Guardando…',
  liveStatus_success: 'Se guardó correctamente.',
  'liveStatus_error-reverted':
    'Se rechazó el guardado; se restauraron los últimos valores confirmados. {{reason}}',
  liveStatus_uncertain:
    'Resultado del guardado incierto; comprobando los ajustes remotos. {{reason}}',
  liveStatus_conflict: 'Los ajustes remotos difieren de los valores enviados. {{reason}}',
  liveBoolean_auto: 'automático',
  liveBoolean_switch: 'interruptor',
  liveBoolean_select: 'lista',
  resolverStatus_uncertain:
    'Resultado del guardado incierto; revisá los ajustes remotos. {{reason}}',
  prefStatus_confirmed: 'Guardado y confirmado.',
  prefStatus_dirty: 'Hay un cambio de preferencia sin guardar.',
  prefStatus_queued: 'Guardado de la preferencia en cola.',
  prefStatus_updating: 'Guardando la preferencia…',
  prefStatus_success: 'La preferencia se guardó correctamente.',
  'prefStatus_error-reverted':
    'Se rechazó la preferencia; se restauró el último valor confirmado. {{reason}}',
  prefStatus_uncertain: 'Resultado de la preferencia incierto; revisá el valor remoto. {{reason}}',
  prefStatus_conflict: 'La preferencia remota difiere del valor enviado. {{reason}}',
  prefNoAuthority:
    'La aplicación de escritorio no devolvió una preferencia de actualización confiable.',
  prefHostRejected: 'La aplicación de escritorio rechazó el cambio de preferencia.',
  retentionStatus_confirmed: 'Guardado y confirmado.',
  retentionStatus_dirty: 'Hay un cambio de retención sin guardar.',
  retentionStatus_queued: 'Guardado de la retención en cola.',
  retentionStatus_updating: 'Guardando la retención…',
  retentionStatus_success: 'La retención se guardó correctamente.',
  'retentionStatus_error-reverted':
    'Se rechazó la retención; se restauró el último valor confirmado. {{reason}}',
  retentionStatus_uncertain:
    'Resultado de la retención incierto; revisá el estado del motor. {{reason}}',
  retentionStatus_conflict: 'La retención del motor difiere del valor enviado. {{reason}}',
  retentionDiffers: 'El motor devolvió un valor de retención distinto.',
  retentionDegraded: 'La persistencia de paquetes sigue degradada.',
  cacheStatus_confirmed: 'Estado de la caché confirmado.',
  cacheStatus_queued: 'Vaciado de la caché en cola.',
  cacheStatus_updating: 'Vaciando la caché de dependencias…',
  cacheStatus_success: 'La caché de dependencias se vació correctamente.',
  'cacheStatus_error-reverted':
    'Se rechazó el vaciado; se restauró la última caché confirmada. {{reason}}',
  cacheStatus_uncertain: 'Resultado del vaciado incierto; revisá la caché del motor. {{reason}}',
  cacheStatus_conflict: 'La caché del motor no coincide con el pedido de vaciado. {{reason}}',
  cacheDiffers:
    'La caché del motor difiere tanto del vaciado enviado como del último estado confirmado.',
  cacheStillFull: 'El motor aceptó el vaciado, pero todavía informa entradas en caché.',
  engineDestination: 'Motor conectado',
  desktopDestination: 'Motor de escritorio en esta computadora',
  lanDestination: 'Servidor LAN en {{host}}',
  switchMapNeedsTwo: 'Se necesitan al menos dos capturas del mapa del switch.',
  vsThemeTooLarge: 'El tema supera el límite de seguridad de {{limit}} bytes.',
  vsThemeBadJson: 'JSONC del tema no válido: {{detail}}.',
  vsThemeNotObject: 'Un tema de VS Code tiene que ser un objeto JSON.',
  vsThemeName: 'El nombre del tema tiene que ser un texto de 120 caracteres como máximo.',
  vsThemeIncludePath: 'La inclusión del tema tiene que ser una ruta relativa segura.',
  vsThemeColors: 'Los colores del tema tienen que ser un objeto.',
  vsThemeDepth: 'La profundidad de inclusiones del tema supera {{limit}}.',
  vsThemeIncludeUnsafe: 'La inclusión del tema no es segura.',
  vsThemeCycle: 'Se detectó un ciclo en las inclusiones del tema.',
  liveName_refreshIntervalMs: 'Intervalo de actualización',
  liveName_staleAfterMs: 'Plazo de obsolescencia',
  liveName_writeDebounceMs: 'Demora de envío de cambios',
  liveName_documentAutoCollapseThreshold: 'Umbral de colapso automático',
  liveName_maximumUploadBytes: 'Máximo de bytes en espera de subida',
  liveScope: 'Alcance de la configuración',
  liveGlobalDefaults: 'Valores globales',
  liveResetOverrides: 'Restablecer los ajustes del agente',
  liveScopeFailed: 'No se pudo cargar este alcance: {{error}}',
  liveLoading: 'Cargando la configuración confirmada de MIB en vivo…',
  liveRetryLoading: 'Reintentar la carga',
  liveRefreshStrategy: 'Estrategia de actualización',
  liveInterval: 'Intervalo de actualización (ms)',
  liveStaleAfter: 'Desactualizado después de (ms)',
  livePauseHidden: 'Pausar el sondeo adaptativo al estar oculto',
  livePauseHiddenHint:
    'Evitá carga en segundo plano en el dispositivo cuando el espacio de MIB en vivo no está visible.',
  liveWorkers: 'Trabajadores de escaneo',
  liveSequential: '1 · secuencial',
  liveConcurrent: '{{scanConcurrency}} · en paralelo',
  liveConcurrentNote:
    'Los escaneos en paralelo abren varias sesiones SNMP con este agente. Reducí el valor si el dispositivo descarta solicitudes o queda limitado por CPU.',
  liveShowReadOnly: 'Mostrar objetos de solo lectura',
  liveShowReadOnlyHint:
    'Desactivado mantiene el árbol centrado en valores editables. Los valores bloqueados siguen disponibles al activarlo.',
  liveWriteTrigger: 'Disparador de escritura',
  liveConfirmSet: 'Confirmar cada Set',
  liveSendBlur: 'Enviar al salir del campo',
  liveSendChange: 'Enviar al cambiar',
  liveDebounce: 'Retardo de cambios (0–2000 ms)',
  liveVerifySets: 'Verificar los Set exitosos',
  liveVerifySetsHint:
    'Leer el valor desde el dispositivo antes de mostrar la edición como confirmada.',
  liveTwoState: 'Valores de dos estados',
  livePreferFormatted: 'Preferir valores formateados',
  livePreferFormattedHint:
    'Usar etiquetas enum y DISPLAY-HINT conservando debajo los valores sin procesar.',
  liveAutoCollapse: 'Contraer el objeto a partir de estas instancias',
  liveFileTransfer: 'Habilitar flujos de transferencia de archivos administrada',
  liveFileTransferHint:
    'Necesario para adaptadores de fabricantes que preparan un archivo fuera del mensaje SNMP. Desactivado por defecto.',
  liveMaxUpload: 'Máximo de bytes de subida preparada',
  saveChanges: 'Guardar cambios',
  cancelRevert: 'Cancelar / revertir',
  retry: 'Reintentar',
  acknowledge: 'Aceptar',
  checkRemote: 'Comprobar el valor remoto',
  aboutHeading: 'Acerca de MIB Beacon',
  version: 'Versión {{version}}',
  copyright:
    'Copyright de los colaboradores de LibreStatic. Licenciado bajo {{license}}. Este software se entrega sin ninguna garantía.',
  sourceForVersion: 'Código fuente de esta versión exacta',
  hideLicenses: 'Ocultar licencias de dependencias',
  showLicenses: 'Licencias de dependencias ({{length}})',
  buildExclusions:
    'Las exclusiones que solo aplican a la compilación se registran en el inventario generado y no se enlazan en las aplicaciones publicadas.',
  packetStorage: 'Almacenamiento de captura de paquetes',
  packetStorageNote:
    'La consola en vivo mantiene un flujo acotado en RAM. Los registros finales de paquetes también se guardan como texto JSON Lines rotativo hasta este límite; 0 desactiva la persistencia en disco.',
  retentionLoading: 'Cargando el estado confirmado de retención de paquetes…',
  retentionFailed: 'No se pudo cargar la retención de paquetes. {{error}}',
  retentionLabel: 'Retención (MiB, 0–256)',
  saveLimit: 'Guardar límite',
  openConsole: 'Abrir la consola de paquetes',
  retryingDisk: 'Reintentando escrituras en disco…',
  retryDisk: 'Reintentar escrituras en disco',
  diskRetryStatus: 'Reintento de escritura en disco {{phase}}. {{error}}',
  persisted: '{{value}} MiB persistidos',
  rawSnmpWarning:
    'El SNMP sin procesar puede contener cadenas de comunidad y valores sin cifrar. Las exportaciones PCAPNG conservan los bytes UDP exactos y marcan en los comentarios de paquete los encabezados IP/UDP reconstruidos.',
  resolverActivity: 'Actividad reciente del resolvedor',
  noResolverOps: 'Todavía no hay operaciones del resolvedor.',
  cacheModules_zero: '{{count}} módulos',
  cacheModules_one: '{{count}} módulo',
  cacheModules_two: '{{count}} módulos',
  cacheModules_few: '{{count}} módulos',
  cacheModules_many: '{{count}} módulos',
  cacheModules_other: '{{count}} módulos',
  cacheBytes: '{{bytes}} en el host del motor',
  clearCache: 'Vaciar caché',
  retryClear: 'Reintentar vaciado',
  dismiss: 'Descartar',
  checkCache: 'Comprobar la caché del motor',
  layoutNote:
    'Restablece las proporciones guardadas de los paneles divididos y el tamaño del panel de paquetes a los valores adaptables predeterminados. Los paneles actuales siguen funcionando; los valores se aplican cuando se vuelven a montar o redimensionar.',
  resetSplit: 'Restablecer paneles divididos',
  resetDock: 'Restablecer panel de paquetes',
  consolePlacement: 'Consola de paquetes en ventanas bajas',
  consolePlacementHint:
    'Automática abre la consola junto a la página cuando la ventana es ancha y mide menos de 480 píxeles de alto. Debajo de la página conserva todo el ancho.',
  consolePlacement_auto: 'Automática',
  consolePlacement_bottom: 'Debajo de la página',
  cmdConsolePlacement: 'Cambiar dónde se abre la consola de paquetes en ventanas bajas',
  notifyIntro:
    'Controles opcionales y explícitos para las notificaciones locales de reglas de traps y alertas de vigilancia.',
  notifyUnsupported:
    'Este host no admite notificaciones. Las de reglas y vigilancia permanecen desactivadas hasta que la plataforma ofrezca un adaptador de notificaciones.',
  trapNotify: 'Notificaciones de reglas de traps',
  trapNotifyHint:
    'Mostrar una notificación local cuando un trap recibido coincide con una regla guardada.',
  watchNotify: 'Notificaciones de alertas de vigilancia',
  watchNotifyHint:
    'Mostrar una notificación local cuando se dispara un umbral de vigilancia de una herramienta.',
  permissionState:
    'El permiso está {{notificationPermission}}. Habilitá las notificaciones explícitamente antes de cambiar sus opciones.',
  permissionGranted:
    'Permiso concedido. Las clases habilitadas pueden notificar sin pedir permiso desde eventos de traps o vigilancia.',
  requestPermission: 'Solicitar permiso de notificaciones',
  testNotification: 'Enviar notificación de prueba',
  resolverRoom: 'Sala de control del resolvedor',
  resolverRoomSubtitle: 'Privacidad, orden de fuentes, caché y evidencia externa',
  privacyHeading: 'Privacidad y automatización',
  resolverSettingsLoading: 'Cargando la configuración confirmada del resolvedor…',
  resolverSettingsFailed: 'No se pudo cargar la configuración del resolvedor. {{error}}',
  enableResolver: 'Habilitar el resolvedor',
  enableResolverHint: 'Permitir que la caché y las fuentes configuradas resuelvan módulos.',
  autoResolve: 'Resolver importaciones faltantes automáticamente',
  autoResolveHint:
    'Solo se ejecuta después de que una importación local informe dependencias faltantes.',
  externalConsent: 'Consentimiento de acceso externo',
  consentNote:
    'El consentimiento solo puede recordarse desde el aviso de divulgación. Revocalo acá cuando quieras.',
  revoke: 'Revocar',
  askEveryTime: 'Preguntar siempre',
  capsLoading: 'La información de capacidades del motor todavía se está cargando.',
  runtimeCaps: 'Capacidades de ejecución',
  runtimeCapsNote:
    'Las funciones específicas del host se declaran acá antes de que las usen las pantallas dependientes. Los estados de configuración o no disponibilidad dejan visible la próxima acción.',
  hostName: 'Host: {{host}}',
  available: 'Disponible',
  sourcePriority: 'Prioridad de fuentes',
  sourcePriorityNote:
    'La caché del motor siempre se consulta primero; las fuentes externas configuradas siguen en este orden.',
  addSource: 'Agregar fuente',
  testModule: 'Módulo de prueba',
  testModuleExample: 'IF-MIB',
  refresh: 'Actualizar',
  ackContinue: 'Aceptar y continuar',
  reconcileEngine: 'Conciliar con el motor',
  transferHeading: 'Importar / exportar fuentes personalizadas',
  transferNote:
    'Las exportaciones se censuran a propósito. Las credenciales quedan en el almacén de secretos del host del motor y deben ingresarse de nuevo en otro motor.',
  transferPlaceholder: 'El JSON exportado aparece acá, o pegá una configuración para importar…',
  generateExport: 'Generar exportación censurada',
  importPasted: 'Importar configuración pegada',
  desktopUpdates: 'Actualizaciones de escritorio',
  updatePrefLoading: 'Cargando la preferencia confirmada de actualizaciones…',
  updatePrefFailed: 'No se pudo cargar la preferencia de actualizaciones. {{error}}',
  autoCheck: 'Buscar actualizaciones automáticamente',
  autoCheckHint:
    'Desactivado por defecto. Al habilitarlo, las compilaciones de escritorio empaquetadas pueden contactar a GitHub Releases después del inicio.',
  savePreference: 'Guardar preferencia',
  checking: 'Buscando…',
  checkNow: 'Buscar ahora',
  downloadUpdate: 'Descargar actualización',
  restartInstall: 'Reiniciar e instalar',
  updaterNote:
    'Las compilaciones AppImage, NSIS y dmg usan este actualizador. deb/rpm se actualizan manualmente; Flatpak se actualiza mediante Flathub.',
  platformUpdates:
    'Las actualizaciones de la aplicación las gestiona el mecanismo de paquetes o tienda de esta plataforma.',
  toolsExportsHeading: 'Herramientas y exportaciones',
  toolsDefaultsNote:
    'Los valores predeterminados se usan al abrir una nueva exportación de monitoreo. Nunca agregan credenciales, direcciones de destino ni referencias a secretos en los archivos generados.',
  exportFormat: 'Formato predeterminado de exportación de monitoreo',
  exportName: 'Nombre de exportación predeterminado',
  exportPoll: 'Segundos de sondeo predeterminados (5–86400)',
  exportDescriptions: 'Incluir descripciones por defecto',
  exportDefaultsSaved:
    'Los valores predeterminados se guardan localmente y pueden cambiarse sin afectar los borradores confirmados.',
  portMapper: 'Mapeador de puertos de switch',
  portMapperNote:
    'Limitá localmente el trabajo de descubrimiento y el historial de instantáneas. Las filas de baja confianza quedan visibles por defecto, pero siempre se marcan como no autoritativas.',
  rowCap: 'Máximo de filas sin procesar (1.000–100.000)',
  staleThreshold: 'Umbral de evidencia desactualizada en ms (0–86400000)',
  snapshotRetention: 'Retención de instantáneas (1–100)',
  includeLowConfidence: 'Incluir filas de baja confianza por defecto',
  ciscoSnapshot: 'Instantánea de dispositivo Cisco',
  ciscoNote:
    'Elegí secciones independientes de solo lectura y dejá explícitos los límites de recolección. La falta de texto MIB propietario nunca desactiva los datos estándar de identidad o inventario.',
  rowsPerSection: 'Filas por sección (100–100000)',
  sectionTimeout: 'Tiempo de espera por sección en ms (1000–120000)',
  diffThreshold: 'Umbral de diferencia volátil % (0–100)',
  rawOids: 'Mostrar OID sin traducir en el detalle de la instantánea',
  mibWorkspace: 'Espacio de fuentes MIB',
  mibWorkspaceNote:
    'Ajustá la edición de borradores sin cambiar el catálogo activo. Los valores se limitan a rangos locales seguros.',
  autosaveDelay: 'Demora de autoguardado en ms (0–5000)',
  revisionRetention: 'Revisiones visibles conservadas (5–30)',
  nativeLimit: 'Límite del editor nativo en bytes (16 KiB–256 KiB)',
  diffDescriptions: 'Incluir descripciones en la diferencia predeterminada',
  nativeCap: 'Tope nativo {{nativeEditorLimitBytes}} KiB',
  loadError: 'ERROR DE CARGA',
  loadingCaps: 'CARGANDO',
  online: 'EN LÍNEA',
  disabledCaps: 'DESACTIVADO',
  expectedSources: 'Se esperaba un arreglo de fuentes exportadas.',
  importedSources_zero: 'Se importaron {{count}} definiciones de fuentes personalizadas.',
  importedSources_one: 'Se importó {{count}} definición de fuente personalizada.',
  importedSources_two: 'Se importaron {{count}} definiciones de fuentes personalizadas.',
  importedSources_few: 'Se importaron {{count}} definiciones de fuentes personalizadas.',
  importedSources_many: 'Se importaron {{count}} definiciones de fuentes personalizadas.',
  importedSources_other: 'Se importaron {{count}} definiciones de fuentes personalizadas.',
  exportReady: 'Exportación lista. Se excluyen contraseñas, tokens y encabezados secretos.',
  notifyNotSupported: 'Este host no admite notificaciones.',
  restartUnavailable: 'El reinicio de distribución no está disponible en este host.',
  cmdShowSection: 'Mostrar ajustes de {{label}}',
  cmdMotion: 'Preferencias: Movimiento',
  restarting: 'MIB Beacon se está reiniciando.',
  directionActive: 'La dirección del idioma seleccionado ya está activa.',
  permissionAlready: 'El permiso de notificaciones ya está concedido.',
  grantBeforeTest: 'Concedé el permiso de notificaciones antes de enviar una prueba.',
  testTitle: 'Notificación de prueba de MIB Beacon',
  testBody: 'La entrega de notificaciones locales funciona.',
  testSent: 'Notificación de prueba enviada',
  grantFirst: 'Primero concedé el permiso de notificaciones.',
  cmdResetSplit: 'Restablecer la distribución de paneles divididos',
  splitRestored: 'Se restauraron los valores predeterminados de los paneles divididos',
  confirmResetSplit: '¿Restablecer la distribución de paneles divididos?',
  splitSizesDefault: 'Los tamaños guardados de los paneles volverán a sus valores predeterminados.',
  cmdResetDock: 'Restablecer la distribución del panel de paquetes',
  dockRestored: 'Se restauraron los valores predeterminados del panel de paquetes',
  confirmResetDock: '¿Restablecer la distribución del panel de paquetes?',
  dockSizeDefault: 'El tamaño guardado del panel de paquetes volverá a su valor predeterminado.',
  cmdOpenDiagnostics: 'Abrir diagnósticos locales',
  cmdCheckUpdates: 'Buscar actualizaciones de la aplicación',
  updatesUnavailable: 'Las actualizaciones de la aplicación no están disponibles en este host.',
  updateRunning: 'Ya hay una búsqueda de actualizaciones en curso.',
  cmdSaveLive: 'Guardar la configuración de MIB en vivo',
  liveNoChanges: 'El alcance actual de MIB en vivo no tiene cambios sin guardar.',
  liveInvalid: 'La configuración de MIB en vivo no es válida.',
  confirmSaveLive: '¿Guardar la configuración de MIB en vivo?',
  cmdCancelLive: 'Cancelar los cambios de MIB en vivo',
  liveNoDraft: 'El alcance actual de MIB en vivo no tiene un borrador que cancelar.',
  cmdRetryLive: 'Reintentar el cambio de MIB en vivo',
  liveNoRejected: 'El alcance actual de MIB en vivo no tiene un cambio rechazado que reintentar.',
  confirmRetryLive: '¿Reintentar el cambio de MIB en vivo?',
  cmdReconcileLive: 'Conciliar la configuración de MIB en vivo',
  liveNotUncertain: 'El alcance actual de MIB en vivo no está en estado incierto.',
  cmdAckLive: 'Aceptar el rechazo de MIB en vivo',
  liveNoAck: 'El alcance actual de MIB en vivo no tiene un rechazo que aceptar.',
  confirmAckLive: '¿Aceptar y continuar con la configuración de MIB en vivo?',
  cmdSaveUpdatePref: 'Guardar la preferencia de actualizaciones',
  updateNoChange: 'La preferencia de actualizaciones no tiene cambios sin guardar.',
  confirmSaveUpdate: '¿Guardar la preferencia de actualizaciones?',
  cmdCancelUpdate: 'Cancelar el cambio de preferencia de actualizaciones',
  updateNoDraft: 'La preferencia de actualizaciones no tiene un borrador que cancelar.',
  cmdRetryUpdate: 'Reintentar el cambio de preferencia de actualizaciones',
  updateNoRejected:
    'La preferencia de actualizaciones no tiene un cambio rechazado que reintentar.',
  confirmRetryUpdate: '¿Reintentar el cambio de preferencia de actualizaciones?',
  cmdReconcileUpdate: 'Conciliar la preferencia de actualizaciones',
  updateNotUncertain: 'La preferencia de actualizaciones no está en estado incierto.',
  cmdAckUpdate: 'Aceptar el rechazo de la preferencia de actualizaciones',
  updateNoAck: 'La preferencia de actualizaciones no tiene un rechazo que aceptar.',
  cmdSaveResolver: 'Guardar la configuración del resolvedor',
  resolverNoChanges: 'La configuración del resolvedor no tiene cambios sin guardar.',
  confirmSaveResolver: '¿Guardar la configuración del resolvedor?',
  cmdCancelResolver: 'Cancelar los cambios del resolvedor',
  resolverNoDraft: 'La configuración del resolvedor no tiene un borrador que cancelar.',
  cmdRetryResolver: 'Reintentar el cambio del resolvedor',
  resolverNoRejected:
    'La configuración del resolvedor no tiene un cambio rechazado que reintentar.',
  confirmRetryResolver: '¿Reintentar el cambio del resolvedor?',
  cmdReconcileResolver: 'Conciliar la configuración del resolvedor',
  resolverNotUncertain: 'La configuración del resolvedor no está en estado incierto.',
  cmdAckResolver: 'Aceptar el rechazo del resolvedor',
  resolverNoAck: 'La configuración del resolvedor no tiene un rechazo que aceptar.',
  cmdSaveRetention: 'Guardar el límite de retención de paquetes',
  retentionNoChange: 'La retención de paquetes no tiene cambios sin guardar.',
  retentionInvalid: 'La retención de paquetes no es válida.',
  confirmSaveRetention: '¿Guardar el límite de retención de paquetes?',
  cmdCancelRetention: 'Cancelar el cambio de retención de paquetes',
  retentionNoDraft: 'La retención de paquetes no tiene un borrador que cancelar.',
  cmdRetryRetention: 'Reintentar el cambio de retención de paquetes',
  retentionNoRejected: 'La retención de paquetes no tiene un cambio rechazado que reintentar.',
  confirmRetryRetention: '¿Reintentar el cambio de retención de paquetes?',
  cmdReconcileRetention: 'Conciliar la retención de paquetes',
  retentionNotUncertain: 'La retención de paquetes no está en estado incierto.',
  cmdAckRetention: 'Aceptar el rechazo de la retención de paquetes',
  retentionNoAck: 'La retención de paquetes no tiene un rechazo que aceptar.',
  themesInstalled_zero: 'Se instalaron {{count}} temas',
  themesInstalled_one: 'Se instaló {{count}} tema',
  themesInstalled_two: 'Se instalaron {{count}} temas',
  themesInstalled_few: 'Se instalaron {{count}} temas',
  themesInstalled_many: 'Se instalaron {{count}} temas',
  themesInstalled_other: 'Se instalaron {{count}} temas',
  themeUnsafePath: 'Ruta de archivo no segura: {{path}}.',
  themeTooLarge: '{{name}} supera el límite de seguridad de {{VSCODE_THEME_MAX_BYTES}} bytes.',
  vsixBadZip: 'Directorio ZIP del VSIX no válido.',
  vsixZip64: 'No se admiten archivos VSIX ZIP64.',
  vsixTooMany: 'El VSIX contiene más de {{maxEntries}} entradas.',
  vsixBadBounds: 'Límites del directorio ZIP del VSIX no válidos.',
  vsixBadEntry: 'Entrada del directorio ZIP del VSIX no válida.',
  vsixEncrypted: 'No se admiten entradas VSIX cifradas.',
  vsixZip64Entry: 'No se admiten entradas VSIX ZIP64.',
  vsixEntryBounds: 'Límites de entrada del directorio ZIP del VSIX no válidos.',
  vsixExpanded: 'Los datos expandidos del VSIX superan el límite de seguridad.',
  vsixDirSize: 'Tamaño del directorio ZIP del VSIX no válido.',
  vsixRatio: 'La relación de compresión del VSIX supera el límite de seguridad.',
  vsixBytes: 'El VSIX supera el límite de seguridad de {{maxArchiveBytes}} bytes.',
  vsixInvalid: 'Archivo VSIX no válido o no compatible: {{value}}',
  vsixNoPackage: 'El VSIX no contiene un package.json de extensión.',
  vsixPackageBig: 'El package.json del VSIX es demasiado grande.',
  vsixPackageJson: 'El package.json del VSIX no es JSON válido.',
  vsixNoThemes: 'El VSIX no declara temas de color.',
  vsixManyThemes: 'El VSIX declara demasiados temas de color.',
  themeBadContribution: 'Se ignoró una contribución de tema no válida.',
  themeNoPath: 'Se ignoró una contribución de tema sin una ruta válida.',
  themeMissingFile: 'La contribución de tema {{contributedPath}} falta o no es válida.',
  vsixNoUsable: 'El VSIX no tiene temas de color utilizables.',
  themeNoLicense: 'La extensión no declara una licencia.',
  themeChooseFile: 'Elegí un archivo .json, .jsonc o un .vsix solo de temas de VS Code.',
  dragSource: 'Arrastrá {{name}} para cambiar la prioridad de la fuente',
  dragSourceHint:
    'Arrastrá en vertical; con teclado o lector de pantalla usá los botones de flecha',
  moveEarlier: 'Subir {{name}}',
  moveLater: 'Bajar {{name}}',
  builtIn: 'integrada',
  foundAt: 'Encontrado en {{location}}',
  httpStatus: ' · HTTP {{httpStatus}}',
  alwaysFirst: 'SIEMPRE PRIMERO',
  enableSource: 'Habilitar {{name}}',
  testing: 'Probando…',
  testSource: 'Probar',
  edit: 'Editar',
  previewJsonOnly: 'La vista previa solo está disponible para catálogos JSON.',
  editSource: 'Editar fuente personalizada',
  moveNeedsCredentials:
    'Al cambiar el servidor, el puerto o el protocolo hay que volver a ingresar las credenciales guardadas.',
  newSource: 'Nueva fuente personalizada',
  connectCatalog: 'Conectá un catálogo',
  sourceType: 'Tipo de fuente',
  sourceId: 'ID de la fuente',
  displayName: 'Nombre visible',
  urlTemplate: 'Plantilla de URL',
  fixedExtension: 'Extensión fija',
  moduleRegex: 'Regex de módulo (opcional)',
  webdavUrl: 'URL base de WebDAV',
  remoteRoot: 'Raíz remota',
  webdavNote:
    'La exploración WebDAV se limita a un nivel de directorio; las rutas quedan dentro de esta raíz y nunca ejecutan contenido remoto.',
  host: 'Host',
  port: 'Puerto',
  transportSecurity: 'Seguridad de transporte',
  explicitFtps: 'FTPS explícito',
  anonymous: 'Anónimo',
  ftpsMobile:
    'FTPS explícito no está disponible en móviles porque no se admite la verificación de certificado ni de nombre de host. Usá FTP o configurá esta fuente en un motor host Node/Electron.',
  username: 'Usuario',
  password: 'Contraseña',
  keepExisting: 'Dejalo vacío para conservar el actual',
  pathTemplate: 'Plantilla de ruta',
  credentialType: 'Tipo de credencial',
  privateKey: 'Clave privada',
  sshPassword: 'Contraseña SSH (solo escritura)',
  storedKeep: 'Guardado de forma segura · dejalo vacío para conservarlo',
  privateKeyWrite: 'Clave privada (solo escritura)',
  passphrase: 'Frase de contraseña (solo escritura, opcional)',
  credentialWillClear: 'LA CREDENCIAL SE BORRARÁ',
  credentialStored: 'CREDENCIAL GUARDADA',
  keepCredential: 'Conservar la credencial guardada',
  clearCredential: 'Borrar la credencial guardada',
  scpTemplate: 'Plantilla de ruta SCP',
  hostFingerprint: 'Huella SHA-256 fijada de la clave del host',
  fingerprintPlaceholder: 'huella en base64, sin sha256:',
  catalogUrl: 'URL del catálogo',
  urlJsonPath: 'JSONPath de URL',
  nameJsonPath: 'JSONPath de nombre (opcional)',
  indexRefresh: 'Días de actualización del índice',
  fetchingPreview: 'Obteniendo vista previa…',
  previewMapping: 'Previsualizar el mapeo del catálogo',
  previewLiveNote: 'La vista previa usa el endpoint del catálogo en vivo sin guardar esta fuente.',
  livePreview: 'Vista previa del catálogo en vivo',
  noMapped: 'El catálogo no devolvió entradas mapeadas.',
  rawSnippet: 'FRAGMENTO JSON SIN PROCESAR (PRIMEROS 4 KIB)',
  owner: 'Propietario',
  repository: 'Repositorio',
  branch: 'Rama',
  pathPrefix: 'Prefijo de ruta',
  githubToken: 'Token de GitHub (opcional)',
  optionalToken: 'Token opcional',
  tokenWillClear: 'EL TOKEN SE BORRARÁ',
  tokenStored: 'TOKEN GUARDADO',
  keepToken: 'Conservar el token guardado',
  clearToken: 'Borrar el token guardado',
  treeRefresh: 'Días de actualización del árbol',
  retryRejected: 'Reintentar el cambio rechazado',
  ackResume: 'Aceptar y reanudar el guardado en cola',
  saving: 'Guardando…',
  saveSource: 'Guardar fuente',
  working: 'Procesando…',
  deleteSource: 'Eliminar fuente',
  deleteSourceConfirm: '¿Eliminar {{name}}? No se puede deshacer.',
  confirmDelete: 'Eliminar definitivamente',
  keepSource: 'Conservar fuente',
  authentication: 'Autenticación',
  noAuth: 'Sin autenticación',
  basicAuth: 'Autenticación básica',
  publicHeaders: 'Encabezados públicos (JSON)',
  secretHeaders: 'Encabezados secretos (JSON)',
  headersStoredHint:
    '{{storedSecretHeaders}} encabezado(s) secreto(s) guardado(s) · ingresá JSON para reemplazar',
  headersWillClear: 'LOS ENCABEZADOS SE BORRARÁN',
  headersStored: '{{storedSecretHeaders}} ENCABEZADO(S) SECRETO(S) GUARDADO(S)',
  keepHeaders: 'Conservar los encabezados guardados',
  clearHeaders: 'Borrar los encabezados guardados',
  errIdName: 'El ID y el nombre de la fuente son obligatorios.',
  errHttpTemplate: 'La plantilla de URL HTTP debe contener @mib@.',
  errFtp: 'Se requieren el host FTP y una ruta que contenga @mib@.',
  errFtpsMobile:
    'FTPS explícito no está disponible en móviles porque no se admite la verificación de certificado ni de nombre de host.',
  errSsh: 'Se requieren el host SSH, el usuario y la raíz.',
  errFingerprint: 'Confirmá la huella SHA-256 observada de la clave del host SSH antes de guardar.',
  errScp: 'La plantilla de ruta SCP debe contener @mib@.',
  errCatalog: 'Se requieren la URL del catálogo y el JSONPath de URL.',
  errWebdav: 'Se requieren la URL base de WebDAV y la raíz remota.',
  errWebdavScheme: 'La URL base de WebDAV debe usar HTTP o HTTPS.',
  errGithub: 'Se requieren el propietario, el repositorio y la rama de GitHub.',
  errHeaders: 'Los encabezados deben ser un objeto JSON con valores de texto.',
  privateCache: 'Caché privada del motor direccionada por contenido',
  kindHttp: 'Plantilla HTTP',
  kindJson: 'Catálogo JSON',
  kindGithub: 'Árbol de GitHub',
  lastUsed: 'Último uso {{when}}',
  neverUsed: 'Nunca usada',
  noResult: 'Sin resultado',
  cacheHits_zero: '{{count}} aciertos de caché',
  cacheHits_one: '{{count}} acierto de caché',
  cacheHits_two: '{{count}} aciertos de caché',
  cacheHits_few: '{{count}} aciertos de caché',
  cacheHits_many: '{{count}} aciertos de caché',
  cacheHits_other: '{{count}} aciertos de caché',
  cisco_inventory: 'Inventario',
  cisco_sensors: 'Sensores',
  cisco_memory: 'Memoria',
  cisco_software: 'Programas',
  cisco_neighbors: 'Vecinos',
  cisco_stack: 'Pila',
  currentVersion: 'Actual {{version}}',
  availableVersion: 'disponible {{version}}',
  cisco_identity: 'Identidad',
  kwMotion: 'apariencia, accesibilidad, movimiento reducido, animación',
  kwDirection: 'ajustes, idioma, región, rtl, ltr, reiniciar',
  kwNotify: 'ajustes, notificación, prueba, alerta',
  kwDiagnostics: 'diagnóstico, soporte, incidencia',
  cisco_cpu: 'CPU',
  themeNoPicker: 'No hay un selector de temas nativo configurado.',
  themeFileTooBig: '{{name}} supera el límite de tamaño para importar temas.',
  infoUncertain: 'El host no respondió: {{reason}}. Se volverá a consultar en breve.',
  graphsHeading: 'Gráficos',
  graphRange: 'Rango de tiempo predeterminado de los gráficos',
  refresh_adaptive: 'Adaptativa',
  refresh_fixed: 'Fija',
  refresh_manual: 'Actualización manual',
  diskPhase_error: 'fallido',
  diskPhase_uncertain: 'con resultado desconocido',
  permission_default: 'sin solicitar',
  permission_denied: 'denegado',
  permission_unsupported: 'no admitido',
  permission_granted: 'concedido',
};

export const settingsPagesPt: SettingsPagesMessages = {
  liveIntro: 'Padrões globais seguros com substituições opcionais para cada agente salvo.',
  liveAgentOverride: 'SUBSTITUIÇÃO DO AGENTE',
  liveGlobalDefault: 'PADRÃO GLOBAL',
  liveStatus_confirmed: 'Salvo e confirmado.',
  liveStatus_dirty: 'Há alterações não salvas.',
  liveStatus_queued: 'Salvamento na fila.',
  liveStatus_updating: 'Salvando…',
  liveStatus_success: 'Salvo com sucesso.',
  'liveStatus_error-reverted':
    'Salvamento rejeitado; os últimos valores confirmados foram restaurados. {{reason}}',
  liveStatus_uncertain:
    'Resultado do salvamento incerto; verificando as configurações remotas. {{reason}}',
  liveStatus_conflict: 'As configurações remotas diferem dos valores enviados. {{reason}}',
  liveBoolean_auto: 'automático',
  liveBoolean_switch: 'chave',
  liveBoolean_select: 'lista',
  resolverStatus_uncertain:
    'Resultado do salvamento incerto; verifique as configurações remotas. {{reason}}',
  prefStatus_confirmed: 'Salvo e confirmado.',
  prefStatus_dirty: 'Há uma alteração de preferência não salva.',
  prefStatus_queued: 'Salvamento da preferência na fila.',
  prefStatus_updating: 'Salvando a preferência…',
  prefStatus_success: 'Preferência salva com sucesso.',
  'prefStatus_error-reverted':
    'Preferência rejeitada; o último valor confirmado foi restaurado. {{reason}}',
  prefStatus_uncertain: 'Resultado da preferência incerto; verifique o valor remoto. {{reason}}',
  prefStatus_conflict: 'A preferência remota difere do valor enviado. {{reason}}',
  prefNoAuthority: 'O aplicativo de desktop não retornou uma preferência de atualização confiável.',
  prefHostRejected: 'O aplicativo de desktop rejeitou a alteração de preferência.',
  retentionStatus_confirmed: 'Salvo e confirmado.',
  retentionStatus_dirty: 'Há uma alteração de retenção não salva.',
  retentionStatus_queued: 'Salvamento da retenção na fila.',
  retentionStatus_updating: 'Salvando a retenção…',
  retentionStatus_success: 'Retenção salva com sucesso.',
  'retentionStatus_error-reverted':
    'Retenção rejeitada; o último valor confirmado foi restaurado. {{reason}}',
  retentionStatus_uncertain:
    'Resultado da retenção incerto; verifique o estado do motor. {{reason}}',
  retentionStatus_conflict: 'A retenção do motor difere do valor enviado. {{reason}}',
  retentionDiffers: 'O motor retornou um valor de retenção diferente.',
  retentionDegraded: 'A persistência de pacotes continua degradada.',
  cacheStatus_confirmed: 'Estado do cache confirmado.',
  cacheStatus_queued: 'Limpeza do cache na fila.',
  cacheStatus_updating: 'Limpando o cache de dependências…',
  cacheStatus_success: 'Cache de dependências limpo com sucesso.',
  'cacheStatus_error-reverted':
    'Limpeza rejeitada; o último cache confirmado foi restaurado. {{reason}}',
  cacheStatus_uncertain: 'Resultado da limpeza incerto; verifique o cache do motor. {{reason}}',
  cacheStatus_conflict:
    'O cache do motor entra em conflito com a solicitação de limpeza. {{reason}}',
  cacheDiffers: 'O cache do motor difere da limpeza enviada e do último estado confirmado.',
  cacheStillFull: 'O motor aceitou a limpeza, mas ainda informa entradas em cache.',
  engineDestination: 'Motor conectado',
  desktopDestination: 'Motor de desktop neste computador',
  lanDestination: 'Servidor LAN em {{host}}',
  switchMapNeedsTwo: 'São necessárias pelo menos duas capturas do mapa do switch.',
  vsThemeTooLarge: 'O tema excede o limite de segurança de {{limit}} bytes.',
  vsThemeBadJson: 'JSONC do tema inválido: {{detail}}.',
  vsThemeNotObject: 'Um tema do VS Code deve ser um objeto JSON.',
  vsThemeName: 'O nome do tema deve ser um texto de no máximo 120 caracteres.',
  vsThemeIncludePath: 'A inclusão do tema deve ser um caminho relativo seguro.',
  vsThemeColors: 'As cores do tema devem ser um objeto.',
  vsThemeDepth: 'A profundidade de inclusões do tema excede {{limit}}.',
  vsThemeIncludeUnsafe: 'A inclusão do tema não é segura.',
  vsThemeCycle: 'Foi detectado um ciclo nas inclusões do tema.',
  liveName_refreshIntervalMs: 'Intervalo de atualização',
  liveName_staleAfterMs: 'Prazo de obsolescência',
  liveName_writeDebounceMs: 'Atraso de envio das alterações',
  liveName_documentAutoCollapseThreshold: 'Limite de recolhimento automático',
  liveName_maximumUploadBytes: 'Máximo de bytes preparados para envio',
  liveScope: 'Escopo da configuração',
  liveGlobalDefaults: 'Padrões globais',
  liveResetOverrides: 'Redefinir as substituições do agente',
  liveScopeFailed: 'Não foi possível carregar este escopo: {{error}}',
  liveLoading: 'Carregando as configurações confirmadas de MIB ao vivo…',
  liveRetryLoading: 'Tentar carregar novamente',
  liveRefreshStrategy: 'Estratégia de atualização',
  liveInterval: 'Intervalo de atualização (ms)',
  liveStaleAfter: 'Desatualizado após (ms)',
  livePauseHidden: 'Pausar a consulta adaptativa quando oculto',
  livePauseHiddenHint:
    'Evite carga em segundo plano no dispositivo quando o espaço de MIB ao vivo não estiver visível.',
  liveWorkers: 'Trabalhadores de varredura',
  liveSequential: '1 · sequencial',
  liveConcurrent: '{{scanConcurrency}} · em paralelo',
  liveConcurrentNote:
    'Varreduras paralelas abrem várias sessões SNMP com este agente. Reduza o valor se o dispositivo descartar requisições ou ficar limitado pela CPU.',
  liveShowReadOnly: 'Mostrar objetos somente leitura',
  liveShowReadOnlyHint:
    'Desativado mantém a árvore focada em valores editáveis. Valores bloqueados continuam disponíveis quando ativado.',
  liveWriteTrigger: 'Gatilho de escrita',
  liveConfirmSet: 'Confirmar cada Set',
  liveSendBlur: 'Enviar ao sair do campo',
  liveSendChange: 'Enviar ao alterar',
  liveDebounce: 'Atraso de alterações (0–2000 ms)',
  liveVerifySets: 'Verificar os Set bem-sucedidos',
  liveVerifySetsHint: 'Ler o valor no dispositivo antes de mostrar a edição como confirmada.',
  liveTwoState: 'Valores de dois estados',
  livePreferFormatted: 'Preferir valores formatados',
  livePreferFormattedHint: 'Usar rótulos enum e DISPLAY-HINT preservando os valores brutos abaixo.',
  liveAutoCollapse: 'Recolher o objeto após estas instâncias',
  liveFileTransfer: 'Ativar fluxos de transferência de arquivos gerenciada',
  liveFileTransferHint:
    'Necessário para adaptadores de fabricantes que preparam um arquivo fora da mensagem SNMP. Desativado por padrão.',
  liveMaxUpload: 'Máximo de bytes de envio preparado',
  saveChanges: 'Salvar alterações',
  cancelRevert: 'Cancelar / reverter',
  retry: 'Tentar novamente',
  acknowledge: 'Confirmar ciência',
  checkRemote: 'Verificar o valor remoto',
  aboutHeading: 'Sobre o MIB Beacon',
  version: 'Versão {{version}}',
  copyright:
    'Copyright dos colaboradores da LibreStatic. Licenciado sob {{license}}. Este software não tem garantia.',
  sourceForVersion: 'Código-fonte desta versão exata',
  hideLicenses: 'Ocultar licenças de dependências',
  showLicenses: 'Licenças de dependências ({{length}})',
  buildExclusions:
    'Exclusões usadas apenas na compilação são registradas no inventário gerado e não são vinculadas aos aplicativos publicados.',
  packetStorage: 'Armazenamento de captura de pacotes',
  packetStorageNote:
    'O console ao vivo mantém um fluxo limitado em RAM. Os registros finais de pacotes também são gravados como texto JSON Lines rotativo até este limite; 0 desativa a persistência em disco.',
  retentionLoading: 'Carregando o status confirmado de retenção de pacotes…',
  retentionFailed: 'Não foi possível carregar a retenção de pacotes. {{error}}',
  retentionLabel: 'Retenção (MiB, 0–256)',
  saveLimit: 'Salvar limite',
  openConsole: 'Abrir o console de pacotes',
  retryingDisk: 'Repetindo gravações em disco…',
  retryDisk: 'Repetir gravações em disco',
  diskRetryStatus: 'Nova tentativa de gravação em disco {{phase}}. {{error}}',
  persisted: '{{value}} MiB persistidos',
  rawSnmpWarning:
    'O SNMP bruto pode conter community strings e valores sem criptografia. Exportações PCAPNG mantêm os bytes UDP exatos e marcam nos comentários do pacote os cabeçalhos IP/UDP reconstruídos.',
  resolverActivity: 'Atividade recente do resolvedor',
  noResolverOps: 'Ainda não há operações do resolvedor.',
  cacheModules_zero: '{{count}} módulos',
  cacheModules_one: '{{count}} módulo',
  cacheModules_two: '{{count}} módulos',
  cacheModules_few: '{{count}} módulos',
  cacheModules_many: '{{count}} módulos',
  cacheModules_other: '{{count}} módulos',
  cacheBytes: '{{bytes}} no host do mecanismo',
  clearCache: 'Limpar cache',
  retryClear: 'Tentar limpar novamente',
  dismiss: 'Dispensar',
  checkCache: 'Verificar o cache do mecanismo',
  layoutNote:
    'Redefine as proporções salvas dos painéis divididos e o tamanho do painel de pacotes para os padrões responsivos. Os painéis atuais continuam funcionando; os padrões se aplicam quando são remontados ou redimensionados.',
  resetSplit: 'Redefinir painéis divididos',
  resetDock: 'Redefinir painel de pacotes',
  consolePlacement: 'Console de pacotes em janelas baixas',
  consolePlacementHint:
    'Automático abre o console ao lado da página quando a janela é larga e tem menos de 480 pixels de altura. Abaixo da página mantém toda a largura.',
  consolePlacement_auto: 'Automático',
  consolePlacement_bottom: 'Abaixo da página',
  cmdConsolePlacement: 'Alterar onde o console de pacotes abre em janelas baixas',
  notifyIntro:
    'Controles opcionais e explícitos para notificações locais de regras de traps e alertas de observação.',
  notifyUnsupported:
    'Este host não oferece suporte a notificações. As de regras e observação ficam desativadas até que a plataforma forneça um adaptador de notificações.',
  trapNotify: 'Notificações de regras de traps',
  trapNotifyHint:
    'Mostrar uma notificação local quando um trap recebido corresponder a uma regra salva.',
  watchNotify: 'Notificações de alertas de observação',
  watchNotifyHint:
    'Mostrar uma notificação local quando um limite de observação de ferramenta for atingido.',
  permissionState:
    'A permissão está {{notificationPermission}}. Ative as notificações explicitamente antes de alterar as opções.',
  permissionGranted:
    'Permissão concedida. As classes ativadas podem notificar sem pedir permissão a partir de eventos de traps ou observação.',
  requestPermission: 'Solicitar permissão de notificações',
  testNotification: 'Enviar notificação de teste',
  resolverRoom: 'Sala de controle do resolvedor',
  resolverRoomSubtitle: 'Privacidade, ordem das fontes, cache e evidências externas',
  privacyHeading: 'Privacidade e automação',
  resolverSettingsLoading: 'Carregando as configurações confirmadas do resolvedor…',
  resolverSettingsFailed: 'Não foi possível carregar as configurações do resolvedor. {{error}}',
  enableResolver: 'Ativar o resolvedor',
  enableResolverHint: 'Permitir que o cache e as fontes configuradas resolvam módulos.',
  autoResolve: 'Resolver importações ausentes automaticamente',
  autoResolveHint:
    'Executa somente depois que uma importação local informar dependências ausentes.',
  externalConsent: 'Consentimento de acesso externo',
  consentNote:
    'O consentimento só pode ser lembrado a partir do aviso de divulgação. Revogue-o aqui quando quiser.',
  revoke: 'Revogar',
  askEveryTime: 'Perguntar sempre',
  capsLoading: 'As informações de recursos do mecanismo ainda estão carregando.',
  runtimeCaps: 'Recursos de execução',
  runtimeCapsNote:
    'Os recursos específicos do host são declarados aqui antes que as telas dependentes tentem usá-los. Estados de configuração e indisponibilidade mantêm a próxima ação visível.',
  hostName: 'Host: {{host}}',
  available: 'Disponível',
  sourcePriority: 'Prioridade das fontes',
  sourcePriorityNote:
    'O cache do mecanismo é sempre consultado primeiro; as fontes externas configuradas seguem nesta ordem.',
  addSource: 'Adicionar fonte',
  testModule: 'Módulo de teste',
  testModuleExample: 'IF-MIB',
  refresh: 'Atualizar',
  ackContinue: 'Confirmar e continuar',
  reconcileEngine: 'Reconciliar com o mecanismo',
  transferHeading: 'Importar / exportar fontes personalizadas',
  transferNote:
    'As exportações são redigidas de propósito. As credenciais permanecem no cofre de segredos do host do mecanismo e precisam ser informadas novamente em outro mecanismo.',
  transferPlaceholder: 'O JSON exportado aparece aqui, ou cole uma configuração para importar…',
  generateExport: 'Gerar exportação redigida',
  importPasted: 'Importar configuração colada',
  desktopUpdates: 'Atualizações para desktop',
  updatePrefLoading: 'Carregando a preferência confirmada de atualização…',
  updatePrefFailed: 'Não foi possível carregar a preferência de atualização. {{error}}',
  autoCheck: 'Verificar atualizações automaticamente',
  autoCheckHint:
    'Desativado por padrão. Ao ativar, as versões de desktop empacotadas podem contatar o GitHub Releases após a inicialização.',
  savePreference: 'Salvar preferência',
  checking: 'Verificando…',
  checkNow: 'Verificar agora',
  downloadUpdate: 'Baixar atualização',
  restartInstall: 'Reiniciar e instalar',
  updaterNote:
    'Versões AppImage, NSIS e dmg usam este atualizador. deb/rpm são atualizados manualmente; o Flatpak atualiza pelo Flathub.',
  platformUpdates:
    'As atualizações do aplicativo são gerenciadas pelo mecanismo de pacotes ou loja desta plataforma.',
  toolsExportsHeading: 'Ferramentas e exportações',
  toolsDefaultsNote:
    'Os padrões são usados ao abrir uma nova exportação de monitoramento. Eles nunca adicionam credenciais, endereços de destino nem referências a segredos nos arquivos gerados.',
  exportFormat: 'Formato padrão de exportação de monitoramento',
  exportName: 'Nome de exportação padrão',
  exportPoll: 'Segundos de consulta padrão (5–86400)',
  exportDescriptions: 'Incluir descrições por padrão',
  exportDefaultsSaved:
    'Os padrões são salvos localmente e podem ser alterados sem afetar rascunhos confirmados.',
  portMapper: 'Mapeador de portas de switch',
  portMapperNote:
    'Limite localmente o trabalho de descoberta e o histórico de instantâneos. Linhas de baixa confiança ficam visíveis por padrão, mas são sempre marcadas como não autoritativas.',
  rowCap: 'Limite de linhas brutas (1.000–100.000)',
  staleThreshold: 'Limite de evidência desatualizada em ms (0–86400000)',
  snapshotRetention: 'Retenção de instantâneos (1–100)',
  includeLowConfidence: 'Incluir linhas de baixa confiança por padrão',
  ciscoSnapshot: 'Instantâneo de dispositivo Cisco',
  ciscoNote:
    'Escolha seções independentes somente leitura e mantenha os limites de coleta explícitos. A falta de texto MIB proprietário nunca desativa os dados padrão de identidade ou inventário.',
  rowsPerSection: 'Linhas por seção (100–100000)',
  sectionTimeout: 'Tempo limite da seção em ms (1000–120000)',
  diffThreshold: 'Limite de diferença volátil % (0–100)',
  rawOids: 'Mostrar OIDs brutos no detalhe do instantâneo',
  mibWorkspace: 'Espaço de fontes MIB',
  mibWorkspaceNote:
    'Ajuste a edição de rascunhos sem alterar o catálogo ativo. Os valores são restritos a limites locais seguros.',
  autosaveDelay: 'Atraso do salvamento automático em ms (0–5000)',
  revisionRetention: 'Retenção de revisões visíveis (5–30)',
  nativeLimit: 'Limite do editor nativo em bytes (16 KiB–256 KiB)',
  diffDescriptions: 'Incluir descrições na comparação padrão',
  nativeCap: 'Limite nativo {{nativeEditorLimitBytes}} KiB',
  loadError: 'ERRO DE CARGA',
  loadingCaps: 'CARREGANDO',
  online: 'CONECTADO',
  disabledCaps: 'DESATIVADO',
  expectedSources: 'Era esperada uma matriz de fontes exportadas.',
  importedSources_zero: '{{count}} definições de fontes personalizadas importadas.',
  importedSources_one: '{{count}} definição de fonte personalizada importada.',
  importedSources_two: '{{count}} definições de fontes personalizadas importadas.',
  importedSources_few: '{{count}} definições de fontes personalizadas importadas.',
  importedSources_many: '{{count}} definições de fontes personalizadas importadas.',
  importedSources_other: '{{count}} definições de fontes personalizadas importadas.',
  exportReady: 'Exportação pronta. Senhas, tokens e cabeçalhos secretos são excluídos.',
  notifyNotSupported: 'Este host não oferece suporte a notificações.',
  restartUnavailable: 'A reinicialização de layout não está disponível neste host.',
  cmdShowSection: 'Mostrar configurações de {{label}}',
  cmdMotion: 'Preferências: Movimento',
  restarting: 'O MIB Beacon está reiniciando.',
  directionActive: 'A direção do idioma selecionado já está ativa.',
  permissionAlready: 'A permissão de notificações já foi concedida.',
  grantBeforeTest: 'Conceda a permissão de notificações antes de enviar um teste.',
  testTitle: 'Notificação de teste do MIB Beacon',
  testBody: 'A entrega de notificações locais está funcionando.',
  testSent: 'Notificação de teste enviada',
  grantFirst: 'Conceda primeiro a permissão de notificações.',
  cmdResetSplit: 'Redefinir o layout dos painéis divididos',
  splitRestored: 'Padrões dos painéis divididos restaurados',
  confirmResetSplit: 'Redefinir o layout dos painéis divididos?',
  splitSizesDefault: 'Os tamanhos salvos dos painéis voltarão aos padrões.',
  cmdResetDock: 'Redefinir o layout do painel de pacotes',
  dockRestored: 'Padrões do painel de pacotes restaurados',
  confirmResetDock: 'Redefinir o layout do painel de pacotes?',
  dockSizeDefault: 'O tamanho salvo do painel de pacotes voltará ao padrão.',
  cmdOpenDiagnostics: 'Abrir diagnósticos locais',
  cmdCheckUpdates: 'Verificar atualizações do aplicativo',
  updatesUnavailable: 'Atualizações do aplicativo não estão disponíveis neste host.',
  updateRunning: 'Já há uma verificação de atualização em andamento.',
  cmdSaveLive: 'Salvar as configurações de MIB ao vivo',
  liveNoChanges: 'O escopo atual de MIB ao vivo não tem alterações não salvas.',
  liveInvalid: 'As configurações de MIB ao vivo são inválidas.',
  confirmSaveLive: 'Salvar as configurações de MIB ao vivo?',
  cmdCancelLive: 'Cancelar as alterações de MIB ao vivo',
  liveNoDraft: 'O escopo atual de MIB ao vivo não tem rascunho para cancelar.',
  cmdRetryLive: 'Tentar novamente a alteração de MIB ao vivo',
  liveNoRejected: 'O escopo atual de MIB ao vivo não tem alteração rejeitada para repetir.',
  confirmRetryLive: 'Tentar novamente a alteração de MIB ao vivo?',
  cmdReconcileLive: 'Reconciliar as configurações de MIB ao vivo',
  liveNotUncertain: 'O escopo atual de MIB ao vivo não está incerto.',
  cmdAckLive: 'Reconhecer a rejeição de MIB ao vivo',
  liveNoAck: 'O escopo atual de MIB ao vivo não tem rejeição a reconhecer.',
  confirmAckLive: 'Reconhecer e retomar as configurações de MIB ao vivo?',
  cmdSaveUpdatePref: 'Salvar a preferência de atualização',
  updateNoChange: 'A preferência de atualização não tem alterações não salvas.',
  confirmSaveUpdate: 'Salvar a preferência de atualização?',
  cmdCancelUpdate: 'Cancelar a alteração da preferência de atualização',
  updateNoDraft: 'A preferência de atualização não tem rascunho para cancelar.',
  cmdRetryUpdate: 'Tentar novamente a alteração da preferência de atualização',
  updateNoRejected: 'A preferência de atualização não tem alteração rejeitada para repetir.',
  confirmRetryUpdate: 'Tentar novamente a alteração da preferência de atualização?',
  cmdReconcileUpdate: 'Reconciliar a preferência de atualização',
  updateNotUncertain: 'A preferência de atualização não está incerta.',
  cmdAckUpdate: 'Reconhecer a rejeição da preferência de atualização',
  updateNoAck: 'A preferência de atualização não tem rejeição a reconhecer.',
  cmdSaveResolver: 'Salvar as configurações do resolvedor',
  resolverNoChanges: 'As configurações do resolvedor não têm alterações não salvas.',
  confirmSaveResolver: 'Salvar as configurações do resolvedor?',
  cmdCancelResolver: 'Cancelar as alterações do resolvedor',
  resolverNoDraft: 'As configurações do resolvedor não têm rascunho para cancelar.',
  cmdRetryResolver: 'Tentar novamente a alteração do resolvedor',
  resolverNoRejected: 'As configurações do resolvedor não têm alteração rejeitada para repetir.',
  confirmRetryResolver: 'Tentar novamente a alteração do resolvedor?',
  cmdReconcileResolver: 'Reconciliar as configurações do resolvedor',
  resolverNotUncertain: 'As configurações do resolvedor não estão incertas.',
  cmdAckResolver: 'Reconhecer a rejeição do resolvedor',
  resolverNoAck: 'As configurações do resolvedor não têm rejeição a reconhecer.',
  cmdSaveRetention: 'Salvar o limite de retenção de pacotes',
  retentionNoChange: 'A retenção de pacotes não tem alterações não salvas.',
  retentionInvalid: 'A retenção de pacotes é inválida.',
  confirmSaveRetention: 'Salvar o limite de retenção de pacotes?',
  cmdCancelRetention: 'Cancelar a alteração de retenção de pacotes',
  retentionNoDraft: 'A retenção de pacotes não tem rascunho para cancelar.',
  cmdRetryRetention: 'Tentar novamente a alteração de retenção de pacotes',
  retentionNoRejected: 'A retenção de pacotes não tem alteração rejeitada para repetir.',
  confirmRetryRetention: 'Tentar novamente a alteração de retenção de pacotes?',
  cmdReconcileRetention: 'Reconciliar a retenção de pacotes',
  retentionNotUncertain: 'A retenção de pacotes não está incerta.',
  cmdAckRetention: 'Reconhecer a rejeição da retenção de pacotes',
  retentionNoAck: 'A retenção de pacotes não tem rejeição a reconhecer.',
  themesInstalled_zero: '{{count}} temas instalados',
  themesInstalled_one: '{{count}} tema instalado',
  themesInstalled_two: '{{count}} temas instalados',
  themesInstalled_few: '{{count}} temas instalados',
  themesInstalled_many: '{{count}} temas instalados',
  themesInstalled_other: '{{count}} temas instalados',
  themeUnsafePath: 'Caminho de arquivo inseguro: {{path}}.',
  themeTooLarge: '{{name}} excede o limite de segurança de {{VSCODE_THEME_MAX_BYTES}} bytes.',
  vsixBadZip: 'Diretório ZIP do VSIX inválido.',
  vsixZip64: 'Arquivos VSIX ZIP64 não são suportados.',
  vsixTooMany: 'O VSIX contém mais de {{maxEntries}} entradas.',
  vsixBadBounds: 'Limites do diretório ZIP do VSIX inválidos.',
  vsixBadEntry: 'Entrada do diretório ZIP do VSIX inválida.',
  vsixEncrypted: 'Entradas VSIX criptografadas não são suportadas.',
  vsixZip64Entry: 'Entradas VSIX ZIP64 não são suportadas.',
  vsixEntryBounds: 'Limites da entrada do diretório ZIP do VSIX inválidos.',
  vsixExpanded: 'Os dados expandidos do VSIX excedem o limite de segurança.',
  vsixDirSize: 'Tamanho do diretório ZIP do VSIX inválido.',
  vsixRatio: 'A taxa de compressão do VSIX excede o limite de segurança.',
  vsixBytes: 'O VSIX excede o limite de segurança de {{maxArchiveBytes}} bytes.',
  vsixInvalid: 'Arquivo VSIX inválido ou não suportado: {{value}}',
  vsixNoPackage: 'O VSIX não contém um package.json de extensão.',
  vsixPackageBig: 'O package.json do VSIX é grande demais.',
  vsixPackageJson: 'O package.json do VSIX não é um JSON válido.',
  vsixNoThemes: 'O VSIX não contém contribuições de temas de cores.',
  vsixManyThemes: 'O VSIX contribui com temas de cores demais.',
  themeBadContribution: 'Uma contribuição de tema inválida foi ignorada.',
  themeNoPath: 'Uma contribuição de tema sem caminho válido foi ignorada.',
  themeMissingFile: 'A contribuição de tema {{contributedPath}} está ausente ou é inválida.',
  vsixNoUsable: 'O VSIX não tem temas de cores utilizáveis.',
  themeNoLicense: 'A extensão não declara uma licença.',
  themeChooseFile: 'Escolha um arquivo .json, .jsonc ou .vsix somente de temas do VS Code.',
  dragSource: 'Arraste {{name}} para mudar a prioridade da fonte',
  dragSourceHint:
    'Arraste na vertical; usuários de teclado e leitor de tela podem usar os botões de seta',
  moveEarlier: 'Mover {{name}} para antes',
  moveLater: 'Mover {{name}} para depois',
  builtIn: 'integrada',
  foundAt: 'Encontrado em {{location}}',
  httpStatus: ' · HTTP {{httpStatus}}',
  alwaysFirst: 'SEMPRE PRIMEIRO',
  enableSource: 'Ativar {{name}}',
  testing: 'Testando…',
  testSource: 'Testar',
  edit: 'Editar',
  previewJsonOnly: 'A prévia está disponível apenas para catálogos JSON.',
  editSource: 'Editar fonte personalizada',
  moveNeedsCredentials:
    'Ao alterar o servidor, a porta ou o protocolo é necessário introduzir novamente as credenciais guardadas.',
  newSource: 'Nova fonte personalizada',
  connectCatalog: 'Conectar um catálogo',
  sourceType: 'Tipo de fonte',
  sourceId: 'ID da fonte',
  displayName: 'Nome de exibição',
  urlTemplate: 'Modelo de URL',
  fixedExtension: 'Extensão fixa',
  moduleRegex: 'Regex de módulo (opcional)',
  webdavUrl: 'URL base do WebDAV',
  remoteRoot: 'Raiz remota',
  webdavNote:
    'A navegação WebDAV é limitada a um nível de diretório; os caminhos ficam dentro desta raiz e nunca executam conteúdo remoto.',
  host: 'Host',
  port: 'Porta',
  transportSecurity: 'Segurança de transporte',
  explicitFtps: 'FTPS explícito',
  anonymous: 'Anônimo',
  ftpsMobile:
    'O FTPS explícito não está disponível em dispositivos móveis porque não há verificação de certificado e nome de host. Use FTP ou configure esta fonte em um mecanismo host Node/Electron.',
  username: 'Usuário',
  password: 'Senha',
  keepExisting: 'Deixe em branco para manter o atual',
  pathTemplate: 'Modelo de caminho',
  credentialType: 'Tipo de credencial',
  privateKey: 'Chave privada',
  sshPassword: 'Senha SSH (somente escrita)',
  storedKeep: 'Armazenado com segurança · deixe em branco para manter',
  privateKeyWrite: 'Chave privada (somente escrita)',
  passphrase: 'Senha da chave (somente escrita, opcional)',
  credentialWillClear: 'A CREDENCIAL SERÁ APAGADA',
  credentialStored: 'CREDENCIAL ARMAZENADA',
  keepCredential: 'Manter a credencial armazenada',
  clearCredential: 'Apagar a credencial armazenada',
  scpTemplate: 'Modelo de caminho SCP',
  hostFingerprint: 'Impressão digital SHA-256 fixada da chave do host',
  fingerprintPlaceholder: 'impressão digital em base64, sem sha256:',
  catalogUrl: 'URL do catálogo',
  urlJsonPath: 'JSONPath da URL',
  nameJsonPath: 'JSONPath do nome (opcional)',
  indexRefresh: 'Dias para atualizar o índice',
  fetchingPreview: 'Obtendo prévia…',
  previewMapping: 'Visualizar o mapeamento do catálogo',
  previewLiveNote: 'A prévia usa o endpoint do catálogo ao vivo sem salvar esta fonte.',
  livePreview: 'Prévia do catálogo ao vivo',
  noMapped: 'O catálogo não retornou entradas mapeadas.',
  rawSnippet: 'TRECHO JSON BRUTO (PRIMEIROS 4 KIB)',
  owner: 'Proprietário',
  repository: 'Repositório',
  branch: 'Ramificação',
  pathPrefix: 'Prefixo do caminho',
  githubToken: 'Token do GitHub (opcional)',
  optionalToken: 'Token opcional',
  tokenWillClear: 'O TOKEN SERÁ APAGADO',
  tokenStored: 'TOKEN ARMAZENADO',
  keepToken: 'Manter o token armazenado',
  clearToken: 'Apagar o token armazenado',
  treeRefresh: 'Dias para atualizar a árvore',
  retryRejected: 'Repetir a alteração rejeitada',
  ackResume: 'Confirmar e retomar o salvamento na fila',
  saving: 'Salvando…',
  saveSource: 'Salvar fonte',
  working: 'Processando…',
  deleteSource: 'Excluir fonte',
  deleteSourceConfirm: 'Excluir {{name}}? Não é possível desfazer.',
  confirmDelete: 'Excluir definitivamente',
  keepSource: 'Manter fonte',
  authentication: 'Autenticação',
  noAuth: 'Sem autenticação',
  basicAuth: 'Autenticação básica',
  publicHeaders: 'Cabeçalhos públicos (JSON)',
  secretHeaders: 'Cabeçalhos secretos (JSON)',
  headersStoredHint:
    '{{storedSecretHeaders}} cabeçalho(s) secreto(s) armazenado(s) · informe JSON para substituir',
  headersWillClear: 'OS CABEÇALHOS SERÃO APAGADOS',
  headersStored: '{{storedSecretHeaders}} CABEÇALHO(S) SECRETO(S) ARMAZENADO(S)',
  keepHeaders: 'Manter os cabeçalhos armazenados',
  clearHeaders: 'Apagar os cabeçalhos armazenados',
  errIdName: 'O ID e o nome da fonte são obrigatórios.',
  errHttpTemplate: 'O modelo de URL HTTP deve conter @mib@.',
  errFtp: 'O host FTP e um caminho contendo @mib@ são obrigatórios.',
  errFtpsMobile:
    'O FTPS explícito não está disponível em dispositivos móveis porque não há verificação de certificado e nome de host.',
  errSsh: 'Host SSH, usuário e raiz são obrigatórios.',
  errFingerprint:
    'Confirme a impressão digital SHA-256 observada da chave do host SSH antes de salvar.',
  errScp: 'O modelo de caminho SCP deve conter @mib@.',
  errCatalog: 'A URL do catálogo e o JSONPath da URL são obrigatórios.',
  errWebdav: 'A URL base do WebDAV e a raiz remota são obrigatórias.',
  errWebdavScheme: 'A URL base do WebDAV deve usar HTTP ou HTTPS.',
  errGithub: 'Proprietário, repositório e branch do GitHub são obrigatórios.',
  errHeaders: 'Os cabeçalhos devem ser um objeto JSON com valores de texto.',
  privateCache: 'Cache privado do mecanismo endereçado por conteúdo',
  kindHttp: 'Modelo HTTP',
  kindJson: 'Catálogo JSON',
  kindGithub: 'Árvore do GitHub',
  lastUsed: 'Último uso {{when}}',
  neverUsed: 'Nunca usada',
  noResult: 'Sem resultado',
  cacheHits_zero: '{{count}} acertos de cache',
  cacheHits_one: '{{count}} acerto de cache',
  cacheHits_two: '{{count}} acertos de cache',
  cacheHits_few: '{{count}} acertos de cache',
  cacheHits_many: '{{count}} acertos de cache',
  cacheHits_other: '{{count}} acertos de cache',
  cisco_inventory: 'Inventário',
  cisco_sensors: 'Sensores',
  cisco_memory: 'Memória',
  cisco_software: 'Programas',
  cisco_neighbors: 'Vizinhos',
  cisco_stack: 'Pilha',
  currentVersion: 'Atual {{version}}',
  availableVersion: 'disponível {{version}}',
  cisco_identity: 'Identidade',
  kwMotion: 'aparência, acessibilidade, movimento reduzido, animação',
  kwDirection: 'configurações, idioma, região, rtl, ltr, reiniciar',
  kwNotify: 'configurações, notificação, teste, alerta',
  kwDiagnostics: 'diagnóstico, suporte, problema',
  cisco_cpu: 'CPU',
  themeNoPicker: 'Nenhum seletor de temas nativo configurado.',
  themeFileTooBig: '{{name}} excede o limite de tamanho de importação de tema.',
  infoUncertain: 'O host não respondeu: {{reason}}. Nova consulta em instantes.',
  graphsHeading: 'Gráficos',
  graphRange: 'Intervalo de tempo padrão dos gráficos',
  refresh_adaptive: 'Adaptativa',
  refresh_fixed: 'Fixa',
  refresh_manual: 'Atualização manual',
  diskPhase_error: 'falhou',
  diskPhase_uncertain: 'com resultado desconhecido',
  permission_default: 'não solicitada',
  permission_denied: 'negada',
  permission_unsupported: 'não suportada',
  permission_granted: 'concedida',
};

export const settingsPagesFr: SettingsPagesMessages = {
  liveIntro:
    'Valeurs globales sûres, avec des remplacements facultatifs pour chaque agent enregistré.',
  liveAgentOverride: 'REMPLACEMENT DE L’AGENT',
  liveGlobalDefault: 'VALEUR GLOBALE',
  liveStatus_confirmed: 'Enregistré et confirmé.',
  liveStatus_dirty: 'Modifications non enregistrées.',
  liveStatus_queued: 'Enregistrement en file d’attente.',
  liveStatus_updating: 'Enregistrement…',
  liveStatus_success: 'Enregistrement réussi.',
  'liveStatus_error-reverted':
    'Enregistrement refusé ; les dernières valeurs confirmées ont été rétablies. {{reason}}',
  liveStatus_uncertain:
    'Résultat de l’enregistrement incertain ; vérification des paramètres distants. {{reason}}',
  liveStatus_conflict: 'Les paramètres distants diffèrent des valeurs envoyées. {{reason}}',
  liveBoolean_auto: 'automatique',
  liveBoolean_switch: 'interrupteur',
  liveBoolean_select: 'liste',
  resolverStatus_uncertain:
    'Résultat de l’enregistrement incertain ; vérifiez les paramètres distants. {{reason}}',
  prefStatus_confirmed: 'Enregistré et confirmé.',
  prefStatus_dirty: 'Modification de préférence non enregistrée.',
  prefStatus_queued: 'Enregistrement de la préférence en file d’attente.',
  prefStatus_updating: 'Enregistrement de la préférence…',
  prefStatus_success: 'Préférence enregistrée.',
  'prefStatus_error-reverted':
    'Préférence refusée ; la dernière valeur confirmée a été rétablie. {{reason}}',
  prefStatus_uncertain:
    'Résultat de la préférence incertain ; vérifiez la valeur distante. {{reason}}',
  prefStatus_conflict: 'La préférence distante diffère de la valeur envoyée. {{reason}}',
  prefNoAuthority: 'L’application de bureau n’a pas renvoyé de préférence de mise à jour fiable.',
  prefHostRejected: 'L’application de bureau a refusé la modification de préférence.',
  retentionStatus_confirmed: 'Enregistré et confirmé.',
  retentionStatus_dirty: 'Modification de conservation non enregistrée.',
  retentionStatus_queued: 'Enregistrement de la conservation en file d’attente.',
  retentionStatus_updating: 'Enregistrement de la conservation…',
  retentionStatus_success: 'Conservation enregistrée.',
  'retentionStatus_error-reverted':
    'Conservation refusée ; la dernière valeur confirmée a été rétablie. {{reason}}',
  retentionStatus_uncertain:
    'Résultat de la conservation incertain ; vérifiez l’état du moteur. {{reason}}',
  retentionStatus_conflict: 'La conservation du moteur diffère de la valeur envoyée. {{reason}}',
  retentionDiffers: 'Le moteur a renvoyé une autre valeur de conservation.',
  retentionDegraded: 'La persistance des paquets reste dégradée.',
  cacheStatus_confirmed: 'État du cache confirmé.',
  cacheStatus_queued: 'Vidage du cache en file d’attente.',
  cacheStatus_updating: 'Vidage du cache des dépendances…',
  cacheStatus_success: 'Cache des dépendances vidé.',
  'cacheStatus_error-reverted':
    'Vidage refusé ; le dernier cache confirmé a été rétabli. {{reason}}',
  cacheStatus_uncertain: 'Résultat du vidage incertain ; vérifiez le cache du moteur. {{reason}}',
  cacheStatus_conflict: 'Le cache du moteur est en conflit avec la demande de vidage. {{reason}}',
  cacheDiffers:
    'Le cache du moteur diffère à la fois du vidage envoyé et du dernier état confirmé.',
  cacheStillFull: 'Le moteur a accepté le vidage mais signale encore des entrées en cache.',
  engineDestination: 'Moteur connecté',
  desktopDestination: 'Moteur de bureau sur cet ordinateur',
  lanDestination: 'Serveur LAN à l’adresse {{host}}',
  switchMapNeedsTwo: 'Au moins deux instantanés de la carte du commutateur sont nécessaires.',
  vsThemeTooLarge: 'Le thème dépasse la limite de sécurité de {{limit}} octets.',
  vsThemeBadJson: 'JSONC du thème non valide : {{detail}}.',
  vsThemeNotObject: 'Un thème VS Code doit être un objet JSON.',
  vsThemeName: 'Le nom du thème doit être un texte de 120 caractères au maximum.',
  vsThemeIncludePath: 'L’inclusion du thème doit être un chemin relatif sûr.',
  vsThemeColors: 'Les couleurs du thème doivent être un objet.',
  vsThemeDepth: 'La profondeur d’inclusion du thème dépasse {{limit}}.',
  vsThemeIncludeUnsafe: 'L’inclusion du thème n’est pas sûre.',
  vsThemeCycle: 'Cycle d’inclusion détecté dans le thème.',
  liveName_refreshIntervalMs: 'Intervalle d’actualisation',
  liveName_staleAfterMs: 'Délai de péremption',
  liveName_writeDebounceMs: 'Délai avant envoi des modifications',
  liveName_documentAutoCollapseThreshold: 'Seuil de repli automatique',
  liveName_maximumUploadBytes: 'Octets maximaux en attente d’envoi',
  liveScope: 'Portée de la configuration',
  liveGlobalDefaults: 'Valeurs globales',
  liveResetOverrides: 'Réinitialiser les remplacements de l’agent',
  liveScopeFailed: 'Impossible de charger cette portée : {{error}}',
  liveLoading: 'Chargement des réglages MIB en direct confirmés…',
  liveRetryLoading: 'Réessayer le chargement',
  liveRefreshStrategy: 'Stratégie d’actualisation',
  liveInterval: 'Intervalle d’actualisation (ms)',
  liveStaleAfter: 'Périmé après (ms)',
  livePauseHidden: 'Suspendre l’interrogation adaptative lorsqu’elle est masquée',
  livePauseHiddenHint:
    'Évite de solliciter l’appareil en arrière-plan quand l’espace MIB en direct n’est pas visible.',
  liveWorkers: 'Processus d’analyse',
  liveSequential: '1 · séquentiel',
  liveConcurrent: '{{scanConcurrency}} · en parallèle',
  liveConcurrentNote:
    'Les analyses parallèles ouvrent plusieurs sessions SNMP avec cet agent. Réduisez le réglage si l’appareil ignore des requêtes ou sature son processeur.',
  liveShowReadOnly: 'Afficher les objets en lecture seule',
  liveShowReadOnlyHint:
    'Désactivé, l’arborescence reste centrée sur les valeurs modifiables. Les valeurs verrouillées restent disponibles une fois activé.',
  liveWriteTrigger: 'Déclencheur d’écriture',
  liveConfirmSet: 'Confirmer chaque Set',
  liveSendBlur: 'Envoyer à la perte du focus',
  liveSendChange: 'Envoyer à chaque modification',
  liveDebounce: 'Temporisation des changements (0–2000 ms)',
  liveVerifySets: 'Vérifier les Set réussis',
  liveVerifySetsHint:
    'Relire la valeur sur l’appareil avant d’afficher la modification comme confirmée.',
  liveTwoState: 'Valeurs à deux états',
  livePreferFormatted: 'Préférer les valeurs formatées',
  livePreferFormattedHint:
    'Utiliser les libellés enum et DISPLAY-HINT en conservant les valeurs brutes dessous.',
  liveAutoCollapse: 'Réduire l’objet au-delà de ce nombre d’instances',
  liveFileTransfer: 'Activer les flux de transfert de fichiers géré',
  liveFileTransferHint:
    'Requis pour les adaptateurs constructeur qui préparent un fichier hors du message SNMP. Désactivé par défaut.',
  liveMaxUpload: 'Taille maximale du téléversement préparé (octets)',
  saveChanges: 'Enregistrer les modifications',
  cancelRevert: 'Annuler / rétablir',
  retry: 'Réessayer',
  acknowledge: 'Acquitter',
  checkRemote: 'Vérifier la valeur distante',
  aboutHeading: 'À propos de MIB Beacon',
  version: 'Version {{version}}',
  copyright:
    'Copyright des contributeurs LibreStatic. Sous licence {{license}}. Ce logiciel est fourni sans aucune garantie.',
  sourceForVersion: 'Code source de cette version exacte',
  hideLicenses: 'Masquer les licences des dépendances',
  showLicenses: 'Licences des dépendances ({{length}})',
  buildExclusions:
    'Les exclusions propres à la compilation sont consignées dans l’inventaire généré et ne sont pas liées aux applications publiées.',
  packetStorage: 'Stockage de la capture de paquets',
  packetStorageNote:
    'La console en direct conserve un flux limité en RAM. Les enregistrements de paquets finaux sont aussi stockés en texte JSON Lines tournant jusqu’à cette limite ; 0 désactive l’écriture sur disque.',
  retentionLoading: 'Chargement de l’état de rétention des paquets confirmé…',
  retentionFailed: 'Impossible de charger la rétention des paquets. {{error}}',
  retentionLabel: 'Rétention (Mio, 0–256)',
  saveLimit: 'Enregistrer la limite',
  openConsole: 'Ouvrir la console de paquets',
  retryingDisk: 'Nouvelle tentative d’écriture sur disque…',
  retryDisk: 'Réessayer les écritures sur disque',
  diskRetryStatus: 'Nouvelle écriture sur disque : {{phase}}. {{error}}',
  persisted: '{{value}} Mio conservés',
  rawSnmpWarning:
    'Le SNMP brut peut contenir des chaînes de communauté et des valeurs non chiffrées. Les exports PCAPNG conservent les octets UDP exacts et signalent les en-têtes IP/UDP reconstruits dans les commentaires de paquet.',
  resolverActivity: 'Activité récente du résolveur',
  noResolverOps: 'Aucune opération du résolveur pour l’instant.',
  cacheModules_zero: '{{count}} modules en cache',
  cacheModules_one: '{{count}} module en cache',
  cacheModules_two: '{{count}} modules en cache',
  cacheModules_few: '{{count}} modules en cache',
  cacheModules_many: '{{count}} modules en cache',
  cacheModules_other: '{{count}} modules en cache',
  cacheBytes: '{{bytes}} sur l’hôte du moteur',
  clearCache: 'Vider le cache',
  retryClear: 'Réessayer le vidage',
  dismiss: 'Ignorer',
  checkCache: 'Vérifier le cache du moteur',
  layoutNote:
    'Réinitialise les proportions enregistrées des volets et la taille du panneau des paquets aux valeurs adaptatives par défaut. Les volets actuels continuent de fonctionner ; les valeurs s’appliquent quand ils sont remontés ou redimensionnés.',
  resetSplit: 'Réinitialiser les volets',
  resetDock: 'Réinitialiser le panneau des paquets',
  consolePlacement: 'Console de paquets dans les fenêtres basses',
  consolePlacementHint:
    'Automatique ouvre la console à côté de la page quand la fenêtre est large et fait moins de 480 pixels de haut. Sous la page conserve toute la largeur.',
  consolePlacement_auto: 'Automatique',
  consolePlacement_bottom: 'Sous la page',
  cmdConsolePlacement: 'Changer l’emplacement de la console de paquets dans les fenêtres basses',
  notifyIntro:
    'Contrôles à activer explicitement pour les notifications locales des règles de traps et des alertes de surveillance.',
  notifyUnsupported:
    'Cet hôte ne prend pas en charge les notifications. Celles des règles et des surveillances restent désactivées jusqu’à ce que la plateforme fournisse un adaptateur.',
  trapNotify: 'Notifications des règles de traps',
  trapNotifyHint:
    'Afficher une notification locale quand un trap reçu correspond à une règle enregistrée.',
  watchNotify: 'Notifications des alertes de surveillance',
  watchNotifyHint:
    'Afficher une notification locale quand un seuil de surveillance d’un outil se déclenche.',
  permissionState:
    'L’autorisation est « {{notificationPermission}} ». Activez explicitement les notifications avant de modifier les options.',
  permissionGranted:
    'Autorisation accordée. Les catégories activées peuvent notifier sans redemander l’autorisation lors d’un trap ou d’une surveillance.',
  requestPermission: 'Demander l’autorisation de notifier',
  testNotification: 'Envoyer une notification de test',
  resolverRoom: 'Salle de contrôle du résolveur',
  resolverRoomSubtitle: 'Confidentialité, ordre des sources, cache et éléments externes',
  privacyHeading: 'Confidentialité et automatisation',
  resolverSettingsLoading: 'Chargement des réglages confirmés du résolveur…',
  resolverSettingsFailed: 'Impossible de charger les réglages du résolveur. {{error}}',
  enableResolver: 'Activer le résolveur',
  enableResolverHint: 'Autoriser le cache et les sources configurées à résoudre des modules.',
  autoResolve: 'Résoudre automatiquement les imports manquants',
  autoResolveHint: 'Ne s’exécute qu’après qu’un import local signale des dépendances manquantes.',
  externalConsent: 'Consentement d’accès externe',
  consentNote:
    'Le consentement ne peut être mémorisé que depuis l’invite d’information. Révoquez-le ici à tout moment.',
  revoke: 'Révoquer',
  askEveryTime: 'Demander à chaque fois',
  capsLoading: 'Les informations sur les capacités du moteur sont encore en cours de chargement.',
  runtimeCaps: 'Capacités d’exécution',
  runtimeCapsNote:
    'Les fonctions propres à l’hôte sont déclarées ici avant que les écrans dépendants ne les utilisent. Les états de configuration ou d’indisponibilité laissent la prochaine action visible.',
  hostName: 'Hôte : {{host}}',
  available: 'Disponible',
  sourcePriority: 'Priorité des sources',
  sourcePriorityNote:
    'Le cache du moteur est toujours consulté en premier ; les sources externes configurées suivent dans cet ordre.',
  addSource: 'Ajouter une source',
  testModule: 'Module de test',
  testModuleExample: 'IF-MIB',
  refresh: 'Actualiser',
  ackContinue: 'Acquitter et continuer',
  reconcileEngine: 'Rapprocher avec le moteur',
  transferHeading: 'Importer / exporter les sources personnalisées',
  transferNote:
    'Les exports sont volontairement expurgés. Les identifiants restent dans le coffre de secrets de l’hôte du moteur et doivent être ressaisis sur un autre moteur.',
  transferPlaceholder: 'Le JSON exporté apparaît ici, ou collez une configuration à importer…',
  generateExport: 'Générer un export expurgé',
  importPasted: 'Importer la configuration collée',
  desktopUpdates: 'Mises à jour de bureau',
  updatePrefLoading: 'Chargement de la préférence de mise à jour confirmée…',
  updatePrefFailed: 'Impossible de charger la préférence de mise à jour. {{error}}',
  autoCheck: 'Rechercher automatiquement les mises à jour',
  autoCheckHint:
    'Désactivé par défaut. L’activer autorise les versions de bureau empaquetées à contacter GitHub Releases après le démarrage.',
  savePreference: 'Enregistrer la préférence',
  checking: 'Recherche…',
  checkNow: 'Rechercher maintenant',
  downloadUpdate: 'Télécharger la mise à jour',
  restartInstall: 'Redémarrer et installer',
  updaterNote:
    'Les versions AppImage, NSIS et dmg utilisent ce programme de mise à jour. deb/rpm se mettent à jour manuellement ; Flatpak passe par Flathub.',
  platformUpdates:
    'Les mises à jour de l’application sont gérées par le gestionnaire de paquets ou la boutique de cette plateforme.',
  toolsExportsHeading: 'Outils et exports',
  toolsDefaultsNote:
    'Les valeurs par défaut servent à l’ouverture d’un nouvel export de supervision. Elles n’ajoutent jamais d’identifiants, d’adresses cibles ni de références de secrets aux fichiers générés.',
  exportFormat: 'Format d’export de supervision par défaut',
  exportName: 'Nom d’export par défaut',
  exportPoll: 'Intervalle d’interrogation par défaut en secondes (5–86400)',
  exportDescriptions: 'Inclure les descriptions par défaut',
  exportDefaultsSaved:
    'Les valeurs par défaut sont enregistrées localement et peuvent être modifiées sans toucher aux brouillons confirmés.',
  portMapper: 'Cartographie des ports de commutateur',
  portMapperNote:
    'Limite localement le travail de découverte et l’historique des instantanés. Les lignes peu fiables restent visibles par défaut, mais sont toujours marquées comme non faisant autorité.',
  rowCap: 'Plafond de lignes brutes (1 000–100 000)',
  staleThreshold: 'Seuil de péremption des éléments en ms (0–86400000)',
  snapshotRetention: 'Conservation des instantanés (1–100)',
  includeLowConfidence: 'Inclure par défaut les lignes peu fiables',
  ciscoSnapshot: 'Instantané d’appareil Cisco',
  ciscoNote:
    'Choisissez des sections indépendantes en lecture seule et gardez des limites de collecte explicites. L’absence de texte MIB propriétaire ne désactive jamais les données standard d’identité ou d’inventaire.',
  rowsPerSection: 'Lignes par section (100–100000)',
  sectionTimeout: 'Délai maximal par section en ms (1000–120000)',
  diffThreshold: 'Seuil d’écart volatil % (0–100)',
  rawOids: 'Afficher les OID bruts dans le détail de l’instantané',
  mibWorkspace: 'Espace de travail des sources MIB',
  mibWorkspaceNote:
    'Réglez l’édition des brouillons sans modifier le catalogue actif. Les valeurs sont bornées à des limites locales sûres.',
  autosaveDelay: 'Délai d’enregistrement automatique en ms (0–5000)',
  revisionRetention: 'Conservation des révisions visibles (5–30)',
  nativeLimit: 'Limite de l’éditeur natif en octets (16 Kio–256 Kio)',
  diffDescriptions: 'Inclure les descriptions dans le diff par défaut',
  nativeCap: 'Plafond natif {{nativeEditorLimitBytes}} Kio',
  loadError: 'ERREUR DE CHARGEMENT',
  loadingCaps: 'CHARGEMENT',
  online: 'EN LIGNE',
  disabledCaps: 'DÉSACTIVÉ',
  expectedSources: 'Un tableau de sources exportées était attendu.',
  importedSources_zero: '{{count}} définitions de sources personnalisées importées.',
  importedSources_one: '{{count}} définition de source personnalisée importée.',
  importedSources_two: '{{count}} définitions de sources personnalisées importées.',
  importedSources_few: '{{count}} définitions de sources personnalisées importées.',
  importedSources_many: '{{count}} définitions de sources personnalisées importées.',
  importedSources_other: '{{count}} définitions de sources personnalisées importées.',
  exportReady: 'Export prêt. Les mots de passe, jetons et en-têtes secrets sont exclus.',
  notifyNotSupported: 'Cet hôte ne prend pas en charge les notifications.',
  restartUnavailable: 'Le redémarrage de la mise en page n’est pas disponible sur cet hôte.',
  cmdShowSection: 'Afficher les réglages : {{label}}',
  cmdMotion: 'Préférences : Animation',
  restarting: 'MIB Beacon redémarre.',
  directionActive: 'La direction de la langue choisie est déjà active.',
  permissionAlready: 'L’autorisation de notifier est déjà accordée.',
  grantBeforeTest: 'Accordez l’autorisation de notifier avant d’envoyer un test.',
  testTitle: 'Notification de test MIB Beacon',
  testBody: 'La remise des notifications locales fonctionne.',
  testSent: 'Notification de test envoyée',
  grantFirst: 'Accordez d’abord l’autorisation de notifier.',
  cmdResetSplit: 'Réinitialiser la disposition des volets',
  splitRestored: 'Disposition par défaut des volets rétablie',
  confirmResetSplit: 'Réinitialiser la disposition des volets ?',
  splitSizesDefault: 'Les tailles de volets enregistrées reviendront aux valeurs par défaut.',
  cmdResetDock: 'Réinitialiser la disposition du panneau des paquets',
  dockRestored: 'Disposition par défaut du panneau des paquets rétablie',
  confirmResetDock: 'Réinitialiser la disposition du panneau des paquets ?',
  dockSizeDefault: 'La taille enregistrée du panneau des paquets reviendra à la valeur par défaut.',
  cmdOpenDiagnostics: 'Ouvrir les diagnostics locaux',
  cmdCheckUpdates: 'Rechercher des mises à jour de l’application',
  updatesUnavailable: 'Les mises à jour de l’application ne sont pas disponibles sur cet hôte.',
  updateRunning: 'Une recherche de mise à jour est déjà en cours.',
  cmdSaveLive: 'Enregistrer les réglages MIB en direct',
  liveNoChanges: 'La portée MIB en direct actuelle n’a aucune modification non enregistrée.',
  liveInvalid: 'Les réglages MIB en direct ne sont pas valides.',
  confirmSaveLive: 'Enregistrer les réglages MIB en direct ?',
  cmdCancelLive: 'Annuler les modifications MIB en direct',
  liveNoDraft: 'La portée MIB en direct actuelle n’a pas de brouillon à annuler.',
  cmdRetryLive: 'Réessayer la modification MIB en direct',
  liveNoRejected: 'La portée MIB en direct actuelle n’a pas de modification refusée à réessayer.',
  confirmRetryLive: 'Réessayer la modification MIB en direct ?',
  cmdReconcileLive: 'Rapprocher les réglages MIB en direct',
  liveNotUncertain: 'La portée MIB en direct actuelle n’est pas incertaine.',
  cmdAckLive: 'Acquitter le refus MIB en direct',
  liveNoAck: 'La portée MIB en direct actuelle n’a aucun refus à acquitter.',
  confirmAckLive: 'Acquitter et reprendre les réglages MIB en direct ?',
  cmdSaveUpdatePref: 'Enregistrer la préférence de mise à jour',
  updateNoChange: 'La préférence de mise à jour n’a aucune modification non enregistrée.',
  confirmSaveUpdate: 'Enregistrer la préférence de mise à jour ?',
  cmdCancelUpdate: 'Annuler la modification de la préférence de mise à jour',
  updateNoDraft: 'La préférence de mise à jour n’a pas de brouillon à annuler.',
  cmdRetryUpdate: 'Réessayer la modification de la préférence de mise à jour',
  updateNoRejected: 'La préférence de mise à jour n’a pas de modification refusée à réessayer.',
  confirmRetryUpdate: 'Réessayer la modification de la préférence de mise à jour ?',
  cmdReconcileUpdate: 'Rapprocher la préférence de mise à jour',
  updateNotUncertain: 'La préférence de mise à jour n’est pas incertaine.',
  cmdAckUpdate: 'Acquitter le refus de la préférence de mise à jour',
  updateNoAck: 'La préférence de mise à jour n’a aucun refus à acquitter.',
  cmdSaveResolver: 'Enregistrer les réglages du résolveur',
  resolverNoChanges: 'Les réglages du résolveur n’ont aucune modification non enregistrée.',
  confirmSaveResolver: 'Enregistrer les réglages du résolveur ?',
  cmdCancelResolver: 'Annuler les modifications du résolveur',
  resolverNoDraft: 'Les réglages du résolveur n’ont pas de brouillon à annuler.',
  cmdRetryResolver: 'Réessayer la modification du résolveur',
  resolverNoRejected: 'Les réglages du résolveur n’ont pas de modification refusée à réessayer.',
  confirmRetryResolver: 'Réessayer la modification du résolveur ?',
  cmdReconcileResolver: 'Rapprocher les réglages du résolveur',
  resolverNotUncertain: 'Les réglages du résolveur ne sont pas incertains.',
  cmdAckResolver: 'Acquitter le refus du résolveur',
  resolverNoAck: 'Les réglages du résolveur n’ont aucun refus à acquitter.',
  cmdSaveRetention: 'Enregistrer la limite de rétention des paquets',
  retentionNoChange: 'La rétention des paquets n’a aucune modification non enregistrée.',
  retentionInvalid: 'La rétention des paquets n’est pas valide.',
  confirmSaveRetention: 'Enregistrer la limite de rétention des paquets ?',
  cmdCancelRetention: 'Annuler la modification de rétention des paquets',
  retentionNoDraft: 'La rétention des paquets n’a pas de brouillon à annuler.',
  cmdRetryRetention: 'Réessayer la modification de rétention des paquets',
  retentionNoRejected: 'La rétention des paquets n’a pas de modification refusée à réessayer.',
  confirmRetryRetention: 'Réessayer la modification de rétention des paquets ?',
  cmdReconcileRetention: 'Rapprocher la rétention des paquets',
  retentionNotUncertain: 'La rétention des paquets n’est pas incertaine.',
  cmdAckRetention: 'Acquitter le refus de rétention des paquets',
  retentionNoAck: 'La rétention des paquets n’a aucun refus à acquitter.',
  themesInstalled_zero: '{{count}} thèmes installés',
  themesInstalled_one: '{{count}} thème installé',
  themesInstalled_two: '{{count}} thèmes installés',
  themesInstalled_few: '{{count}} thèmes installés',
  themesInstalled_many: '{{count}} thèmes installés',
  themesInstalled_other: '{{count}} thèmes installés',
  themeUnsafePath: 'Chemin d’archive non sûr : {{path}}.',
  themeTooLarge: '{{name}} dépasse la limite de sécurité de {{VSCODE_THEME_MAX_BYTES}} octets.',
  vsixBadZip: 'Répertoire ZIP du VSIX non valide.',
  vsixZip64: 'Les archives VSIX ZIP64 ne sont pas prises en charge.',
  vsixTooMany: 'Le VSIX contient plus de {{maxEntries}} entrées.',
  vsixBadBounds: 'Limites du répertoire ZIP du VSIX non valides.',
  vsixBadEntry: 'Entrée du répertoire ZIP du VSIX non valide.',
  vsixEncrypted: 'Les entrées VSIX chiffrées ne sont pas prises en charge.',
  vsixZip64Entry: 'Les entrées VSIX ZIP64 ne sont pas prises en charge.',
  vsixEntryBounds: 'Limites d’entrée du répertoire ZIP du VSIX non valides.',
  vsixExpanded: 'Les données décompressées du VSIX dépassent la limite de sécurité.',
  vsixDirSize: 'Taille du répertoire ZIP du VSIX non valide.',
  vsixRatio: 'Le taux de compression du VSIX dépasse la limite de sécurité.',
  vsixBytes: 'Le VSIX dépasse la limite de sécurité de {{maxArchiveBytes}} octets.',
  vsixInvalid: 'Archive VSIX non valide ou non prise en charge : {{value}}',
  vsixNoPackage: 'Le VSIX ne contient pas de package.json d’extension.',
  vsixPackageBig: 'Le package.json du VSIX est trop volumineux.',
  vsixPackageJson: 'Le package.json du VSIX n’est pas un JSON valide.',
  vsixNoThemes: 'Le VSIX ne contient aucune contribution de thème de couleurs.',
  vsixManyThemes: 'Le VSIX fournit trop de thèmes de couleurs.',
  themeBadContribution: 'Une contribution de thème non valide a été ignorée.',
  themeNoPath: 'Une contribution de thème sans chemin valide a été ignorée.',
  themeMissingFile: 'La contribution de thème {{contributedPath}} est absente ou non valide.',
  vsixNoUsable: 'Le VSIX n’a aucun thème de couleurs utilisable.',
  themeNoLicense: 'L’extension ne déclare pas de licence.',
  themeChooseFile:
    'Choisissez un fichier .json, .jsonc ou .vsix VS Code ne contenant que des thèmes.',
  dragSource: 'Faites glisser {{name}} pour changer la priorité de la source',
  dragSourceHint:
    'Faites glisser verticalement ; au clavier ou avec un lecteur d’écran, utilisez les boutons fléchés',
  moveEarlier: 'Monter {{name}}',
  moveLater: 'Descendre {{name}}',
  builtIn: 'intégrée',
  foundAt: 'Trouvé dans {{location}}',
  httpStatus: ' · HTTP {{httpStatus}}',
  alwaysFirst: 'TOUJOURS EN PREMIER',
  enableSource: 'Activer {{name}}',
  testing: 'Test en cours…',
  testSource: 'Tester',
  edit: 'Modifier',
  previewJsonOnly: 'L’aperçu n’est disponible que pour les catalogues JSON.',
  editSource: 'Modifier la source personnalisée',
  moveNeedsCredentials:
    'Si vous changez le serveur, le port ou le protocole, saisissez à nouveau les identifiants enregistrés.',
  newSource: 'Nouvelle source personnalisée',
  connectCatalog: 'Connecter un catalogue',
  sourceType: 'Type de source',
  sourceId: 'ID de la source',
  displayName: 'Nom affiché',
  urlTemplate: 'Modèle d’URL',
  fixedExtension: 'Extension fixe',
  moduleRegex: 'Regex de module (facultatif)',
  webdavUrl: 'URL de base WebDAV',
  remoteRoot: 'Racine distante',
  webdavNote:
    'La navigation WebDAV est limitée à un niveau de répertoire ; les chemins restent dans cette racine et n’exécutent jamais de contenu distant.',
  host: 'Hôte',
  port: 'Port',
  transportSecurity: 'Sécurité du transport',
  explicitFtps: 'FTPS explicite',
  anonymous: 'Anonyme',
  ftpsMobile:
    'Le FTPS explicite n’est pas disponible sur mobile, faute de vérification du certificat et du nom d’hôte. Utilisez FTP ou configurez cette source sur un moteur hôte Node/Electron.',
  username: 'Nom d’utilisateur',
  password: 'Mot de passe',
  keepExisting: 'Laisser vide pour conserver l’existant',
  pathTemplate: 'Modèle de chemin',
  credentialType: 'Type d’identifiant',
  privateKey: 'Clé privée',
  sshPassword: 'Mot de passe SSH (écriture seule)',
  storedKeep: 'Enregistré en sécurité · laisser vide pour conserver',
  privateKeyWrite: 'Clé privée (écriture seule)',
  passphrase: 'Phrase secrète (écriture seule, facultative)',
  credentialWillClear: 'L’IDENTIFIANT SERA EFFACÉ',
  credentialStored: 'IDENTIFIANT ENREGISTRÉ',
  keepCredential: 'Conserver l’identifiant enregistré',
  clearCredential: 'Effacer l’identifiant enregistré',
  scpTemplate: 'Modèle de chemin SCP',
  hostFingerprint: 'Empreinte SHA-256 épinglée de la clé d’hôte',
  fingerprintPlaceholder: 'empreinte base64, sans sha256:',
  catalogUrl: 'URL du catalogue',
  urlJsonPath: 'JSONPath des URL',
  nameJsonPath: 'JSONPath des noms (facultatif)',
  indexRefresh: 'Jours d’actualisation de l’index',
  fetchingPreview: 'Récupération de l’aperçu…',
  previewMapping: 'Prévisualiser le mappage du catalogue',
  previewLiveNote: 'L’aperçu interroge le catalogue en direct sans enregistrer cette source.',
  livePreview: 'Aperçu du catalogue en direct',
  noMapped: 'Le catalogue n’a renvoyé aucune entrée mappée.',
  rawSnippet: 'EXTRAIT JSON BRUT (4 PREMIERS KIO)',
  owner: 'Propriétaire',
  repository: 'Dépôt',
  branch: 'Branche',
  pathPrefix: 'Préfixe de chemin',
  githubToken: 'Jeton GitHub (facultatif)',
  optionalToken: 'Jeton facultatif',
  tokenWillClear: 'LE JETON SERA EFFACÉ',
  tokenStored: 'JETON ENREGISTRÉ',
  keepToken: 'Conserver le jeton enregistré',
  clearToken: 'Effacer le jeton enregistré',
  treeRefresh: 'Jours d’actualisation de l’arborescence',
  retryRejected: 'Réessayer la modification refusée',
  ackResume: 'Acquitter et reprendre l’enregistrement en attente',
  saving: 'Enregistrement…',
  saveSource: 'Enregistrer la source',
  working: 'Traitement…',
  deleteSource: 'Supprimer la source',
  deleteSourceConfirm: 'Supprimer {{name}} ? Cette action est irréversible.',
  confirmDelete: 'Supprimer définitivement',
  keepSource: 'Conserver la source',
  authentication: 'Authentification',
  noAuth: 'Aucune authentification',
  basicAuth: 'Authentification basique',
  publicHeaders: 'En-têtes publics (JSON)',
  secretHeaders: 'En-têtes secrets (JSON)',
  headersStoredHint:
    '{{storedSecretHeaders}} en-tête(s) secret(s) enregistré(s) · saisissez du JSON pour remplacer',
  headersWillClear: 'LES EN-TÊTES SERONT EFFACÉS',
  headersStored: '{{storedSecretHeaders}} EN-TÊTE(S) SECRET(S) ENREGISTRÉ(S)',
  keepHeaders: 'Conserver les en-têtes enregistrés',
  clearHeaders: 'Effacer les en-têtes enregistrés',
  errIdName: 'L’ID et le nom de la source sont obligatoires.',
  errHttpTemplate: 'Le modèle d’URL HTTP doit contenir @mib@.',
  errFtp: 'L’hôte FTP et un chemin contenant @mib@ sont obligatoires.',
  errFtpsMobile:
    'Le FTPS explicite n’est pas disponible sur mobile, faute de vérification du certificat et du nom d’hôte.',
  errSsh: 'L’hôte SSH, l’utilisateur et la racine sont obligatoires.',
  errFingerprint:
    'Confirmez l’empreinte SHA-256 observée de la clé d’hôte SSH avant d’enregistrer.',
  errScp: 'Le modèle de chemin SCP doit contenir @mib@.',
  errCatalog: 'L’URL du catalogue et le JSONPath des URL sont obligatoires.',
  errWebdav: 'L’URL de base WebDAV et la racine distante sont obligatoires.',
  errWebdavScheme: 'L’URL de base WebDAV doit utiliser HTTP ou HTTPS.',
  errGithub: 'Le propriétaire, le dépôt et la branche GitHub sont obligatoires.',
  errHeaders: 'Les en-têtes doivent être un objet JSON à valeurs textuelles.',
  privateCache: 'Cache privé du moteur adressé par contenu',
  kindHttp: 'Modèle HTTP',
  kindJson: 'Catalogue JSON',
  kindGithub: 'Arborescence GitHub',
  lastUsed: 'Dernière utilisation {{when}}',
  neverUsed: 'Jamais utilisée',
  noResult: 'Aucun résultat',
  cacheHits_zero: '{{count}} accès au cache',
  cacheHits_one: '{{count}} accès au cache',
  cacheHits_two: '{{count}} accès au cache',
  cacheHits_few: '{{count}} accès au cache',
  cacheHits_many: '{{count}} accès au cache',
  cacheHits_other: '{{count}} accès au cache',
  cisco_inventory: 'Inventaire',
  cisco_sensors: 'Capteurs',
  cisco_memory: 'Mémoire',
  cisco_software: 'Logiciel',
  cisco_neighbors: 'Voisins',
  cisco_stack: 'Pile',
  currentVersion: 'Actuelle {{version}}',
  availableVersion: 'disponible {{version}}',
  cisco_identity: 'Identité',
  kwMotion: 'apparence, accessibilité, mouvement réduit, animation',
  kwDirection: 'réglages, langue, région, rtl, ltr, redémarrer',
  kwNotify: 'réglages, notification, test, alerte',
  kwDiagnostics: 'diagnostics, assistance, incident',
  cisco_cpu: 'CPU',
  themeNoPicker: 'Aucun sélecteur de thème natif n’est configuré.',
  themeFileTooBig: '{{name}} dépasse la taille limite d’importation de thème.',
  infoUncertain: 'L’hôte n’a pas répondu : {{reason}}. Nouvelle demande sous peu.',
  graphsHeading: 'Graphiques',
  graphRange: 'Plage de temps par défaut des graphiques',
  refresh_adaptive: 'Adaptative',
  refresh_fixed: 'Fixe',
  refresh_manual: 'Actualisation manuelle',
  diskPhase_error: 'en échec',
  diskPhase_uncertain: 'au résultat inconnu',
  permission_default: 'non demandée',
  permission_denied: 'refusée',
  permission_unsupported: 'non prise en charge',
  permission_granted: 'accordée',
};

export const settingsPagesAr: SettingsPagesMessages = {
  liveIntro: 'قيم عامة آمنة مع تجاوزات اختيارية لكل وكيل محفوظ.',
  liveAgentOverride: 'تجاوز الوكيل',
  liveGlobalDefault: 'الافتراضي العام',
  liveStatus_confirmed: 'تم الحفظ والتأكيد.',
  liveStatus_dirty: 'توجد تغييرات غير محفوظة.',
  liveStatus_queued: 'الحفظ في قائمة الانتظار.',
  liveStatus_updating: 'جارٍ الحفظ…',
  liveStatus_success: 'تم الحفظ بنجاح.',
  'liveStatus_error-reverted': 'رُفض الحفظ؛ استُعيدت آخر القيم المؤكدة. {{reason}}',
  liveStatus_uncertain: 'نتيجة الحفظ غير مؤكدة؛ جارٍ فحص الإعدادات البعيدة. {{reason}}',
  liveStatus_conflict: 'الإعدادات البعيدة تختلف عن القيم المرسلة. {{reason}}',
  liveBoolean_auto: 'تلقائي',
  liveBoolean_switch: 'مفتاح تبديل',
  liveBoolean_select: 'قائمة',
  resolverStatus_uncertain: 'نتيجة الحفظ غير مؤكدة؛ تحقق من الإعدادات البعيدة. {{reason}}',
  prefStatus_confirmed: 'تم الحفظ والتأكيد.',
  prefStatus_dirty: 'يوجد تغيير غير محفوظ في التفضيل.',
  prefStatus_queued: 'حفظ التفضيل في قائمة الانتظار.',
  prefStatus_updating: 'جارٍ حفظ التفضيل…',
  prefStatus_success: 'تم حفظ التفضيل بنجاح.',
  'prefStatus_error-reverted': 'رُفض التفضيل؛ استُعيدت آخر قيمة مؤكدة. {{reason}}',
  prefStatus_uncertain: 'نتيجة التفضيل غير مؤكدة؛ تحقق من القيمة البعيدة. {{reason}}',
  prefStatus_conflict: 'التفضيل البعيد يختلف عن القيمة المرسلة. {{reason}}',
  prefNoAuthority: 'لم يُرجع تطبيق سطح المكتب تفضيل تحديث موثوقًا.',
  prefHostRejected: 'رفض تطبيق سطح المكتب تغيير التفضيل.',
  retentionStatus_confirmed: 'تم الحفظ والتأكيد.',
  retentionStatus_dirty: 'يوجد تغيير غير محفوظ في مدة الاحتفاظ.',
  retentionStatus_queued: 'حفظ الاحتفاظ في قائمة الانتظار.',
  retentionStatus_updating: 'جارٍ حفظ الاحتفاظ…',
  retentionStatus_success: 'تم حفظ الاحتفاظ بنجاح.',
  'retentionStatus_error-reverted': 'رُفض الاحتفاظ؛ استُعيدت آخر قيمة مؤكدة. {{reason}}',
  retentionStatus_uncertain: 'نتيجة الاحتفاظ غير مؤكدة؛ تحقق من حالة المحرك. {{reason}}',
  retentionStatus_conflict: 'الاحتفاظ لدى المحرك يختلف عن القيمة المرسلة. {{reason}}',
  retentionDiffers: 'أرجع المحرك قيمة احتفاظ مختلفة.',
  retentionDegraded: 'لا يزال حفظ الحزم متدهورًا.',
  cacheStatus_confirmed: 'تم تأكيد حالة الذاكرة المؤقتة.',
  cacheStatus_queued: 'مسح الذاكرة المؤقتة في قائمة الانتظار.',
  cacheStatus_updating: 'جارٍ مسح ذاكرة التبعيات المؤقتة…',
  cacheStatus_success: 'تم مسح ذاكرة التبعيات المؤقتة بنجاح.',
  'cacheStatus_error-reverted': 'رُفض المسح؛ استُعيدت آخر ذاكرة مؤقتة مؤكدة. {{reason}}',
  cacheStatus_uncertain: 'نتيجة المسح غير مؤكدة؛ تحقق من ذاكرة المحرك المؤقتة. {{reason}}',
  cacheStatus_conflict: 'ذاكرة المحرك المؤقتة تتعارض مع طلب المسح. {{reason}}',
  cacheDiffers: 'تختلف ذاكرة المحرك المؤقتة عن المسح المرسل وعن آخر حالة مؤكدة.',
  cacheStillFull: 'قبل المحرك المسح لكنه لا يزال يُبلغ عن إدخالات مخزنة.',
  engineDestination: 'المحرك المتصل',
  desktopDestination: 'محرك سطح المكتب على هذا الحاسوب',
  lanDestination: 'خادم الشبكة المحلية على {{host}}',
  switchMapNeedsTwo: 'يلزم وجود لقطتين على الأقل لخريطة المبدّل.',
  vsThemeTooLarge: 'يتجاوز السمة حد الأمان البالغ {{limit}} بايت.',
  vsThemeBadJson: 'ملف JSONC للسمة غير صالح: {{detail}}.',
  vsThemeNotObject: 'يجب أن تكون سمة VS Code كائن JSON.',
  vsThemeName: 'يجب أن يكون اسم السمة نصًا لا يزيد على 120 محرفًا.',
  vsThemeIncludePath: 'يجب أن يكون تضمين السمة مسارًا نسبيًا آمنًا.',
  vsThemeColors: 'يجب أن تكون ألوان السمة كائنًا.',
  vsThemeDepth: 'عمق تضمين السمة يتجاوز {{limit}}.',
  vsThemeIncludeUnsafe: 'تضمين السمة غير آمن.',
  vsThemeCycle: 'اكتُشفت حلقة في تضمينات السمة.',
  liveName_refreshIntervalMs: 'الفاصل الزمني للتحديث',
  liveName_staleAfterMs: 'مهلة التقادم',
  liveName_writeDebounceMs: 'مهلة إرسال التغيير',
  liveName_documentAutoCollapseThreshold: 'حد الطي التلقائي',
  liveName_maximumUploadBytes: 'الحد الأقصى لبايتات الرفع المُعدّة',
  liveScope: 'نطاق الإعدادات',
  liveGlobalDefaults: 'الإعدادات الافتراضية العامة',
  liveResetOverrides: 'إعادة ضبط تجاوزات الوكيل',
  liveScopeFailed: 'تعذّر تحميل هذا النطاق: {{error}}',
  liveLoading: 'جارٍ تحميل إعدادات MIB المباشرة المعتمدة…',
  liveRetryLoading: 'إعادة محاولة التحميل',
  liveRefreshStrategy: 'استراتيجية التحديث',
  liveInterval: 'فاصل التحديث (مللي ثانية)',
  liveStaleAfter: 'يُعد قديمًا بعد (مللي ثانية)',
  livePauseHidden: 'إيقاف الاستقصاء التكيفي مؤقتًا عند الإخفاء',
  livePauseHiddenHint: 'تجنّب تحميل الجهاز في الخلفية عندما لا تكون مساحة MIB المباشرة ظاهرة.',
  liveWorkers: 'عمال المسح',
  liveSequential: '1 · تسلسلي',
  liveConcurrent: '{{scanConcurrency}} · متزامن',
  liveConcurrentNote:
    'تفتح عمليات المسح المتزامنة عدة جلسات SNMP مع هذا الوكيل. خفّض القيمة إذا أسقط الجهاز الطلبات أو أصبح المعالج مقيَّدًا.',
  liveShowReadOnly: 'عرض الكائنات للقراءة فقط',
  liveShowReadOnlyHint:
    'عند الإيقاف تبقى الشجرة مركزة على القيم القابلة للتعديل. تظل القيم المقفلة متاحة عند التفعيل.',
  liveWriteTrigger: 'مشغّل الكتابة',
  liveConfirmSet: 'تأكيد كل Set',
  liveSendBlur: 'الإرسال عند مغادرة الحقل',
  liveSendChange: 'الإرسال عند التغيير',
  liveDebounce: 'مهلة تجميع التغييرات (0–2000 مللي ثانية)',
  liveVerifySets: 'التحقق من عمليات Set الناجحة',
  liveVerifySetsHint: 'اقرأ القيمة من الجهاز قبل عرض التعديل على أنه مؤكد.',
  liveTwoState: 'القيم ثنائية الحالة',
  livePreferFormatted: 'تفضيل القيم المنسقة',
  livePreferFormattedHint:
    'استخدم تسميات enum ومخرجات DISPLAY-HINT مع الاحتفاظ بالقيم الخام أسفلها.',
  liveAutoCollapse: 'طي الكائن بعد عدد من المثيلات',
  liveFileTransfer: 'تفعيل عمليات نقل الملفات المُدارة',
  liveFileTransferHint:
    'مطلوب لمحوّلات الشركات المصنّعة التي تجهز ملفًا خارج رسالة SNMP. متوقف افتراضيًا.',
  liveMaxUpload: 'الحد الأقصى لبايتات الرفع المجهّز',
  saveChanges: 'حفظ التغييرات',
  cancelRevert: 'إلغاء / استرجاع',
  retry: 'إعادة المحاولة',
  acknowledge: 'إقرار',
  checkRemote: 'التحقق من القيمة البعيدة',
  aboutHeading: 'حول MIB Beacon',
  version: 'الإصدار {{version}}',
  copyright:
    'حقوق النشر لمساهمي LibreStatic. مرخّص بموجب {{license}}. يأتي هذا البرنامج دون أي ضمان.',
  sourceForVersion: 'الشيفرة المصدرية لهذا الإصدار بالتحديد',
  hideLicenses: 'إخفاء تراخيص الاعتماديات',
  showLicenses: 'تراخيص الاعتماديات ({{length}})',
  buildExclusions:
    'تُسجَّل الاستثناءات الخاصة بالبناء فقط في المخزون المُولَّد ولا تُربط في تطبيقات الإصدار.',
  packetStorage: 'تخزين التقاط الحزم',
  packetStorageNote:
    'تحتفظ وحدة التحكم المباشرة بتدفق محدود في الذاكرة. تُخزَّن سجلات الحزم النهائية أيضًا كنص JSON Lines دوّار حتى هذا الحد؛ القيمة 0 تعطّل الحفظ على القرص.',
  retentionLoading: 'جارٍ تحميل حالة الاحتفاظ بالحزم المعتمدة…',
  retentionFailed: 'تعذّر تحميل الاحتفاظ بالحزم. {{error}}',
  retentionLabel: 'الاحتفاظ (MiB، 0–256)',
  saveLimit: 'حفظ الحد',
  openConsole: 'فتح وحدة تحكم الحزم',
  retryingDisk: 'جارٍ إعادة محاولة الكتابة على القرص…',
  retryDisk: 'إعادة محاولة الكتابة على القرص',
  diskRetryStatus: 'إعادة الكتابة على القرص: {{phase}}. {{error}}',
  persisted: '{{value}} MiB محفوظة',
  rawSnmpWarning:
    'قد يحتوي SNMP الخام على سلاسل المجتمع وقيم غير مشفّرة. تحتفظ صادرات PCAPNG ببايتات حمولة UDP كما هي وتشير في تعليقات الحزم إلى ترويسات IP/UDP المعاد بناؤها.',
  resolverActivity: 'نشاط المحلِّل الأخير',
  noResolverOps: 'لا توجد عمليات للمحلِّل بعد.',
  cacheModules_zero: 'لا توجد وحدات',
  cacheModules_one: 'وحدة واحدة',
  cacheModules_two: 'وحدتان',
  cacheModules_few: '{{count}} وحدات',
  cacheModules_many: '{{count}} وحدة',
  cacheModules_other: '{{count}} وحدة',
  cacheBytes: '{{bytes}} على مضيف المحرك',
  clearCache: 'مسح ذاكرة التخزين المؤقت',
  retryClear: 'إعادة محاولة المسح',
  dismiss: 'تجاهل',
  checkCache: 'فحص ذاكرة المحرك المؤقتة',
  layoutNote:
    'إعادة نسب الأجزاء المقسومة المحفوظة وحجم لوحة الحزم إلى القيم الافتراضية المتجاوبة. تبقى الأجزاء الحالية تعمل؛ وتُطبَّق القيم عند إعادة تحميلها أو تغيير حجمها.',
  resetSplit: 'إعادة ضبط الأجزاء المقسومة',
  resetDock: 'إعادة ضبط لوحة الحزم',
  consolePlacement: 'وحدة الحزم في النوافذ المنخفضة',
  consolePlacementHint:
    'يفتح الوضع التلقائي الوحدة بجانب الصفحة عندما تكون النافذة عريضة وارتفاعها أقل من 480 بكسل. أما أسفل الصفحة فيُبقي العرض كاملاً للصفحة.',
  consolePlacement_auto: 'تلقائي',
  consolePlacement_bottom: 'أسفل الصفحة',
  cmdConsolePlacement: 'تغيير مكان فتح وحدة الحزم في النوافذ المنخفضة',
  notifyIntro: 'عناصر تحكم اختيارية صريحة لإشعارات قواعد المصائد وتنبيهات المراقبة المحلية.',
  notifyUnsupported:
    'هذا المضيف لا يدعم الإشعارات. تبقى إشعارات القواعد والمراقبة معطلة إلى أن توفر المنصة محوّل إشعارات.',
  trapNotify: 'إشعارات قواعد المصائد',
  trapNotifyHint: 'عرض إشعار محلي عندما تطابق مصيدة مستلمة قاعدة محفوظة.',
  watchNotify: 'إشعارات تنبيهات المراقبة',
  watchNotifyHint: 'عرض إشعار محلي عند تجاوز عتبة مراقبة في الأدوات.',
  permissionState:
    'حالة الإذن: {{notificationPermission}}. فعّل الإشعارات صراحةً قبل تغيير خياراتها.',
  permissionGranted:
    'مُنح الإذن. يمكن للفئات المفعّلة إرسال الإشعارات دون طلب الإذن عند أحداث المصائد أو المراقبة.',
  requestPermission: 'طلب إذن الإشعارات',
  testNotification: 'إرسال إشعار تجريبي',
  resolverRoom: 'غرفة تحكم المحلِّل',
  resolverRoomSubtitle: 'الخصوصية وترتيب المصادر وذاكرة التخزين المؤقت والأدلة الخارجية',
  privacyHeading: 'الخصوصية والأتمتة',
  resolverSettingsLoading: 'جارٍ تحميل إعدادات المحلِّل المعتمدة…',
  resolverSettingsFailed: 'تعذّر تحميل إعدادات المحلِّل. {{error}}',
  enableResolver: 'تفعيل المحلِّل',
  enableResolverHint: 'السماح لذاكرة التخزين المؤقت والمصادر المهيأة بحل الوحدات.',
  autoResolve: 'حل الاستيرادات المفقودة تلقائيًا',
  autoResolveHint: 'يعمل فقط بعد أن يبلّغ استيراد محلي عن اعتماديات مفقودة.',
  externalConsent: 'الموافقة على الوصول الخارجي',
  consentNote: 'لا يمكن تذكّر الموافقة إلا من مطالبة الإفصاح. يمكنك إلغاؤها هنا في أي وقت.',
  revoke: 'إلغاء الموافقة',
  askEveryTime: 'السؤال في كل مرة',
  capsLoading: 'لا تزال معلومات قدرات المحرك قيد التحميل.',
  runtimeCaps: 'قدرات التشغيل',
  runtimeCapsNote:
    'تُعلَن الميزات الخاصة بالمضيف هنا قبل أن تحاول الشاشات المعتمدة عليها استخدامها. وتُبقي حالات التهيئة وعدم التوفر الإجراء التالي ظاهرًا.',
  hostName: 'المضيف: {{host}}',
  available: 'متاح',
  sourcePriority: 'أولوية المصادر',
  sourcePriorityNote:
    'تُفحص ذاكرة المحرك المؤقتة أولًا دائمًا؛ ثم المصادر الخارجية المهيأة بهذا الترتيب.',
  addSource: 'إضافة مصدر',
  testModule: 'وحدة الاختبار',
  testModuleExample: 'IF-MIB',
  refresh: 'تحديث',
  ackContinue: 'إقرار ومتابعة',
  reconcileEngine: 'مطابقة مع المحرك',
  transferHeading: 'استيراد / تصدير المصادر المخصصة',
  transferNote:
    'يجري حجب البيانات الحساسة من الصادرات عمدًا. تبقى بيانات الاعتماد في مخزن أسرار مضيف المحرك ويجب إدخالها مجددًا على محرك آخر.',
  transferPlaceholder: 'يظهر JSON المُصدَّر هنا، أو الصق إعدادات لاستيرادها…',
  generateExport: 'إنشاء تصدير محجوب',
  importPasted: 'استيراد الإعدادات الملصقة',
  desktopUpdates: 'تحديثات سطح المكتب',
  updatePrefLoading: 'جارٍ تحميل تفضيل التحديث المعتمد…',
  updatePrefFailed: 'تعذّر تحميل تفضيل التحديث. {{error}}',
  autoCheck: 'التحقق من التحديثات تلقائيًا',
  autoCheckHint:
    'متوقف افتراضيًا. يتيح تفعيله لإصدارات سطح المكتب المحزّمة الاتصال بـ GitHub Releases بعد بدء التشغيل.',
  savePreference: 'حفظ التفضيل',
  checking: 'جارٍ التحقق…',
  checkNow: 'تحقق الآن',
  downloadUpdate: 'تنزيل التحديث',
  restartInstall: 'إعادة التشغيل والتثبيت',
  updaterNote:
    'تستخدم إصدارات AppImage وNSIS وdmg أداة التحديث هذه. أما deb/rpm فتُحدَّث يدويًا؛ وFlatpak يُحدَّث عبر Flathub.',
  platformUpdates: 'تتولى آلية الحزم أو المتجر في هذه المنصة تحديثات التطبيق.',
  toolsExportsHeading: 'الأدوات والتصدير',
  toolsDefaultsNote:
    'تُستخدم القيم الافتراضية عند فتح تصدير مراقبة جديد. وهي لا تضيف مطلقًا بيانات اعتماد أو عناوين أهداف أو مراجع أسرار إلى الملفات المُولَّدة.',
  exportFormat: 'تنسيق تصدير المراقبة الافتراضي',
  exportName: 'اسم التصدير الافتراضي',
  exportPoll: 'ثواني الاستقصاء الافتراضية (5–86400)',
  exportDescriptions: 'تضمين الأوصاف افتراضيًا',
  exportDefaultsSaved:
    'تُحفظ القيم الافتراضية محليًا ويمكن تغييرها دون التأثير في المسودات المؤكدة.',
  portMapper: 'مخطط منافذ المبدّل',
  portMapperNote:
    'يحدّ من أعمال الاكتشاف وسجل اللقطات محليًا. تبقى الصفوف منخفضة الثقة ظاهرة افتراضيًا لكنها تُعلَّم دائمًا بأنها غير موثوقة.',
  rowCap: 'الحد الأقصى للصفوف الخام (1,000–100,000)',
  staleThreshold: 'عتبة تقادم الأدلة بالمللي ثانية (0–86400000)',
  snapshotRetention: 'الاحتفاظ باللقطات (1–100)',
  includeLowConfidence: 'تضمين الصفوف منخفضة الثقة افتراضيًا',
  ciscoSnapshot: 'لقطة جهاز Cisco',
  ciscoNote:
    'اختر أقسامًا مستقلة للقراءة فقط وأبقِ حدود الجمع صريحة. غياب نص MIB الخاص بالشركة لا يعطّل أبدًا بيانات الهوية أو المخزون القياسية.',
  rowsPerSection: 'الصفوف لكل قسم (100–100000)',
  sectionTimeout: 'مهلة القسم بالمللي ثانية (1000–120000)',
  diffThreshold: 'عتبة الفرق المتغير % (0–100)',
  rawOids: 'عرض OID الخام في تفاصيل اللقطة',
  mibWorkspace: 'مساحة عمل مصادر MIB',
  mibWorkspaceNote:
    'اضبط تحرير المسودات دون تغيير الفهرس النشط. تُقيَّد القيم ضمن حدود محلية آمنة.',
  autosaveDelay: 'مهلة الحفظ التلقائي بالمللي ثانية (0–5000)',
  revisionRetention: 'الاحتفاظ بالمراجعات الظاهرة (5–30)',
  nativeLimit: 'حد المحرر الأصلي بالبايت (16 KiB–256 KiB)',
  diffDescriptions: 'تضمين الأوصاف في المقارنة الافتراضية',
  nativeCap: 'الحد الأصلي {{nativeEditorLimitBytes}} KiB',
  loadError: 'خطأ في التحميل',
  loadingCaps: 'جارٍ التحميل',
  online: 'متصل',
  disabledCaps: 'معطّل',
  expectedSources: 'كان المتوقع مصفوفة من المصادر المُصدَّرة.',
  importedSources_zero: 'لم تُستورد أي تعريفات مصادر',
  importedSources_one: 'تم استيراد تعريف مصدر مخصص واحد',
  importedSources_two: 'تم استيراد تعريفي مصدرين مخصصين',
  importedSources_few: 'تم استيراد {{count}} تعريفات مصادر مخصصة',
  importedSources_many: 'تم استيراد {{count}} تعريف مصدر مخصص',
  importedSources_other: 'تم استيراد {{count}} تعريف مصدر مخصص',
  exportReady: 'التصدير جاهز. تُستثنى كلمات المرور والرموز والترويسات السرية.',
  notifyNotSupported: 'هذا المضيف لا يدعم الإشعارات.',
  restartUnavailable: 'إعادة التشغيل لتطبيق التخطيط غير متاحة على هذا المضيف.',
  cmdShowSection: 'عرض إعدادات {{label}}',
  cmdMotion: 'التفضيلات: الحركة',
  restarting: 'تجري إعادة تشغيل MIB Beacon.',
  directionActive: 'اتجاه اللغة المحددة مفعّل بالفعل.',
  permissionAlready: 'إذن الإشعارات ممنوح بالفعل.',
  grantBeforeTest: 'امنح إذن الإشعارات قبل إرسال اختبار.',
  testTitle: 'إشعار تجريبي من MIB Beacon',
  testBody: 'يعمل تسليم الإشعارات المحلية.',
  testSent: 'أُرسل الإشعار التجريبي',
  grantFirst: 'امنح إذن الإشعارات أولًا.',
  cmdResetSplit: 'إعادة ضبط تخطيط الأجزاء المقسومة',
  splitRestored: 'استُعيدت الإعدادات الافتراضية للأجزاء المقسومة',
  confirmResetSplit: 'إعادة ضبط تخطيط الأجزاء المقسومة؟',
  splitSizesDefault: 'ستعود أحجام الأجزاء المحفوظة إلى قيمها الافتراضية.',
  cmdResetDock: 'إعادة ضبط تخطيط لوحة الحزم',
  dockRestored: 'استُعيدت الإعدادات الافتراضية للوحة الحزم',
  confirmResetDock: 'إعادة ضبط تخطيط لوحة الحزم؟',
  dockSizeDefault: 'سيعود حجم لوحة الحزم المحفوظ إلى قيمته الافتراضية.',
  cmdOpenDiagnostics: 'فتح التشخيصات المحلية',
  cmdCheckUpdates: 'التحقق من تحديثات التطبيق',
  updatesUnavailable: 'تحديثات التطبيق غير متاحة على هذا المضيف.',
  updateRunning: 'يجري التحقق من التحديثات بالفعل.',
  cmdSaveLive: 'حفظ إعدادات MIB المباشرة',
  liveNoChanges: 'لا توجد تغييرات غير محفوظة في نطاق MIB المباشر الحالي.',
  liveInvalid: 'إعدادات MIB المباشرة غير صالحة.',
  confirmSaveLive: 'حفظ إعدادات MIB المباشرة؟',
  cmdCancelLive: 'إلغاء تغييرات MIB المباشرة',
  liveNoDraft: 'لا توجد مسودة قابلة للإلغاء في نطاق MIB المباشر الحالي.',
  cmdRetryLive: 'إعادة محاولة تغيير MIB المباشر',
  liveNoRejected: 'لا يوجد تغيير مرفوض لإعادة محاولته في نطاق MIB المباشر الحالي.',
  confirmRetryLive: 'إعادة محاولة تغيير MIB المباشر؟',
  cmdReconcileLive: 'مطابقة إعدادات MIB المباشرة',
  liveNotUncertain: 'نطاق MIB المباشر الحالي ليس في حالة غير مؤكدة.',
  cmdAckLive: 'الإقرار برفض MIB المباشر',
  liveNoAck: 'لا يوجد رفض للإقرار به في نطاق MIB المباشر الحالي.',
  confirmAckLive: 'الإقرار واستئناف إعدادات MIB المباشرة؟',
  cmdSaveUpdatePref: 'حفظ تفضيل التحديث',
  updateNoChange: 'لا يوجد تغيير غير محفوظ في تفضيل التحديث.',
  confirmSaveUpdate: 'حفظ تفضيل التحديث؟',
  cmdCancelUpdate: 'إلغاء تغيير تفضيل التحديث',
  updateNoDraft: 'لا توجد مسودة قابلة للإلغاء لتفضيل التحديث.',
  cmdRetryUpdate: 'إعادة محاولة تغيير تفضيل التحديث',
  updateNoRejected: 'لا يوجد تغيير مرفوض لإعادة محاولته في تفضيل التحديث.',
  confirmRetryUpdate: 'إعادة محاولة تغيير تفضيل التحديث؟',
  cmdReconcileUpdate: 'مطابقة تفضيل التحديث',
  updateNotUncertain: 'تفضيل التحديث ليس في حالة غير مؤكدة.',
  cmdAckUpdate: 'الإقرار برفض تفضيل التحديث',
  updateNoAck: 'لا يوجد رفض للإقرار به في تفضيل التحديث.',
  cmdSaveResolver: 'حفظ إعدادات المحلِّل',
  resolverNoChanges: 'لا توجد تغييرات غير محفوظة في إعدادات المحلِّل.',
  confirmSaveResolver: 'حفظ إعدادات المحلِّل؟',
  cmdCancelResolver: 'إلغاء تغييرات المحلِّل',
  resolverNoDraft: 'لا توجد مسودة قابلة للإلغاء لإعدادات المحلِّل.',
  cmdRetryResolver: 'إعادة محاولة تغيير المحلِّل',
  resolverNoRejected: 'لا يوجد تغيير مرفوض لإعادة محاولته في إعدادات المحلِّل.',
  confirmRetryResolver: 'إعادة محاولة تغيير المحلِّل؟',
  cmdReconcileResolver: 'مطابقة إعدادات المحلِّل',
  resolverNotUncertain: 'إعدادات المحلِّل ليست في حالة غير مؤكدة.',
  cmdAckResolver: 'الإقرار برفض المحلِّل',
  resolverNoAck: 'لا يوجد رفض للإقرار به في إعدادات المحلِّل.',
  cmdSaveRetention: 'حفظ حد الاحتفاظ بالحزم',
  retentionNoChange: 'لا يوجد تغيير غير محفوظ في الاحتفاظ بالحزم.',
  retentionInvalid: 'الاحتفاظ بالحزم غير صالح.',
  confirmSaveRetention: 'حفظ حد الاحتفاظ بالحزم؟',
  cmdCancelRetention: 'إلغاء تغيير الاحتفاظ بالحزم',
  retentionNoDraft: 'لا توجد مسودة قابلة للإلغاء للاحتفاظ بالحزم.',
  cmdRetryRetention: 'إعادة محاولة تغيير الاحتفاظ بالحزم',
  retentionNoRejected: 'لا يوجد تغيير مرفوض لإعادة محاولته في الاحتفاظ بالحزم.',
  confirmRetryRetention: 'إعادة محاولة تغيير الاحتفاظ بالحزم؟',
  cmdReconcileRetention: 'مطابقة الاحتفاظ بالحزم',
  retentionNotUncertain: 'الاحتفاظ بالحزم ليس في حالة غير مؤكدة.',
  cmdAckRetention: 'الإقرار برفض الاحتفاظ بالحزم',
  retentionNoAck: 'لا يوجد رفض للإقرار به في الاحتفاظ بالحزم.',
  themesInstalled_zero: 'لم تُثبَّت أي سمات',
  themesInstalled_one: 'تم تثبيت سمة واحدة',
  themesInstalled_two: 'تم تثبيت سمتين',
  themesInstalled_few: 'تم تثبيت {{count}} سمات',
  themesInstalled_many: 'تم تثبيت {{count}} سمة',
  themesInstalled_other: 'تم تثبيت {{count}} سمة',
  themeUnsafePath: 'مسار أرشيف غير آمن: {{path}}.',
  themeTooLarge: 'يتجاوز {{name}} حد الأمان البالغ {{VSCODE_THEME_MAX_BYTES}} بايت.',
  vsixBadZip: 'دليل ZIP في VSIX غير صالح.',
  vsixZip64: 'أرشيفات VSIX من نوع ZIP64 غير مدعومة.',
  vsixTooMany: 'يحتوي VSIX على أكثر من {{maxEntries}} مدخلًا.',
  vsixBadBounds: 'حدود دليل ZIP في VSIX غير صالحة.',
  vsixBadEntry: 'مدخل في دليل ZIP لـ VSIX غير صالح.',
  vsixEncrypted: 'مدخلات VSIX المشفرة غير مدعومة.',
  vsixZip64Entry: 'مدخلات VSIX من نوع ZIP64 غير مدعومة.',
  vsixEntryBounds: 'حدود مدخل دليل ZIP في VSIX غير صالحة.',
  vsixExpanded: 'تتجاوز بيانات VSIX بعد فك الضغط حد الأمان.',
  vsixDirSize: 'حجم دليل ZIP في VSIX غير صالح.',
  vsixRatio: 'تتجاوز نسبة ضغط VSIX حد الأمان.',
  vsixBytes: 'يتجاوز VSIX حد الأمان البالغ {{maxArchiveBytes}} بايت.',
  vsixInvalid: 'أرشيف VSIX غير صالح أو غير مدعوم: {{value}}',
  vsixNoPackage: 'لا يحتوي VSIX على ملف package.json للإضافة.',
  vsixPackageBig: 'ملف package.json في VSIX كبير جدًا.',
  vsixPackageJson: 'ملف package.json في VSIX ليس JSON صالحًا.',
  vsixNoThemes: 'لا يحتوي VSIX على أي سمات ألوان.',
  vsixManyThemes: 'يقدّم VSIX عددًا كبيرًا جدًا من سمات الألوان.',
  themeBadContribution: 'تم تجاهل إسهام سمة غير صالح.',
  themeNoPath: 'تم تجاهل إسهام سمة دون مسار صالح.',
  themeMissingFile: 'إسهام السمة {{contributedPath}} مفقود أو غير صالح.',
  vsixNoUsable: 'لا يحتوي VSIX على سمات ألوان قابلة للاستخدام.',
  themeNoLicense: 'لا تحدد الإضافة ترخيصًا.',
  themeChooseFile: 'اختر ملف .json أو .jsonc أو .vsix للسمات فقط من VS Code.',
  dragSource: 'اسحب {{name}} لتغيير أولوية المصدر',
  dragSourceHint: 'اسحب عموديًا؛ يمكن لمستخدمي لوحة المفاتيح وقارئ الشاشة استخدام أزرار الأسهم',
  moveEarlier: 'تقديم {{name}}',
  moveLater: 'تأخير {{name}}',
  builtIn: 'مدمج',
  foundAt: 'عُثر عليه في {{location}}',
  httpStatus: ' · HTTP {{httpStatus}}',
  alwaysFirst: 'دائمًا أولًا',
  enableSource: 'تفعيل {{name}}',
  testing: 'جارٍ الاختبار…',
  testSource: 'اختبار',
  edit: 'تعديل',
  previewJsonOnly: 'المعاينة متاحة لكتالوجات JSON فقط.',
  editSource: 'تعديل المصدر المخصص',
  moveNeedsCredentials:
    'عند تغيير الخادم أو المنفذ أو البروتوكول يجب إدخال بيانات الاعتماد المحفوظة من جديد.',
  newSource: 'مصدر مخصص جديد',
  connectCatalog: 'ربط كتالوج',
  sourceType: 'نوع المصدر',
  sourceId: 'معرّف المصدر',
  displayName: 'اسم العرض',
  urlTemplate: 'قالب URL',
  fixedExtension: 'امتداد ثابت',
  moduleRegex: 'تعبير نمطي للوحدة (اختياري)',
  webdavUrl: 'عنوان WebDAV الأساسي',
  remoteRoot: 'الجذر البعيد',
  webdavNote:
    'يقتصر تصفح WebDAV على مستوى دليل واحد؛ تبقى المسارات داخل هذا الجذر ولا يُنفَّذ أي محتوى بعيد.',
  host: 'المضيف',
  port: 'المنفذ',
  transportSecurity: 'أمان النقل',
  explicitFtps: 'FTPS الصريح',
  anonymous: 'مجهول',
  ftpsMobile:
    'FTPS الصريح غير متاح على الأجهزة المحمولة لعدم دعم التحقق من الشهادة واسم المضيف. استخدم FTP أو هيّئ هذا المصدر على محرك مضيف Node/Electron.',
  username: 'اسم المستخدم',
  password: 'كلمة المرور',
  keepExisting: 'اتركه فارغًا للإبقاء على الحالي',
  pathTemplate: 'قالب المسار',
  credentialType: 'نوع بيانات الاعتماد',
  privateKey: 'المفتاح الخاص',
  sshPassword: 'كلمة مرور SSH (للكتابة فقط)',
  storedKeep: 'مخزّن بأمان · اتركه فارغًا للإبقاء عليه',
  privateKeyWrite: 'المفتاح الخاص (للكتابة فقط)',
  passphrase: 'عبارة المرور (للكتابة فقط، اختيارية)',
  credentialWillClear: 'ستُمسح بيانات الاعتماد',
  credentialStored: 'بيانات الاعتماد مخزنة',
  keepCredential: 'الإبقاء على بيانات الاعتماد المخزنة',
  clearCredential: 'مسح بيانات الاعتماد المخزنة',
  scpTemplate: 'قالب مسار SCP',
  hostFingerprint: 'بصمة SHA-256 المثبّتة لمفتاح المضيف',
  fingerprintPlaceholder: 'البصمة بترميز base64 دون sha256:',
  catalogUrl: 'عنوان الكتالوج',
  urlJsonPath: 'JSONPath للعنوان',
  nameJsonPath: 'JSONPath للاسم (اختياري)',
  indexRefresh: 'أيام تحديث الفهرس',
  fetchingPreview: 'جارٍ جلب المعاينة…',
  previewMapping: 'معاينة تعيين الكتالوج',
  previewLiveNote: 'تستخدم المعاينة نقطة نهاية الكتالوج المباشرة دون حفظ هذا المصدر.',
  livePreview: 'معاينة الكتالوج المباشرة',
  noMapped: 'لم يُرجع الكتالوج أي إدخالات معيّنة.',
  rawSnippet: 'مقتطف JSON الخام (أول 4 KIB)',
  owner: 'المالك',
  repository: 'المستودع',
  branch: 'الفرع',
  pathPrefix: 'بادئة المسار',
  githubToken: 'رمز GitHub (اختياري)',
  optionalToken: 'رمز اختياري',
  tokenWillClear: 'سيُمسح الرمز',
  tokenStored: 'الرمز مخزن',
  keepToken: 'الإبقاء على الرمز المخزن',
  clearToken: 'مسح الرمز المخزن',
  treeRefresh: 'أيام تحديث الشجرة',
  retryRejected: 'إعادة محاولة التغيير المرفوض',
  ackResume: 'الإقرار واستئناف الحفظ المنتظر',
  saving: 'جارٍ الحفظ…',
  saveSource: 'حفظ المصدر',
  working: 'جارٍ العمل…',
  deleteSource: 'حذف المصدر',
  deleteSourceConfirm: 'هل تريد حذف {{name}}؟ لا يمكن التراجع عن ذلك.',
  confirmDelete: 'حذف نهائي',
  keepSource: 'الاحتفاظ بالمصدر',
  authentication: 'المصادقة',
  noAuth: 'دون مصادقة',
  basicAuth: 'المصادقة الأساسية',
  publicHeaders: 'الترويسات العامة (JSON)',
  secretHeaders: 'الترويسات السرية (JSON)',
  headersStoredHint: '{{storedSecretHeaders}} ترويسة سرية مخزنة · أدخل JSON للاستبدال',
  headersWillClear: 'ستُمسح الترويسات',
  headersStored: '{{storedSecretHeaders}} ترويسة سرية مخزنة',
  keepHeaders: 'الإبقاء على الترويسات المخزنة',
  clearHeaders: 'مسح الترويسات المخزنة',
  errIdName: 'معرّف المصدر واسمه مطلوبان.',
  errHttpTemplate: 'يجب أن يحتوي قالب عنوان HTTP على @mib@.',
  errFtp: 'مضيف FTP ومسار يحتوي على @mib@ مطلوبان.',
  errFtpsMobile:
    'FTPS الصريح غير متاح على الأجهزة المحمولة لعدم دعم التحقق من الشهادة واسم المضيف.',
  errSsh: 'مضيف SSH واسم المستخدم والجذر مطلوبة.',
  errFingerprint: 'أكّد بصمة SHA-256 الملاحظة لمفتاح مضيف SSH قبل الحفظ.',
  errScp: 'يجب أن يحتوي قالب مسار SCP على @mib@.',
  errCatalog: 'عنوان الكتالوج وJSONPath للعنوان مطلوبان.',
  errWebdav: 'عنوان WebDAV الأساسي والجذر البعيد مطلوبان.',
  errWebdavScheme: 'يجب أن يستخدم عنوان WebDAV الأساسي HTTP أو HTTPS.',
  errGithub: 'مالك GitHub والمستودع والفرع مطلوبة.',
  errHeaders: 'يجب أن تكون الترويسات كائن JSON بقيم نصية.',
  privateCache: 'ذاكرة مؤقتة خاصة بالمحرك ومعنونة حسب المحتوى',
  kindHttp: 'قالب HTTP',
  kindJson: 'كتالوج JSON',
  kindGithub: 'شجرة GitHub',
  lastUsed: 'آخر استخدام {{when}}',
  neverUsed: 'لم يُستخدم قط',
  noResult: 'لا توجد نتيجة',
  cacheHits_zero: 'لا توجد إصابات للذاكرة المؤقتة',
  cacheHits_one: 'إصابة واحدة للذاكرة المؤقتة',
  cacheHits_two: 'إصابتان للذاكرة المؤقتة',
  cacheHits_few: '{{count}} إصابات للذاكرة المؤقتة',
  cacheHits_many: '{{count}} إصابة للذاكرة المؤقتة',
  cacheHits_other: '{{count}} إصابة للذاكرة المؤقتة',
  cisco_inventory: 'المخزون',
  cisco_sensors: 'المستشعرات',
  cisco_memory: 'الذاكرة',
  cisco_software: 'البرمجيات',
  cisco_neighbors: 'الجيران',
  cisco_stack: 'المكدس',
  currentVersion: 'الحالي {{version}}',
  availableVersion: 'متاح {{version}}',
  cisco_identity: 'الهوية',
  kwMotion: 'المظهر، إمكانية الوصول، تقليل الحركة، الرسوم المتحركة',
  kwDirection: 'الإعدادات، اللغة، المنطقة، rtl، ltr، إعادة التشغيل',
  kwNotify: 'الإعدادات، إشعار، اختبار، تنبيه',
  kwDiagnostics: 'التشخيص، الدعم، المشكلة',
  cisco_cpu: 'CPU',
  themeNoPicker: 'لم يُهيَّأ منتقي سمات أصلي.',
  themeFileTooBig: 'يتجاوز {{name}} حد حجم استيراد السمات.',
  infoUncertain: 'لم يستجب المضيف: {{reason}}. ستُعاد المحاولة بعد قليل.',
  graphsHeading: 'الرسوم البيانية',
  graphRange: 'النطاق الزمني الافتراضي للرسوم البيانية',
  refresh_adaptive: 'تكيفي',
  refresh_fixed: 'ثابت',
  refresh_manual: 'تحديث يدوي',
  diskPhase_error: 'فشلت',
  diskPhase_uncertain: 'نتيجتها غير معروفة',
  permission_default: 'لم يُطلب',
  permission_denied: 'مرفوض',
  permission_unsupported: 'غير مدعوم',
  permission_granted: 'ممنوح',
};
