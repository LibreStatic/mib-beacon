/** Application shell: navigation, command palette, packet console, toasts and shared gates. */
export interface ShellUiMessages {
  nav: {
    browse: string;
    query: string;
    traps: string;
    tools: string;
    liveMibs: string;
    liveMibsDescription: string;
    agents: string;
    agentsDescription: string;
    settings: string;
    settingsDescription: string;
    mibWorkspace: string;
    mibWorkspaceDescription: string;
    more: string;
    moreSubtitle: string;
    brandKicker: string;
    regionLabel: string;
    commandPalette: string;
    commandsShort: string;
    shortcuts: string;
    shortcutsShort: string;
    newWindow: string;
    engineReady: string;
  };
  app: {
    cancel: string;
    continue: string;
    close: string;
    closeNamed: string;
    noOptions: string;
    clearSearch: string;
    showMore: string;
    openFileReviewFailed: string;
    walkFailed: string;
    openPalette: string;
    openPaletteHint: string;
    themesInstalled_one: string;
    themesInstalled_other: string;
    themeApplied: string;
    themesInstalled_zero: string;
    themesInstalled_two: string;
    themesInstalled_few: string;
    themesInstalled_many: string;
  };
  consent: {
    title: string;
    subtitle: string;
    heading: string;
    body: string;
    hosts: string;
    askAgainLabel: string;
    askAgain: string;
    remembered: string;
  };
  shortcuts: {
    overlay: string;
    palette: string;
    paletteLan: string;
    focusSearch: string;
    get: string;
    getNext: string;
    getBulk: string;
    walk: string;
    stageSet: string;
    stop: string;
    repeat: string;
    resize: string;
  };
  capability: {
    trapReceive: string;
    notify: string;
    sound: string;
    backgroundRuntime: string;
    commandDirect: string;
    commandShell: string;
    smtp: string;
    trapForward: string;
    resolverSsh: string;
    resolverWebDav: string;
    localFileWorkspace: string;
    applianceApi: string;
    diagnosticsExport: string;
    availableTitle: string;
    availableBody: string;
    configurationTitle: string;
    unavailableTitle: string;
  };
  capabilityReason: {
    waitingRegistry: string;
    noSound: string;
    mobileBackground: string;
    mobileBackgroundAlternative: string;
    noBackgroundAfterClose: string;
    keepOpenAlternative: string;
    mobileCommands: string;
    noCommandRunner: string;
    commandsDisabled: string;
    shellNeedsAppliance: string;
    shellDisabled: string;
    noEmail: string;
    noSsh: string;
    mobileWebDav: string;
    applianceNoWorkspace: string;
    apiNeedsAppliance: string;
    noDiagnostics: string;
  };
  command: {
    focusBrowseSearch: string;
    importMib: string;
    colorTheme: string;
    browseColorThemes: string;
    importColorTheme: string;
    createAgentProfile: string;
    showShortcuts: string;
    newWindow: string;
    openTrapReceiver: string;
    prepareTrap: string;
    automationHistory: string;
    pauseQueue: string;
    resumeQueue: string;
    newRule: string;
    editRule: string;
    newWatch: string;
    editWatch: string;
    testProfile: string;
    retryRun: string;
    cancelRun: string;
    browseSource: string;
    testSource: string;
    refreshListing: string;
    copyPath: string;
    importSelectedMib: string;
    checkSourceHealth: string;
    checkAllSourceHealth: string;
    cancelSourceHealth: string;
    openHealthHistory: string;
    toggleHealthSchedule: string;
    goTo: string;
  };
  commandKeywords: {
    navigate: string;
    focusBrowseSearch: string;
    importMib: string;
    colorTheme: string;
    browseColorThemes: string;
    importColorTheme: string;
    createAgentProfile: string;
    showShortcuts: string;
    newWindow: string;
    openTrapReceiver: string;
    prepareTrap: string;
    automation: string;
    resolver: string;
    openNavigate: string;
  };
  unavailableReason: {
    browseSource: string;
    testSource: string;
    refreshListing: string;
    copyPath: string;
    importSelectedMib: string;
    checkSourceHealth: string;
    checkAllSourceHealth: string;
    cancelSourceHealth: string;
    openHealthHistory: string;
    toggleHealthSchedule: string;
  };
  group: {
    Navigation: string;
    Application: string;
    Preferences: string;
    Agents: string;
    Traps: string;
    Automation: string;
    PacketConsole: string;
    Query: string;
    Browse: string;
    Tools: string;
    Settings: string;
    LiveMibs: string;
    MibWorkspace: string;
    Recents: string;
    Objects: string;
    Commands: string;
    Actions: string;
    LightThemes: string;
    DarkThemes: string;
    HighContrastThemes: string;
    Server: string;
  };
  palette: {
    emptyOidPrompt: string;
    emptyOid: string;
    emptyCommands: string;
    close: string;
    title: string;
    inputLabel: string;
    placeholder: string;
    clearRecentsLabel: string;
    clearRecents: string;
    footerKeys: string;
    openOid: string;
  };
  theme: {
    enableCatalog: string;
    selectPlaceholder: string;
    searchPlaceholder: string;
    catalogDisabled: string;
    title: string;
    closePicker: string;
    back: string;
    downloads_one: string;
    downloads_other: string;
    scheme_light: string;
    scheme_dark: string;
    highContrast: string;
    enableHint: string;
    browseHint: string;
    previewHint: string;
    verified: string;
    typeTwo: string;
    noMatches: string;
    footerKeys: string;
    footerPointer: string;
    downloads_zero: string;
    downloads_two: string;
    downloads_few: string;
    downloads_many: string;
  };
  packet: {
    activity: string;
    active: string;
    idle: string;
    noExporter: string;
    exported: string;
    collapse: string;
    open: string;
    resumeFeed: string;
    pauseFeed: string;
    clearHistory: string;
    alreadyEmpty: string;
    clearTitle: string;
    clearDescription: string;
    exportCapture: string;
    exportRunning: string;
    captureFirst: string;
    tab: string;
    inspector: string;
    resume: string;
    pause: string;
    clear: string;
    exporting: string;
    any: string;
    ok: string;
    errors: string;
    all: string;
    paused: string;
    waiting: string;
    bytes: string;
    select: string;
    footer: string;
    persistence_active: string;
    persistence_disabled: string;
    persistence_degraded: string;
    persistence_loading: string;
    status_valid: string;
    status_invalid: string;
    status_pending: string;
    unknownHost: string;
  };
  actions: {
    unresolved: string;
    enterAgentHost: string;
    setSent_one: string;
    setSent_other: string;
    notTable: string;
    noColumns: string;
    noIndex: string;
    commandLostOwnership: string;
    testLostOwnership: string;
    trapMutationLostOwnership: string;
    enterDestination: string;
    informSent: string;
    trapSent: string;
    resolverStatusUnavailable: string;
    sourceUpdated: string;
    sourceAdded: string;
    testSuperseded: string;
    objectGone: string;
    needsScalarOrColumn: string;
    notReadable: string;
    notWritable: string;
    needsInstance: string;
    walkRunning: string;
    operationUnavailable: string;
    adHoc: string;
    group: string;
    agent: string;
    setSent_zero: string;
    setSent_two: string;
    setSent_few: string;
    setSent_many: string;
  };
  import: {
    done_one: string;
    done_other: string;
    partial_one: string;
    partial_other: string;
    incomplete: string;
    expired: string;
    failed: string;
    done_zero: string;
    done_two: string;
    done_few: string;
    done_many: string;
    partial_zero: string;
    partial_two: string;
    partial_few: string;
    partial_many: string;
  };
  cacheAction: {
    label: string;
    title: string;
    description: string;
    loading: string;
    running: string;
    uncertain: string;
    empty: string;
  };
  importPanel: {
    parser: string;
    stage: {
      queued: string;
      parsing: string;
      applying: string;
      completed: string;
      cancelled: string;
      failed: string;
    };
    state: {
      started: string;
      resolving_cache: string;
      awaiting_consent: string;
      resolving: string;
      done: string;
      partial: string;
      incomplete: string;
      error: string;
      cancelled: string;
      expired: string;
    };
    startingResolver: string;
    finished: string;
    review: string;
    reviewHint: string;
    resolved: string;
    loaded: string;
    cancelParser: string;
    cancelResolution: string;
    cancelledByUser: string;
  };
  misc: {
    unload: string;
    resizeConsole: string;
    browseVendor: string;
    downloadImport: string;
    loadCached: string;
    unavailableOffline: string;
    browseThemes: string;
    actionsSection: string;
    tableIndexRequired: string;
    tableIndexIpv4: string;
    tableIndexInteger: string;
    retentionRange: string;
    wholeNumber: string;
    unsafeNumber: string;
    browserNotifications: string;
    watchThreshold: string;
    vsxRateLimit: string;
    vsxRequestFailed: string;
    vsxTwoChars: string;
    vsxInvalidSearch: string;
    vsxUntrustedUrl: string;
    vsxDownloadFailed: string;
    vsxUntrustedRedirect: string;
    vsxTooLarge: string;
    vsxLengthRequired: string;
  };
  actionName: {
    queryExportCsv: string;
    queryExportJson: string;
    queryCopyRow: string;
    queryGetRow: string;
    querySetRow: string;
    queryInspectRow: string;
    queryGraphRow: string;
    queryEditTarget: string;
    queryToggleSavedWork: string;
    browseClearModuleFocus: string;
    browseRefresh: string;
    browseOpenSelectedLive: string;
    browseShowConsole: string;
    browseHideConsole: string;
    toolsShowGraphs: string;
    toolsShowWatches: string;
    toolsShowDiscovery: string;
    toolsShowCompare: string;
    toolsShowPorts: string;
    toolsShowSwitchMap: string;
    toolsShowCisco: string;
    toolsShowReachability: string;
    toolsShowExports: string;
    toolsStartPattern: string;
    toolsStopPattern: string;
    toolsSampleNow: string;
    toolsAddSeries: string;
    toolsTogglePause: string;
    toolsExportChartPng: string;
    toolsExportSeriesCsv: string;
    toolsCycleRange: string;
    toolsSaveChart: string;
    toolsSaveChartAs: string;
    toolsDeleteChart: string;
    toolsStartDiscovery: string;
    toolsEditSetup: string;
    toolsStartCompare: string;
    toolsStartPorts: string;
    toolsStartSwitchMap: string;
    toolsSaveSwitchMap: string;
    toolsCompareSwitchMap: string;
    toolsExportSwitchMap: string;
    toolsFocusSwitchMapFilter: string;
    toolsStartReachability: string;
    toolsCancelDiscovery: string;
    toolsCancelCompare: string;
    toolsCancelPorts: string;
    toolsCancelSwitchMap: string;
    toolsProbeCiscoSnapshot: string;
    toolsStartCiscoSnapshot: string;
    toolsCompareCiscoSnapshot: string;
    toolsExportCiscoSnapshot: string;
    toolsFocusCiscoSnapshotFilter: string;
    toolsCancelCiscoSnapshot: string;
    toolsCancelReachability: string;
    trapsToggleReceiver: string;
    trapsApplyFilter: string;
    trapsResetFilter: string;
    trapsExportCsv: string;
    trapsExportJson: string;
    trapsCompose: string;
    trapsShowInbox: string;
    trapsShowRules: string;
    trapsShowV3Users: string;
    trapsRefresh: string;
    trapsClearCapture: string;
    packetsToggleConsole: string;
    packetsTogglePause: string;
    packetsClear: string;
    packetsExportPcapng: string;
    agentsRefresh: string;
    agentsNewProfile: string;
    agentsShowProfiles: string;
    agentsShowGroups: string;
    agentsReconcile: string;
    agentsRetry: string;
    agentsAcknowledge: string;
    liveMibsCreateProfile: string;
    liveMibsFocusSearch: string;
    liveMibsRefresh: string;
    liveMibsStopScan: string;
    liveMibsResumeAutoRefresh: string;
    mibWorkspaceOpen: string;
    mibWorkspaceNew: string;
    mibWorkspaceCloneSelected: string;
    mibWorkspaceValidate: string;
    mibWorkspaceCompareActive: string;
    mibWorkspaceActivate: string;
    mibWorkspaceExport: string;
    mibWorkspaceUndo: string;
    mibWorkspaceDiscard: string;
    mibWorkspaceReconcile: string;
    mibWorkspaceSearch: string;
    mibWorkspaceRestore: string;
    mibWorkspaceDelete: string;
    settingsShowAppearance: string;
    settingsShowMotion: string;
    settingsShowLanguage: string;
    settingsRestartLayoutDirection: string;
    settingsShowRuntime: string;
    settingsShowLiveMibs: string;
    settingsShowTools: string;
    settingsShowUpdates: string;
    settingsShowNotifications: string;
    settingsShowLayout: string;
    settingsShowPrivacy: string;
    settingsShowCache: string;
    settingsShowSources: string;
    settingsShowTransfer: string;
    settingsShowActivity: string;
    settingsShowAbout: string;
    settingsRequestNotificationPermission: string;
    settingsSendTestNotification: string;
    settingsResetSplitLayout: string;
    settingsResetPacketDock: string;
    settingsTogglePacketConsolePlacement: string;
    settingsOpenPacketConsole: string;
    settingsOpenDiagnostics: string;
    settingsCheckUpdate: string;
    settingsSaveLiveMibs: string;
    settingsCancelLiveMibs: string;
    settingsRetryLiveMibs: string;
    settingsReconcileLiveMibs: string;
    settingsAcknowledgeLiveMibs: string;
    settingsSaveUpdatePreference: string;
    settingsCancelUpdatePreference: string;
    settingsRetryUpdatePreference: string;
    settingsReconcileUpdatePreference: string;
    settingsAcknowledgeUpdatePreference: string;
    settingsSaveResolver: string;
    settingsCancelResolver: string;
    settingsRetryResolver: string;
    settingsReconcileResolver: string;
    settingsAcknowledgeResolver: string;
    settingsSavePacketRetention: string;
    settingsCancelPacketRetention: string;
    settingsRetryPacketRetention: string;
    settingsReconcilePacketRetention: string;
    settingsAcknowledgePacketRetention: string;
  };
  ownerName: {
    query: string;
    browse: string;
    tools: string;
    traps: string;
    packets: string;
    agents: string;
    liveMibs: string;
    mibWorkspace: string;
    settings: string;
    action: string;
  };
}

export const shellUiEn: ShellUiMessages = {
  nav: {
    browse: 'Browse',
    query: 'Query',
    traps: 'Traps',
    tools: 'Tools',
    liveMibs: 'Live MIBs',
    liveMibsDescription: 'Scan and edit live values from a saved target.',
    agents: 'Agents',
    agentsDescription: 'Create, test, edit, and delete saved SNMP targets.',
    settings: 'Settings',
    settingsDescription: 'Manage appearance, resolver, capture, and app preferences.',
    mibWorkspace: 'MIB Workspace',
    mibWorkspaceDescription: 'Edit, validate, compare, and activate isolated MIB source drafts.',
    more: 'More',
    moreSubtitle: 'Additional workspaces and preferences',
    brandKicker: 'Network workbench',
    regionLabel: 'Workbench navigation and actions',
    commandPalette: 'Command palette',
    commandsShort: 'Commands',
    shortcuts: 'Keyboard shortcuts',
    shortcutsShort: 'Shortcuts',
    newWindow: 'New window',
    engineReady: 'Engine ready',
  },
  app: {
    cancel: 'Cancel',
    continue: 'Continue',
    close: 'Close',
    closeNamed: 'Close {{name}}',
    noOptions: 'Nothing to choose here.',
    clearSearch: 'Clear search',
    showMore: 'Show more',
    openFileReviewFailed: 'Could not review the file opened by the operating system: {{reason}}',
    walkFailed: 'walk failed',
    openPalette: 'Open command palette',
    openPaletteHint: 'Search commands and loaded MIB objects',
    themesInstalled_one: 'Installed {{count}} color theme',
    themesInstalled_other: 'Installed {{count}} color themes',
    themeApplied: 'Installed and applied {{name}}.',
    themesInstalled_zero: 'Installed {{count}} color themes',
    themesInstalled_two: 'Installed {{count}} color themes',
    themesInstalled_few: 'Installed {{count}} color themes',
    themesInstalled_many: 'Installed {{count}} color themes',
  },
  consent: {
    title: 'External MIB lookup',
    subtitle: 'Review missing definitions and external hosts before continuing.',
    heading: 'Search configured external sources?',
    body: 'Local parsing found missing definitions. MIB Beacon can contact the enabled hosts below. Valid modules are cached on the engine host (the LAN server when using the web app). These sources are configured for lookup; they are not inherently trusted or endorsed.',
    hosts: 'Hosts: {{hosts}}',
    askAgainLabel: 'Ask me again before external MIB lookup',
    askAgain: 'Ask me again next time',
    remembered: 'External access will be remembered until revoked in Settings.',
  },
  shortcuts: {
    overlay: 'Open this shortcut overlay',
    palette: 'Open the command palette (desktop and supported browsers)',
    paletteLan: 'Open the command palette in Web LAN',
    focusSearch: 'Focus MIB search',
    get: 'Get',
    getNext: 'Get Next',
    getBulk: 'Get Bulk',
    walk: 'Walk',
    stageSet: 'Stage Set',
    stop: 'Stop the active operation',
    repeat: 'Repeat the selected query operation outside text fields',
    resize: 'Resize a focused split-pane divider',
  },
  capability: {
    trapReceive: 'Trap receiving',
    notify: 'Notifications',
    sound: 'Sound playback',
    backgroundRuntime: 'Background runtime',
    commandDirect: 'Direct commands',
    commandShell: 'Shell actions',
    smtp: 'SMTP delivery',
    trapForward: 'Trap forwarding',
    resolverSsh: 'SSH resolver sources',
    resolverWebDav: 'WebDAV resolver sources',
    localFileWorkspace: 'Local MIB workspace',
    applianceApi: 'Appliance API',
    diagnosticsExport: 'Diagnostics export',
    availableTitle: '{{name}} available',
    availableBody: '{{name}} is available on this host.',
    configurationTitle: '{{name}} needs configuration',
    unavailableTitle: '{{name}} unavailable',
  },
  capabilityReason: {
    waitingRegistry: 'Waiting for appliance capability registry.',
    noSound: 'Sound playback is unavailable on this host.',
    mobileBackground: 'Background monitoring is not implemented on mobile yet.',
    mobileBackgroundAlternative:
      'Keep the app in the foreground, or monitor from a MIB Beacon server.',
    noBackgroundAfterClose: 'This app cannot monitor after its window closes yet.',
    keepOpenAlternative: 'Keep the app open, or monitor from a MIB Beacon server.',
    mobileCommands: 'Direct system commands are unavailable on mobile.',
    noCommandRunner: 'This host has no command runner.',
    commandsDisabled: 'Command actions are disabled until explicitly enabled.',
    shellNeedsAppliance: 'Shell scripts require an appliance runtime.',
    shellDisabled: 'Shell actions are disabled until explicitly enabled.',
    noEmail: 'This host cannot send email.',
    noSsh: 'This host has no SSH client.',
    mobileWebDav: 'WebDAV resolver sources are unavailable on mobile.',
    applianceNoWorkspace: 'Appliance runtimes do not expose a local file workspace.',
    apiNeedsAppliance: 'The appliance API is only available on an appliance runtime.',
    noDiagnostics: 'Diagnostics are unavailable.',
  },
  command: {
    focusBrowseSearch: 'Focus Browse search',
    importMib: 'Import MIB',
    colorTheme: 'Preferences: Color Theme',
    browseColorThemes: 'Preferences: Browse Additional Color Themes',
    importColorTheme: 'Preferences: Import Color Theme',
    createAgentProfile: 'Create agent profile',
    showShortcuts: 'Show keyboard shortcuts',
    newWindow: 'New window',
    openTrapReceiver: 'Open Trap receiver',
    prepareTrap: 'Prepare Trap notification',
    automationHistory: 'Open automation history',
    pauseQueue: 'Pause automation queue',
    resumeQueue: 'Resume automation queue',
    newRule: 'Create trap rule',
    editRule: 'Edit trap rule',
    newWatch: 'Create watch',
    editWatch: 'Edit watch',
    testProfile: 'Test automation profile',
    retryRun: 'Retry automation run',
    cancelRun: 'Cancel queued automation run',
    browseSource: 'Browse resolver source',
    testSource: 'Test resolver source',
    refreshListing: 'Refresh resolver source listing',
    copyPath: 'Copy selected resolver path',
    importSelectedMib: 'Import selected remote MIB',
    checkSourceHealth: 'Check selected source health',
    checkAllSourceHealth: 'Check all resolver source health',
    cancelSourceHealth: 'Cancel resolver health checks',
    openHealthHistory: 'Open resolver health history',
    toggleHealthSchedule: 'Enable or disable resolver health schedule',
    goTo: 'Go to {{name}}',
  },
  commandKeywords: {
    navigate: 'navigate,tab,screen',
    focusBrowseSearch: 'mib,oid,find,catalog',
    importMib: 'file,load,catalog',
    colorTheme: 'appearance,color,theme,light,dark',
    browseColorThemes: 'appearance,color,theme,open vsx,install,download',
    importColorTheme: 'appearance,color,theme,json,jsonc,vsix,file',
    createAgentProfile: 'agent,target,snmp,profile,live mibs',
    showShortcuts: 'keys,help',
    newWindow: 'desktop,open',
    openTrapReceiver: 'trap,receive,listen',
    prepareTrap: 'trap,send,notification',
    automation: 'automation',
    resolver: 'resolver,source',
    openNavigate: 'open,navigate',
  },
  unavailableReason: {
    browseSource:
      'Browse requires a resolver source selected in the source browser; no browser controller is registered with the palette.',
    testSource:
      'Test requires a resolver source and module selected in Settings; neither selection is exposed to the palette.',
    refreshListing:
      'Refresh requires an active resolver browser session; no browser controller is registered with the palette.',
    copyPath:
      'Copy requires a selected remote file; the resolver browser does not expose a file selection to the palette.',
    importSelectedMib:
      'Import requires a selected remote MIB; the resolver browser does not expose a file selection to the palette.',
    checkSourceHealth:
      'Health check requires a resolver source selected in the health dashboard; no source is selected in the palette.',
    checkAllSourceHealth:
      'Resolver health actions are not registered with the palette; run Check enabled sources from Source priority settings.',
    cancelSourceHealth:
      'Cancel requires an active resolver health handle owned by the health dashboard; none is exposed to the palette.',
    openHealthHistory:
      'Health history requires a resolver source selected in the health dashboard; no source is selected in the palette.',
    toggleHealthSchedule:
      'Schedule changes require current resolver health and consent state; no health controller is registered with the palette.',
  },
  group: {
    Navigation: 'Navigation',
    Application: 'Application',
    Preferences: 'Preferences',
    Agents: 'Agents',
    Traps: 'Traps',
    Automation: 'Automation',
    PacketConsole: 'Packet Console',
    Query: 'Query',
    Browse: 'Browse',
    Tools: 'Tools',
    Settings: 'Settings',
    LiveMibs: 'Live MIBs',
    MibWorkspace: 'MIB Workspace',
    Recents: 'Recents',
    Objects: 'Objects',
    Commands: 'Commands',
    Actions: 'Actions',
    LightThemes: 'Light themes',
    DarkThemes: 'Dark themes',
    HighContrastThemes: 'High contrast themes',
    Server: 'Server',
  },
  palette: {
    emptyOidPrompt: 'Type an object name or numeric OID after @.',
    emptyOid: 'No loaded MIB objects match this search.',
    emptyCommands: 'No commands match this search.',
    close: 'Close command palette',
    title: 'Command palette',
    inputLabel: 'Command palette input',
    placeholder: 'Type a command or @ to search OIDs…',
    clearRecentsLabel: 'Clear command palette recents',
    clearRecents: 'Clear recents',
    footerKeys: '↑↓ Navigate · Enter Select · Esc Close',
    openOid: 'Open {{name}} at {{oid}}',
  },
  theme: {
    enableCatalog: 'Enable Open VSX theme catalog',
    selectPlaceholder: 'Select Color Theme (Up/Down Keys to Preview)',
    searchPlaceholder: 'Search licensed Open VSX color themes',
    catalogDisabled: 'Open VSX catalog is disabled',
    title: 'Color theme',
    closePicker: 'Close theme picker',
    back: 'Back',
    downloads_one: '{{count}} download',
    downloads_other: '{{count}} downloads',
    scheme_light: 'light',
    scheme_dark: 'dark',
    highContrast: 'high contrast',
    enableHint: 'Required before MIB Beacon contacts the Eclipse-hosted registry.',
    browseHint: 'Search and preview licensed themes from Open VSX.',
    previewHint: 'Hover or focus to preview. Press to apply.',
    verified: 'VERIFIED',
    typeTwo: 'Type at least two characters to search themes.',
    noMatches: 'No licensed color themes matched.',
    footerKeys: '↑↓ Preview · Enter Apply · Esc Back',
    footerPointer: 'Hover previews · Tap once previews · Tap again applies',
    downloads_zero: '{{count}} downloads',
    downloads_two: '{{count}} downloads',
    downloads_few: '{{count}} downloads',
    downloads_many: '{{count}} downloads',
  },
  packet: {
    activity: 'Packet activity: transmit {{tx}}, receive {{rx}}, errors {{errors}}',
    active: 'active',
    idle: 'idle',
    noExporter: 'This host does not provide a packet-capture file exporter.',
    exported: 'Exported {{name}}',
    collapse: 'Collapse packet console',
    open: 'Open packet console',
    resumeFeed: 'Resume packet feed',
    pauseFeed: 'Pause packet feed',
    clearHistory: 'Clear packet history',
    alreadyEmpty: 'Packet history is already empty.',
    clearTitle: 'Clear packet history?',
    clearDescription: 'Captured packet records will be removed from the current engine.',
    exportCapture: 'Export packet capture as PCAPNG',
    exportRunning: 'A packet export is already running.',
    captureFirst: 'Capture at least one packet before exporting.',
    tab: 'PACKETS',
    inspector: 'UDP PAYLOAD INSPECTOR · LIVE',
    resume: 'Resume',
    pause: 'Pause',
    clear: 'Clear',
    exporting: 'Exporting…',
    any: 'ANY',
    ok: 'OK',
    errors: 'ERR',
    all: 'ALL',
    paused: 'FEED PAUSED',
    waiting: 'Waiting for SNMP datagrams…',
    bytes: '{{count}} BYTES',
    select: 'Select a packet to inspect its exact wire payload.',
    footer:
      'Raw SNMP may expose community strings or unencrypted values. History: {{mode}} · {{size}} MiB cap.',
    persistence_active: 'active',
    persistence_disabled: 'disabled',
    persistence_degraded: 'degraded',
    persistence_loading: 'loading',
    status_valid: 'VALID',
    status_invalid: 'INVALID',
    status_pending: 'PENDING',
    unknownHost: 'unknown',
  },
  actions: {
    unresolved: 'OID or symbol "{{value}}" could not be resolved',
    enterAgentHost: 'Enter an agent host first.',
    setSent_one: 'Set request sent ({{count}} varbind)',
    setSent_other: 'Set request sent ({{count}} varbinds)',
    notTable: '{{name}} is not a table or entry',
    noColumns: '{{name}} does not expose any table columns',
    noIndex: 'Unable to resolve table index {{name}}',
    commandLostOwnership: 'Agent command lost engine ownership',
    testLostOwnership: 'Agent test lost engine ownership',
    trapMutationLostOwnership: 'Trap record mutation lost engine ownership',
    enterDestination: 'Enter a destination host first.',
    informSent: 'Inform sent',
    trapSent: 'Trap sent',
    resolverStatusUnavailable: 'Resolver operation status is unavailable: {{id}}',
    sourceUpdated: 'Source updated',
    sourceAdded: 'Source added',
    testSuperseded: 'Superseded by a newer source test.',
    objectGone: 'MIB object is no longer available: {{oid}}',
    needsScalarOrColumn: 'Get and Set require a scalar or column object.',
    notReadable: 'This object is not directly readable.',
    notWritable: 'This object is not writable.',
    needsInstance: 'Enter the row instance suffix before running this operation.',
    walkRunning: 'Stop the running walk before starting another operation.',
    operationUnavailable: 'This operation is unavailable.',
    adHoc: 'Ad hoc',
    group: 'Group',
    agent: 'Agent',
    setSent_zero: 'Set request sent ({{count}} varbinds)',
    setSent_two: 'Set request sent ({{count}} varbinds)',
    setSent_few: 'Set request sent ({{count}} varbinds)',
    setSent_many: 'Set request sent ({{count}} varbinds)',
  },
  import: {
    done_one: 'Imported {{count}} module',
    done_other: 'Imported {{count}} modules',
    partial_one: 'Imported {{count}} module · {{failed}} failed',
    partial_other: 'Imported {{count}} modules · {{failed}} failed',
    incomplete: 'Import incomplete: missing dependencies, the catalog was not changed',
    expired: 'Import expired before completing',
    failed: 'Import failed',
    done_zero: 'Imported {{count}} modules',
    done_two: 'Imported {{count}} modules',
    done_few: 'Imported {{count}} modules',
    done_many: 'Imported {{count}} modules',
    partial_zero: 'Imported {{count}} modules · {{failed}} failed',
    partial_two: 'Imported {{count}} modules · {{failed}} failed',
    partial_few: 'Imported {{count}} modules · {{failed}} failed',
    partial_many: 'Imported {{count}} modules · {{failed}} failed',
  },
  cacheAction: {
    label: 'Clear dependency cache',
    title: 'Clear dependency cache?',
    description: 'Cached dependency MIB files will be removed from the engine host.',
    loading: 'Cache statistics are still loading.',
    running: 'A cache clear is already in progress.',
    uncertain: 'Reconcile the uncertain cache clear before trying again.',
    empty: 'The dependency cache is already empty.',
  },
  importPanel: {
    parser: 'parser {{stage}}',
    stage: {
      queued: 'queued',
      parsing: 'parsing',
      applying: 'applying',
      completed: 'completed',
      cancelled: 'cancelled',
      failed: 'failed',
    },
    state: {
      started: 'started',
      resolving_cache: 'resolving-cache',
      awaiting_consent: 'awaiting-consent',
      resolving: 'resolving',
      done: 'done',
      partial: 'partial',
      incomplete: 'incomplete',
      error: 'error',
      cancelled: 'cancelled',
      expired: 'expired',
    },
    startingResolver: 'starting resolver',
    finished: 'finished',
    review: 'Parser review',
    reviewHint:
      'Confirmed catalog remains visible; the review is applied atomically by the engine.',
    resolved: 'Resolved: {{modules}}',
    loaded: 'Loaded: {{modules}}',
    cancelParser: 'Cancel parser',
    cancelResolution: 'Cancel resolution',
    cancelledByUser: 'Parser cancelled by the user',
  },
  misc: {
    unload: 'Unload',
    resizeConsole: 'Resize MIB operation console',
    browseVendor: 'Browse MIBs for {{vendor}}?',
    downloadImport: 'Download & import',
    loadCached: 'Load cached',
    unavailableOffline: 'Unavailable offline',
    browseThemes: '+ Browse Additional Color Themes...',
    actionsSection: 'Actions',
    tableIndexRequired: 'Every table index value is required',
    tableIndexIpv4: '{{name}} must be an IPv4 address',
    tableIndexInteger: '{{name}} must be an integer',
    retentionRange: 'Enter a whole number from 0 through 256 MiB.',
    wholeNumber: '{{name}} must be a whole number.',
    unsafeNumber: '{{name}} is outside the safe number range.',
    browserNotifications: 'browser notifications',
    watchThreshold: 'Watch threshold: {{name}}',
    vsxRateLimit: 'Open VSX rate limit reached. Try again later.',
    vsxRequestFailed: 'Open VSX request failed ({{status}}).',
    vsxTwoChars: 'Enter at least two characters to search themes.',
    vsxInvalidSearch: 'Open VSX returned an invalid search response.',
    vsxUntrustedUrl: 'Refused an untrusted Open VSX download URL.',
    vsxDownloadFailed: 'Open VSX download failed ({{status}}).',
    vsxUntrustedRedirect: 'Refused an Open VSX download redirected to an untrusted host.',
    vsxTooLarge: 'Open VSX theme exceeds the download safety limit.',
    vsxLengthRequired: 'Open VSX download requires Content-Length when streaming is unavailable.',
  },
  actionName: {
    queryExportCsv: 'Export csv',
    queryExportJson: 'Export json',
    queryCopyRow: 'Copy row',
    queryGetRow: 'Get row',
    querySetRow: 'Set row',
    queryInspectRow: 'Inspect row',
    queryGraphRow: 'Graph row',
    queryEditTarget: 'Edit target',
    queryToggleSavedWork: 'Toggle saved work',
    browseClearModuleFocus: 'Clear module focus',
    browseRefresh: 'Refresh',
    browseOpenSelectedLive: 'Open selected live',
    browseShowConsole: 'Show console',
    browseHideConsole: 'Hide console',
    toolsShowGraphs: 'Show graphs',
    toolsShowWatches: 'Show watches',
    toolsShowDiscovery: 'Show discovery',
    toolsShowCompare: 'Show compare',
    toolsShowPorts: 'Show ports',
    toolsShowSwitchMap: 'Show switch map',
    toolsShowCisco: 'Show cisco',
    toolsShowReachability: 'Show reachability',
    toolsShowExports: 'Show exports',
    toolsStartPattern: 'Start pattern',
    toolsStopPattern: 'Stop pattern',
    toolsSampleNow: 'Sample now',
    toolsAddSeries: 'Add series',
    toolsTogglePause: 'Toggle pause',
    toolsExportChartPng: 'Export chart png',
    toolsExportSeriesCsv: 'Export series csv',
    toolsCycleRange: 'Cycle range',
    toolsSaveChart: 'Save chart',
    toolsSaveChartAs: 'Save chart as',
    toolsDeleteChart: 'Delete chart',
    toolsStartDiscovery: 'Start discovery',
    toolsEditSetup: 'Edit tool setup',
    toolsStartCompare: 'Start compare',
    toolsStartPorts: 'Start ports',
    toolsStartSwitchMap: 'Start switch map',
    toolsSaveSwitchMap: 'Save switch map',
    toolsCompareSwitchMap: 'Compare switch map',
    toolsExportSwitchMap: 'Export switch map',
    toolsFocusSwitchMapFilter: 'Focus switch map filter',
    toolsStartReachability: 'Start reachability',
    toolsCancelDiscovery: 'Cancel discovery',
    toolsCancelCompare: 'Cancel compare',
    toolsCancelPorts: 'Cancel ports',
    toolsCancelSwitchMap: 'Cancel switch map',
    toolsProbeCiscoSnapshot: 'Probe cisco snapshot',
    toolsStartCiscoSnapshot: 'Start cisco snapshot',
    toolsCompareCiscoSnapshot: 'Compare cisco snapshot',
    toolsExportCiscoSnapshot: 'Export cisco snapshot',
    toolsFocusCiscoSnapshotFilter: 'Focus cisco snapshot filter',
    toolsCancelCiscoSnapshot: 'Cancel cisco snapshot',
    toolsCancelReachability: 'Cancel reachability',
    trapsToggleReceiver: 'Toggle receiver',
    trapsApplyFilter: 'Apply filter',
    trapsResetFilter: 'Reset filter',
    trapsExportCsv: 'Export csv',
    trapsExportJson: 'Export json',
    trapsCompose: 'Compose',
    trapsShowInbox: 'Show inbox',
    trapsShowRules: 'Show rules',
    trapsShowV3Users: 'Show v3 users',
    trapsRefresh: 'Refresh',
    trapsClearCapture: 'Clear capture',
    packetsToggleConsole: 'Toggle console',
    packetsTogglePause: 'Toggle pause',
    packetsClear: 'Clear',
    packetsExportPcapng: 'Export pcapng',
    agentsRefresh: 'Refresh',
    agentsNewProfile: 'New profile',
    agentsShowProfiles: 'Show profiles',
    agentsShowGroups: 'Show groups',
    agentsReconcile: 'Reconcile',
    agentsRetry: 'Retry',
    agentsAcknowledge: 'Acknowledge',
    liveMibsCreateProfile: 'Create profile',
    liveMibsFocusSearch: 'Focus search',
    liveMibsRefresh: 'Refresh',
    liveMibsStopScan: 'Stop scan',
    liveMibsResumeAutoRefresh: 'Resume auto refresh',
    mibWorkspaceOpen: 'Open',
    mibWorkspaceNew: 'New',
    mibWorkspaceCloneSelected: 'Clone selected',
    mibWorkspaceValidate: 'Validate',
    mibWorkspaceCompareActive: 'Compare active',
    mibWorkspaceActivate: 'Activate',
    mibWorkspaceExport: 'Export',
    mibWorkspaceUndo: 'Undo',
    mibWorkspaceDiscard: 'Discard',
    mibWorkspaceReconcile: 'Reconcile',
    mibWorkspaceSearch: 'Search',
    mibWorkspaceRestore: 'Restore',
    mibWorkspaceDelete: 'Delete',
    settingsShowAppearance: 'Show appearance',
    settingsShowMotion: 'Show motion',
    settingsShowLanguage: 'Show language',
    settingsRestartLayoutDirection: 'Restart layout direction',
    settingsShowRuntime: 'Show runtime',
    settingsShowLiveMibs: 'Show live mibs',
    settingsShowTools: 'Show tools',
    settingsShowUpdates: 'Show updates',
    settingsShowNotifications: 'Show notifications',
    settingsShowLayout: 'Show layout',
    settingsShowPrivacy: 'Show privacy',
    settingsShowCache: 'Show cache',
    settingsShowSources: 'Show sources',
    settingsShowTransfer: 'Show transfer',
    settingsShowActivity: 'Show activity',
    settingsShowAbout: 'Show about',
    settingsRequestNotificationPermission: 'Request notification permission',
    settingsSendTestNotification: 'Send test notification',
    settingsResetSplitLayout: 'Reset split layout',
    settingsResetPacketDock: 'Reset packet dock',
    settingsTogglePacketConsolePlacement: 'Change packet console position',
    settingsOpenPacketConsole: 'Open packet console',
    settingsOpenDiagnostics: 'Open diagnostics',
    settingsCheckUpdate: 'Check update',
    settingsSaveLiveMibs: 'Save live mibs',
    settingsCancelLiveMibs: 'Cancel live mibs',
    settingsRetryLiveMibs: 'Retry live mibs',
    settingsReconcileLiveMibs: 'Reconcile live mibs',
    settingsAcknowledgeLiveMibs: 'Acknowledge live mibs',
    settingsSaveUpdatePreference: 'Save update preference',
    settingsCancelUpdatePreference: 'Cancel update preference',
    settingsRetryUpdatePreference: 'Retry update preference',
    settingsReconcileUpdatePreference: 'Reconcile update preference',
    settingsAcknowledgeUpdatePreference: 'Acknowledge update preference',
    settingsSaveResolver: 'Save resolver',
    settingsCancelResolver: 'Cancel resolver',
    settingsRetryResolver: 'Retry resolver',
    settingsReconcileResolver: 'Reconcile resolver',
    settingsAcknowledgeResolver: 'Acknowledge resolver',
    settingsSavePacketRetention: 'Save packet retention',
    settingsCancelPacketRetention: 'Cancel packet retention',
    settingsRetryPacketRetention: 'Retry packet retention',
    settingsReconcilePacketRetention: 'Reconcile packet retention',
    settingsAcknowledgePacketRetention: 'Acknowledge packet retention',
  },
  ownerName: {
    query: 'Query',
    browse: 'Browse',
    tools: 'Tools',
    traps: 'Traps',
    packets: 'Packet console',
    agents: 'Agents',
    liveMibs: 'Live MIBs',
    mibWorkspace: 'MIB Workspace',
    settings: 'Settings',
    action: '{{owner}}: {{name}}',
  },
};

export const shellUiEs: ShellUiMessages = {
  nav: {
    browse: 'Explorar',
    query: 'Consulta',
    traps: 'Traps',
    tools: 'Herramientas',
    liveMibs: 'MIB en vivo',
    liveMibsDescription: 'Escaneá y editá valores en vivo de un destino guardado.',
    agents: 'Agentes',
    agentsDescription: 'Creá, probá, editá y eliminá destinos SNMP guardados.',
    settings: 'Ajustes',
    settingsDescription: 'Administrá apariencia, resolvedor, captura y preferencias de la app.',
    mibWorkspace: 'Espacio de trabajo MIB',
    mibWorkspaceDescription: 'Editá, validá, compará y activá borradores aislados de fuentes MIB.',
    more: 'Más',
    moreSubtitle: 'Otros espacios de trabajo y preferencias',
    brandKicker: 'Banco de trabajo de red',
    regionLabel: 'Navegación y acciones del banco de trabajo',
    commandPalette: 'Paleta de comandos',
    commandsShort: 'Comandos',
    shortcuts: 'Atajos de teclado',
    shortcutsShort: 'Atajos',
    newWindow: 'Ventana nueva',
    engineReady: 'Motor listo',
  },
  app: {
    cancel: 'Cancelar',
    continue: 'Continuar',
    close: 'Cerrar',
    closeNamed: 'Cerrar {{name}}',
    noOptions: 'No hay opciones para elegir.',
    clearSearch: 'Borrar búsqueda',
    showMore: 'Mostrar más',
    openFileReviewFailed:
      'No se pudo revisar el archivo abierto por el sistema operativo: {{reason}}',
    walkFailed: 'el recorrido falló',
    openPalette: 'Abrir la paleta de comandos',
    openPaletteHint: 'Buscá comandos y objetos MIB cargados',
    themesInstalled_one: 'Se instaló {{count}} tema de color',
    themesInstalled_other: 'Se instalaron {{count}} temas de color',
    themeApplied: 'Se instaló y aplicó {{name}}.',
    themesInstalled_zero: 'Se instalaron {{count}} temas de color',
    themesInstalled_two: 'Se instalaron {{count}} temas de color',
    themesInstalled_few: 'Se instalaron {{count}} temas de color',
    themesInstalled_many: 'Se instalaron {{count}} temas de color',
  },
  consent: {
    title: 'Búsqueda externa de MIB',
    subtitle: 'Revisá las definiciones faltantes y los hosts externos antes de continuar.',
    heading: '¿Buscar en las fuentes externas configuradas?',
    body: 'El análisis local encontró definiciones faltantes. MIB Beacon puede contactar a los hosts habilitados de abajo. Los módulos válidos se guardan en caché en el host del motor (el servidor LAN si usás la app web). Estas fuentes están configuradas para búsqueda; no implica que sean de confianza ni que estén avaladas.',
    hosts: 'Hosts: {{hosts}}',
    askAgainLabel: 'Volver a preguntarme antes de buscar MIB externas',
    askAgain: 'Volver a preguntar la próxima vez',
    remembered: 'El acceso externo se recordará hasta que lo revoques en Ajustes.',
  },
  shortcuts: {
    overlay: 'Abrir esta ayuda de atajos',
    palette: 'Abrir la paleta de comandos (escritorio y navegadores compatibles)',
    paletteLan: 'Abrir la paleta de comandos en Web LAN',
    focusSearch: 'Ir a la búsqueda de MIB',
    get: 'Get',
    getNext: 'Get Next',
    getBulk: 'Get Bulk',
    walk: 'Walk',
    stageSet: 'Preparar Set',
    stop: 'Detener la operación activa',
    repeat: 'Repetir la operación de consulta seleccionada fuera de campos de texto',
    resize: 'Redimensionar el divisor de paneles enfocado',
  },
  capability: {
    trapReceive: 'Recepción de traps',
    notify: 'Notificaciones',
    sound: 'Reproducción de sonido',
    backgroundRuntime: 'Ejecución en segundo plano',
    commandDirect: 'Comandos directos',
    commandShell: 'Acciones de shell',
    smtp: 'Envío SMTP',
    trapForward: 'Reenvío de traps',
    resolverSsh: 'Fuentes SSH del resolvedor',
    resolverWebDav: 'Fuentes WebDAV del resolvedor',
    localFileWorkspace: 'Espacio de trabajo MIB local',
    applianceApi: 'API del appliance',
    diagnosticsExport: 'Exportación de diagnósticos',
    availableTitle: '{{name}}: disponible',
    availableBody: '{{name}} está disponible en este host.',
    configurationTitle: '{{name}}: requiere configuración',
    unavailableTitle: '{{name}}: no disponible',
  },
  capabilityReason: {
    waitingRegistry: 'Esperando el registro de capacidades del appliance.',
    noSound: 'La reproducción de sonido no está disponible en este host.',
    mobileBackground: 'El monitoreo en segundo plano todavía no está implementado en móviles.',
    mobileBackgroundAlternative:
      'Mantené la app en primer plano o monitoreá desde un servidor MIB Beacon.',
    noBackgroundAfterClose: 'Esta app todavía no puede monitorear después de cerrar la ventana.',
    keepOpenAlternative: 'Mantené la app abierta o monitoreá desde un servidor MIB Beacon.',
    mobileCommands: 'Los comandos directos del sistema no están disponibles en móviles.',
    noCommandRunner: 'Este host no tiene ejecutor de comandos.',
    commandsDisabled:
      'Las acciones de comando están desactivadas hasta que las actives explícitamente.',
    shellNeedsAppliance: 'Los scripts de shell requieren un runtime de appliance.',
    shellDisabled: 'Las acciones de shell están desactivadas hasta que las actives explícitamente.',
    noEmail: 'Este host no puede enviar correo.',
    noSsh: 'Este host no tiene cliente SSH.',
    mobileWebDav: 'Las fuentes WebDAV del resolvedor no están disponibles en móviles.',
    applianceNoWorkspace:
      'Los runtimes de appliance no exponen un espacio de trabajo de archivos local.',
    apiNeedsAppliance: 'La API del appliance solo está disponible en un runtime de appliance.',
    noDiagnostics: 'Los diagnósticos no están disponibles.',
  },
  command: {
    focusBrowseSearch: 'Ir a la búsqueda de Explorar',
    importMib: 'Importar MIB',
    colorTheme: 'Preferencias: Tema de color',
    browseColorThemes: 'Preferencias: Explorar más temas de color',
    importColorTheme: 'Preferencias: Importar tema de color',
    createAgentProfile: 'Crear perfil de agente',
    showShortcuts: 'Mostrar atajos de teclado',
    newWindow: 'Ventana nueva',
    openTrapReceiver: 'Abrir el receptor de traps',
    prepareTrap: 'Preparar una notificación trap',
    automationHistory: 'Abrir el historial de automatización',
    pauseQueue: 'Pausar la cola de automatización',
    resumeQueue: 'Reanudar la cola de automatización',
    newRule: 'Crear regla de traps',
    editRule: 'Editar regla de traps',
    newWatch: 'Crear monitor',
    editWatch: 'Editar monitor',
    testProfile: 'Probar perfil de automatización',
    retryRun: 'Reintentar ejecución de automatización',
    cancelRun: 'Cancelar ejecución de automatización en cola',
    browseSource: 'Explorar fuente del resolvedor',
    testSource: 'Probar fuente del resolvedor',
    refreshListing: 'Actualizar el listado de la fuente',
    copyPath: 'Copiar la ruta seleccionada del resolvedor',
    importSelectedMib: 'Importar la MIB remota seleccionada',
    checkSourceHealth: 'Verificar el estado de la fuente seleccionada',
    checkAllSourceHealth: 'Verificar el estado de todas las fuentes',
    cancelSourceHealth: 'Cancelar las verificaciones de estado',
    openHealthHistory: 'Abrir el historial de estado del resolvedor',
    toggleHealthSchedule: 'Activar o desactivar la verificación programada',
    goTo: 'Ir a {{name}}',
  },
  commandKeywords: {
    navigate: 'navegar,pestaña,pantalla',
    focusBrowseSearch: 'mib,oid,buscar,catálogo',
    importMib: 'archivo,cargar,catálogo',
    colorTheme: 'apariencia,color,tema,claro,oscuro',
    browseColorThemes: 'apariencia,color,tema,open vsx,instalar,descargar',
    importColorTheme: 'apariencia,color,tema,json,jsonc,vsix,archivo',
    createAgentProfile: 'agente,destino,snmp,perfil,mib en vivo',
    showShortcuts: 'teclas,ayuda',
    newWindow: 'escritorio,abrir',
    openTrapReceiver: 'trap,recibir,escuchar',
    prepareTrap: 'trap,enviar,notificación',
    automation: 'automatización',
    resolver: 'resolvedor,fuente',
    openNavigate: 'abrir,navegar',
  },
  unavailableReason: {
    browseSource:
      'Para explorar hace falta una fuente seleccionada en el explorador de fuentes; la paleta no tiene ningún explorador registrado.',
    testSource:
      'Para probar hacen falta una fuente y un módulo seleccionados en Ajustes; la paleta no recibe esa selección.',
    refreshListing:
      'Para actualizar hace falta una sesión activa del explorador; la paleta no tiene ningún explorador registrado.',
    copyPath:
      'Para copiar hace falta un archivo remoto seleccionado; el explorador no comparte la selección con la paleta.',
    importSelectedMib:
      'Para importar hace falta una MIB remota seleccionada; el explorador no comparte la selección con la paleta.',
    checkSourceHealth:
      'La verificación requiere una fuente seleccionada en el panel de estado; la paleta no tiene ninguna.',
    checkAllSourceHealth:
      'Las acciones de estado no están registradas en la paleta; ejecutá la verificación de fuentes activas desde los ajustes de prioridad de fuentes.',
    cancelSourceHealth:
      'Para cancelar hace falta una verificación activa del panel de estado; la paleta no recibe ninguna.',
    openHealthHistory:
      'El historial requiere una fuente seleccionada en el panel de estado; la paleta no tiene ninguna.',
    toggleHealthSchedule:
      'Cambiar la programación requiere el estado actual y el consentimiento del resolvedor; la paleta no tiene ningún controlador registrado.',
  },
  group: {
    Navigation: 'Navegación',
    Application: 'Aplicación',
    Preferences: 'Preferencias',
    Agents: 'Agentes',
    Traps: 'Traps',
    Automation: 'Automatización',
    PacketConsole: 'Consola de paquetes',
    Query: 'Consulta',
    Browse: 'Explorar',
    Tools: 'Herramientas',
    Settings: 'Ajustes',
    LiveMibs: 'MIB en vivo',
    MibWorkspace: 'Espacio de trabajo MIB',
    Recents: 'Recientes',
    Objects: 'Objetos',
    Commands: 'Comandos',
    Actions: 'Acciones',
    LightThemes: 'Temas claros',
    DarkThemes: 'Temas oscuros',
    HighContrastThemes: 'Temas de alto contraste',
    Server: 'Servidor',
  },
  palette: {
    emptyOidPrompt: 'Escribí un nombre de objeto u OID numérico después de @.',
    emptyOid: 'Ningún objeto MIB cargado coincide con esta búsqueda.',
    emptyCommands: 'Ningún comando coincide con esta búsqueda.',
    close: 'Cerrar la paleta de comandos',
    title: 'Paleta de comandos',
    inputLabel: 'Entrada de la paleta de comandos',
    placeholder: 'Escribí un comando o @ para buscar OID…',
    clearRecentsLabel: 'Borrar los recientes de la paleta',
    clearRecents: 'Borrar recientes',
    footerKeys: '↑↓ Navegar · Enter Elegir · Esc Cerrar',
    openOid: 'Abrir {{name}} en {{oid}}',
  },
  theme: {
    enableCatalog: 'Activar el catálogo de temas de Open VSX',
    selectPlaceholder: 'Elegí un tema de color (flechas arriba/abajo para previsualizar)',
    searchPlaceholder: 'Buscar temas de color con licencia en Open VSX',
    catalogDisabled: 'El catálogo de Open VSX está desactivado',
    title: 'Tema de color',
    closePicker: 'Cerrar el selector de temas',
    back: 'Volver',
    downloads_one: '{{count}} descarga',
    downloads_other: '{{count}} descargas',
    scheme_light: 'claro',
    scheme_dark: 'oscuro',
    highContrast: 'alto contraste',
    enableHint: 'Necesario antes de que MIB Beacon contacte al registro alojado por Eclipse.',
    browseHint: 'Buscá y previsualizá temas con licencia de Open VSX.',
    previewHint: 'Pasá el cursor o enfocá para previsualizar. Presioná para aplicar.',
    verified: 'VERIFICADO',
    typeTwo: 'Escribí al menos dos caracteres para buscar temas.',
    noMatches: 'Ningún tema de color con licencia coincide.',
    footerKeys: '↑↓ Previsualizar · Enter Aplicar · Esc Volver',
    footerPointer: 'Pasar el cursor previsualiza · Un toque previsualiza · Otro toque aplica',
    downloads_zero: '{{count}} descargas',
    downloads_two: '{{count}} descargas',
    downloads_few: '{{count}} descargas',
    downloads_many: '{{count}} descargas',
  },
  packet: {
    activity: 'Actividad de paquetes: transmisión {{tx}}, recepción {{rx}}, errores {{errors}}',
    active: 'activa',
    idle: 'inactiva',
    noExporter: 'Este host no ofrece un exportador de capturas de paquetes.',
    exported: 'Se exportó {{name}}',
    collapse: 'Contraer la consola de paquetes',
    open: 'Abrir la consola de paquetes',
    resumeFeed: 'Reanudar el flujo de paquetes',
    pauseFeed: 'Pausar el flujo de paquetes',
    clearHistory: 'Borrar el historial de paquetes',
    alreadyEmpty: 'El historial de paquetes ya está vacío.',
    clearTitle: '¿Borrar el historial de paquetes?',
    clearDescription: 'Los registros de paquetes capturados se eliminarán del motor actual.',
    exportCapture: 'Exportar la captura de paquetes como PCAPNG',
    exportRunning: 'Ya hay una exportación de paquetes en curso.',
    captureFirst: 'Capturá al menos un paquete antes de exportar.',
    tab: 'PAQUETES',
    inspector: 'INSPECTOR DE CARGA UDP · EN VIVO',
    resume: 'Reanudar',
    pause: 'Pausar',
    clear: 'Borrar',
    exporting: 'Exportando…',
    any: 'TODOS',
    ok: 'OK',
    errors: 'ERR',
    all: 'TODOS',
    paused: 'FLUJO EN PAUSA',
    waiting: 'Esperando datagramas SNMP…',
    bytes: '{{count}} BYTES',
    select: 'Seleccioná un paquete para inspeccionar su contenido exacto.',
    footer:
      'SNMP sin procesar puede exponer comunidades o valores sin cifrar. Historial: {{mode}} · límite de {{size}} MiB.',
    persistence_active: 'activo',
    persistence_disabled: 'desactivado',
    persistence_degraded: 'degradado',
    persistence_loading: 'cargando',
    status_valid: 'VÁLIDO',
    status_invalid: 'NO VÁLIDO',
    status_pending: 'PENDIENTE',
    unknownHost: 'desconocido',
  },
  actions: {
    unresolved: 'No se pudo resolver el OID o símbolo "{{value}}"',
    enterAgentHost: 'Primero ingresá el host del agente.',
    setSent_one: 'Solicitud Set enviada ({{count}} varbind)',
    setSent_other: 'Solicitud Set enviada ({{count}} varbinds)',
    notTable: '{{name}} no es una tabla ni una entrada',
    noColumns: '{{name}} no expone columnas de tabla',
    noIndex: 'No se pudo resolver el índice de tabla {{name}}',
    commandLostOwnership: 'El comando de agente perdió la propiedad del motor',
    testLostOwnership: 'La prueba del agente perdió la propiedad del motor',
    trapMutationLostOwnership: 'El cambio del registro de traps perdió la propiedad del motor',
    enterDestination: 'Primero ingresá el host de destino.',
    informSent: 'Inform enviado',
    trapSent: 'Trap enviada',
    resolverStatusUnavailable:
      'El estado de la operación del resolvedor no está disponible: {{id}}',
    sourceUpdated: 'Fuente actualizada',
    sourceAdded: 'Fuente agregada',
    testSuperseded: 'Reemplazada por una prueba de fuente más reciente.',
    objectGone: 'El objeto MIB ya no está disponible: {{oid}}',
    needsScalarOrColumn: 'Get y Set requieren un objeto escalar o columna.',
    notReadable: 'Este objeto no se puede leer directamente.',
    notWritable: 'Este objeto no se puede escribir.',
    needsInstance: 'Ingresá el sufijo de instancia de la fila antes de ejecutar la operación.',
    walkRunning: 'Detené el recorrido en curso antes de iniciar otra operación.',
    operationUnavailable: 'Esta operación no está disponible.',
    adHoc: 'Ad hoc',
    group: 'Grupo',
    agent: 'Agente',
    setSent_zero: 'Solicitud Set enviada ({{count}} varbinds)',
    setSent_two: 'Solicitud Set enviada ({{count}} varbinds)',
    setSent_few: 'Solicitud Set enviada ({{count}} varbinds)',
    setSent_many: 'Solicitud Set enviada ({{count}} varbinds)',
  },
  import: {
    done_one: 'Se importó {{count}} módulo',
    done_other: 'Se importaron {{count}} módulos',
    partial_one: 'Se importó {{count}} módulo · fallaron {{failed}}',
    partial_other: 'Se importaron {{count}} módulos · fallaron {{failed}}',
    incomplete: 'Importación incompleta: faltan dependencias, el catálogo no cambió',
    expired: 'La importación venció antes de completarse',
    failed: 'La importación falló',
    done_zero: 'Se importaron {{count}} módulos',
    done_two: 'Se importaron {{count}} módulos',
    done_few: 'Se importaron {{count}} módulos',
    done_many: 'Se importaron {{count}} módulos',
    partial_zero: 'Se importaron {{count}} módulos · fallaron {{failed}}',
    partial_two: 'Se importaron {{count}} módulos · fallaron {{failed}}',
    partial_few: 'Se importaron {{count}} módulos · fallaron {{failed}}',
    partial_many: 'Se importaron {{count}} módulos · fallaron {{failed}}',
  },
  cacheAction: {
    label: 'Vaciar la caché de dependencias',
    title: '¿Vaciar la caché de dependencias?',
    description: 'Los archivos MIB de dependencias en caché se eliminarán del host del motor.',
    loading: 'Las estadísticas de la caché todavía se están cargando.',
    running: 'Ya hay un vaciado de caché en curso.',
    uncertain: 'Conciliá el vaciado de caché incierto antes de volver a intentar.',
    empty: 'La caché de dependencias ya está vacía.',
  },
  importPanel: {
    parser: 'analizador: {{stage}}',
    stage: {
      queued: 'en cola',
      parsing: 'analizando',
      applying: 'aplicando',
      completed: 'completada',
      cancelled: 'cancelada',
      failed: 'fallida',
    },
    state: {
      started: 'iniciada',
      resolving_cache: 'consultando la caché',
      awaiting_consent: 'esperando consentimiento',
      resolving: 'resolviendo',
      done: 'lista',
      partial: 'parcial',
      incomplete: 'incompleta',
      error: 'con error',
      cancelled: 'cancelada',
      expired: 'vencida',
    },
    startingResolver: 'iniciando el resolvedor',
    finished: 'terminado',
    review: 'Revisión del analizador',
    reviewHint:
      'El catálogo confirmado sigue visible; el motor aplica la revisión de forma atómica.',
    resolved: 'Resueltos: {{modules}}',
    loaded: 'Cargados: {{modules}}',
    cancelParser: 'Cancelar el análisis',
    cancelResolution: 'Cancelar la resolución',
    cancelledByUser: 'El usuario canceló el análisis',
  },
  misc: {
    unload: 'Descargar de memoria',
    resizeConsole: 'Redimensionar la consola de operaciones MIB',
    browseVendor: '¿Explorar MIB de {{vendor}}?',
    downloadImport: 'Descargar e importar',
    loadCached: 'Cargar de la caché',
    unavailableOffline: 'No disponible sin conexión',
    browseThemes: '+ Explorar más temas de color...',
    actionsSection: 'Acciones',
    tableIndexRequired: 'Se requieren todos los valores del índice de la tabla',
    tableIndexIpv4: '{{name}} debe ser una dirección IPv4',
    tableIndexInteger: '{{name}} debe ser un número entero',
    retentionRange: 'Ingresá un número entero de 0 a 256 MiB.',
    wholeNumber: '{{name}} debe ser un número entero.',
    unsafeNumber: '{{name}} está fuera del rango numérico seguro.',
    browserNotifications: 'notificaciones del navegador',
    watchThreshold: 'Umbral del monitor: {{name}}',
    vsxRateLimit: 'Se alcanzó el límite de solicitudes de Open VSX. Probá más tarde.',
    vsxRequestFailed: 'La solicitud a Open VSX falló ({{status}}).',
    vsxTwoChars: 'Escribí al menos dos caracteres para buscar temas.',
    vsxInvalidSearch: 'Open VSX devolvió una respuesta de búsqueda no válida.',
    vsxUntrustedUrl: 'Se rechazó una URL de descarga de Open VSX no confiable.',
    vsxDownloadFailed: 'La descarga de Open VSX falló ({{status}}).',
    vsxUntrustedRedirect: 'Se rechazó una descarga de Open VSX redirigida a un host no confiable.',
    vsxTooLarge: 'El tema de Open VSX supera el límite de seguridad de descarga.',
    vsxLengthRequired:
      'La descarga de Open VSX requiere Content-Length cuando no hay transmisión disponible.',
  },
  actionName: {
    queryExportCsv: 'Exportar CSV',
    queryExportJson: 'Exportar JSON',
    queryCopyRow: 'Copiar fila',
    queryGetRow: 'Get de la fila',
    querySetRow: 'Set de la fila',
    queryInspectRow: 'Inspeccionar fila',
    queryGraphRow: 'Graficar fila',
    queryEditTarget: 'Editar destino',
    queryToggleSavedWork: 'Mostrar u ocultar trabajo guardado',
    browseClearModuleFocus: 'Quitar el filtro de módulo',
    browseRefresh: 'Actualizar',
    browseOpenSelectedLive: 'Abrir la selección en vivo',
    browseShowConsole: 'Mostrar consola',
    browseHideConsole: 'Ocultar consola',
    toolsShowGraphs: 'Mostrar gráficos',
    toolsShowWatches: 'Mostrar monitores',
    toolsShowDiscovery: 'Mostrar descubrimiento',
    toolsShowCompare: 'Mostrar comparación',
    toolsShowPorts: 'Mostrar puertos',
    toolsShowSwitchMap: 'Mostrar mapa de switch',
    toolsShowCisco: 'Mostrar Cisco',
    toolsShowReachability: 'Mostrar alcance',
    toolsShowExports: 'Mostrar exportaciones',
    toolsStartPattern: 'Iniciar patrón',
    toolsStopPattern: 'Detener patrón',
    toolsSampleNow: 'Muestrear ahora',
    toolsAddSeries: 'Agregar serie',
    toolsTogglePause: 'Pausar o reanudar',
    toolsExportChartPng: 'Exportar gráfico como PNG',
    toolsExportSeriesCsv: 'Exportar series como CSV',
    toolsCycleRange: 'Cambiar el rango de tiempo',
    toolsSaveChart: 'Guardar gráfico',
    toolsSaveChartAs: 'Guardar gráfico como',
    toolsDeleteChart: 'Eliminar gráfico',
    toolsStartDiscovery: 'Iniciar descubrimiento',
    toolsEditSetup: 'Editar la configuración de la herramienta',
    toolsStartCompare: 'Iniciar comparación',
    toolsStartPorts: 'Iniciar puertos',
    toolsStartSwitchMap: 'Iniciar mapa de switch',
    toolsSaveSwitchMap: 'Guardar mapa de switch',
    toolsCompareSwitchMap: 'Comparar mapa de switch',
    toolsExportSwitchMap: 'Exportar mapa de switch',
    toolsFocusSwitchMapFilter: 'Ir al filtro del mapa de switch',
    toolsStartReachability: 'Iniciar prueba de alcance',
    toolsCancelDiscovery: 'Cancelar descubrimiento',
    toolsCancelCompare: 'Cancelar comparación',
    toolsCancelPorts: 'Cancelar puertos',
    toolsCancelSwitchMap: 'Cancelar mapa de switch',
    toolsProbeCiscoSnapshot: 'Sondear captura Cisco',
    toolsStartCiscoSnapshot: 'Iniciar captura Cisco',
    toolsCompareCiscoSnapshot: 'Comparar captura Cisco',
    toolsExportCiscoSnapshot: 'Exportar captura Cisco',
    toolsFocusCiscoSnapshotFilter: 'Ir al filtro de la captura Cisco',
    toolsCancelCiscoSnapshot: 'Cancelar captura Cisco',
    toolsCancelReachability: 'Cancelar prueba de alcance',
    trapsToggleReceiver: 'Iniciar o detener el receptor',
    trapsApplyFilter: 'Aplicar filtro',
    trapsResetFilter: 'Restablecer filtro',
    trapsExportCsv: 'Exportar CSV',
    trapsExportJson: 'Exportar JSON',
    trapsCompose: 'Redactar notificación',
    trapsShowInbox: 'Mostrar bandeja de traps',
    trapsShowRules: 'Mostrar reglas',
    trapsShowV3Users: 'Mostrar usuarios v3',
    trapsRefresh: 'Actualizar',
    trapsClearCapture: 'Borrar lo capturado',
    packetsToggleConsole: 'Abrir o contraer la consola',
    packetsTogglePause: 'Pausar o reanudar',
    packetsClear: 'Borrar',
    packetsExportPcapng: 'Exportar PCAPNG',
    agentsRefresh: 'Actualizar',
    agentsNewProfile: 'Perfil nuevo',
    agentsShowProfiles: 'Mostrar perfiles',
    agentsShowGroups: 'Mostrar grupos',
    agentsReconcile: 'Conciliar',
    agentsRetry: 'Reintentar',
    agentsAcknowledge: 'Confirmar lectura',
    liveMibsCreateProfile: 'Crear perfil',
    liveMibsFocusSearch: 'Ir a la búsqueda',
    liveMibsRefresh: 'Actualizar',
    liveMibsStopScan: 'Detener escaneo',
    liveMibsResumeAutoRefresh: 'Reanudar actualización automática',
    mibWorkspaceOpen: 'Abrir',
    mibWorkspaceNew: 'Nuevo',
    mibWorkspaceCloneSelected: 'Clonar selección',
    mibWorkspaceValidate: 'Validar',
    mibWorkspaceCompareActive: 'Comparar con la activa',
    mibWorkspaceActivate: 'Activar',
    mibWorkspaceExport: 'Exportar',
    mibWorkspaceUndo: 'Deshacer',
    mibWorkspaceDiscard: 'Descartar',
    mibWorkspaceReconcile: 'Conciliar',
    mibWorkspaceSearch: 'Buscar',
    mibWorkspaceRestore: 'Restaurar',
    mibWorkspaceDelete: 'Eliminar',
    settingsShowAppearance: 'Mostrar apariencia',
    settingsShowMotion: 'Mostrar movimiento',
    settingsShowLanguage: 'Mostrar idioma',
    settingsRestartLayoutDirection: 'Reiniciar para cambiar la dirección',
    settingsShowRuntime: 'Mostrar entorno de ejecución',
    settingsShowLiveMibs: 'Mostrar MIB en vivo',
    settingsShowTools: 'Mostrar herramientas',
    settingsShowUpdates: 'Mostrar actualizaciones',
    settingsShowNotifications: 'Mostrar notificaciones',
    settingsShowLayout: 'Mostrar diseño',
    settingsShowPrivacy: 'Mostrar privacidad',
    settingsShowCache: 'Mostrar caché',
    settingsShowSources: 'Mostrar fuentes',
    settingsShowTransfer: 'Mostrar transferencia',
    settingsShowActivity: 'Mostrar actividad',
    settingsShowAbout: 'Mostrar información',
    settingsRequestNotificationPermission: 'Pedir permiso de notificaciones',
    settingsSendTestNotification: 'Enviar notificación de prueba',
    settingsResetSplitLayout: 'Restablecer paneles divididos',
    settingsResetPacketDock: 'Restablecer panel de paquetes',
    settingsTogglePacketConsolePlacement: 'Cambiar posición de la consola de paquetes',
    settingsOpenPacketConsole: 'Abrir consola de paquetes',
    settingsOpenDiagnostics: 'Abrir diagnósticos',
    settingsCheckUpdate: 'Buscar actualizaciones',
    settingsSaveLiveMibs: 'Guardar ajustes de MIB en vivo',
    settingsCancelLiveMibs: 'Cancelar cambios de MIB en vivo',
    settingsRetryLiveMibs: 'Reintentar ajustes de MIB en vivo',
    settingsReconcileLiveMibs: 'Conciliar ajustes de MIB en vivo',
    settingsAcknowledgeLiveMibs: 'Confirmar aviso de MIB en vivo',
    settingsSaveUpdatePreference: 'Guardar preferencia de actualizaciones',
    settingsCancelUpdatePreference: 'Cancelar cambios de actualizaciones',
    settingsRetryUpdatePreference: 'Reintentar preferencia de actualizaciones',
    settingsReconcileUpdatePreference: 'Conciliar preferencia de actualizaciones',
    settingsAcknowledgeUpdatePreference: 'Confirmar aviso de actualizaciones',
    settingsSaveResolver: 'Guardar resolvedor',
    settingsCancelResolver: 'Cancelar cambios del resolvedor',
    settingsRetryResolver: 'Reintentar resolvedor',
    settingsReconcileResolver: 'Conciliar resolvedor',
    settingsAcknowledgeResolver: 'Confirmar aviso del resolvedor',
    settingsSavePacketRetention: 'Guardar retención de paquetes',
    settingsCancelPacketRetention: 'Cancelar cambios de retención',
    settingsRetryPacketRetention: 'Reintentar retención de paquetes',
    settingsReconcilePacketRetention: 'Conciliar retención de paquetes',
    settingsAcknowledgePacketRetention: 'Confirmar aviso de retención',
  },
  ownerName: {
    query: 'Consulta',
    browse: 'Explorar',
    tools: 'Herramientas',
    traps: 'Traps',
    packets: 'Consola de paquetes',
    agents: 'Agentes',
    liveMibs: 'MIB en vivo',
    mibWorkspace: 'Espacio de trabajo MIB',
    settings: 'Ajustes',
    action: '{{owner}}: {{name}}',
  },
};

export const shellUiPt: ShellUiMessages = {
  nav: {
    browse: 'Explorar',
    query: 'Consulta',
    traps: 'Traps',
    tools: 'Ferramentas',
    liveMibs: 'MIBs ao vivo',
    liveMibsDescription: 'Varra e edite valores ao vivo de um destino salvo.',
    agents: 'Agentes',
    agentsDescription: 'Crie, teste, edite e exclua destinos SNMP salvos.',
    settings: 'Configurações',
    settingsDescription: 'Gerencie aparência, resolvedor, captura e preferências do app.',
    mibWorkspace: 'Área de trabalho MIB',
    mibWorkspaceDescription: 'Edite, valide, compare e ative rascunhos isolados de fontes MIB.',
    more: 'Mais',
    moreSubtitle: 'Outras áreas de trabalho e preferências',
    brandKicker: 'Bancada de rede',
    regionLabel: 'Navegação e ações da bancada',
    commandPalette: 'Paleta de comandos',
    commandsShort: 'Comandos',
    shortcuts: 'Atalhos de teclado',
    shortcutsShort: 'Atalhos',
    newWindow: 'Nova janela',
    engineReady: 'Motor pronto',
  },
  app: {
    cancel: 'Cancelar',
    continue: 'Continuar',
    close: 'Fechar',
    closeNamed: 'Fechar {{name}}',
    noOptions: 'Não há opções para escolher.',
    clearSearch: 'Limpar pesquisa',
    showMore: 'Mostrar mais',
    openFileReviewFailed:
      'Não foi possível revisar o arquivo aberto pelo sistema operacional: {{reason}}',
    walkFailed: 'a varredura falhou',
    openPalette: 'Abrir a paleta de comandos',
    openPaletteHint: 'Pesquise comandos e objetos MIB carregados',
    themesInstalled_one: '{{count}} tema de cores instalado',
    themesInstalled_other: '{{count}} temas de cores instalados',
    themeApplied: '{{name}} instalado e aplicado.',
    themesInstalled_zero: '{{count}} temas de cores instalados',
    themesInstalled_two: '{{count}} temas de cores instalados',
    themesInstalled_few: '{{count}} temas de cores instalados',
    themesInstalled_many: '{{count}} temas de cores instalados',
  },
  consent: {
    title: 'Consulta externa de MIB',
    subtitle: 'Revise as definições ausentes e os hosts externos antes de continuar.',
    heading: 'Pesquisar nas fontes externas configuradas?',
    body: 'A análise local encontrou definições ausentes. O MIB Beacon pode contatar os hosts habilitados abaixo. Os módulos válidos são armazenados em cache no host do motor (o servidor LAN ao usar o app web). Essas fontes estão configuradas para consulta; isso não significa que sejam confiáveis ou endossadas.',
    hosts: 'Hosts: {{hosts}}',
    askAgainLabel: 'Perguntar novamente antes da consulta externa de MIB',
    askAgain: 'Perguntar novamente da próxima vez',
    remembered: 'O acesso externo será lembrado até ser revogado nas Configurações.',
  },
  shortcuts: {
    overlay: 'Abrir esta lista de atalhos',
    palette: 'Abrir a paleta de comandos (desktop e navegadores compatíveis)',
    paletteLan: 'Abrir a paleta de comandos na Web LAN',
    focusSearch: 'Focar a busca de MIB',
    get: 'Get',
    getNext: 'Get Next',
    getBulk: 'Get Bulk',
    walk: 'Walk',
    stageSet: 'Preparar Set',
    stop: 'Parar a operação ativa',
    repeat: 'Repetir a operação de consulta selecionada fora de campos de texto',
    resize: 'Redimensionar o divisor de painéis em foco',
  },
  capability: {
    trapReceive: 'Recepção de traps',
    notify: 'Notificações',
    sound: 'Reprodução de som',
    backgroundRuntime: 'Execução em segundo plano',
    commandDirect: 'Comandos diretos',
    commandShell: 'Ações de shell',
    smtp: 'Envio SMTP',
    trapForward: 'Encaminhamento de traps',
    resolverSsh: 'Fontes SSH do resolvedor',
    resolverWebDav: 'Fontes WebDAV do resolvedor',
    localFileWorkspace: 'Área de trabalho MIB local',
    applianceApi: 'API do appliance',
    diagnosticsExport: 'Exportação de diagnósticos',
    availableTitle: '{{name}}: disponível',
    availableBody: '{{name}} está disponível neste host.',
    configurationTitle: '{{name}}: requer configuração',
    unavailableTitle: '{{name}}: indisponível',
  },
  capabilityReason: {
    waitingRegistry: 'Aguardando o registro de recursos do appliance.',
    noSound: 'A reprodução de som não está disponível neste host.',
    mobileBackground: 'O monitoramento em segundo plano ainda não foi implementado no celular.',
    mobileBackgroundAlternative:
      'Mantenha o app em primeiro plano ou monitore a partir de um servidor MIB Beacon.',
    noBackgroundAfterClose: 'Este app ainda não consegue monitorar depois que a janela é fechada.',
    keepOpenAlternative: 'Mantenha o app aberto ou monitore a partir de um servidor MIB Beacon.',
    mobileCommands: 'Comandos diretos do sistema não estão disponíveis no celular.',
    noCommandRunner: 'Este host não tem executor de comandos.',
    commandsDisabled: 'As ações de comando ficam desativadas até serem ativadas explicitamente.',
    shellNeedsAppliance: 'Scripts de shell exigem um runtime de appliance.',
    shellDisabled: 'As ações de shell ficam desativadas até serem ativadas explicitamente.',
    noEmail: 'Este host não consegue enviar e-mail.',
    noSsh: 'Este host não tem cliente SSH.',
    mobileWebDav: 'As fontes WebDAV do resolvedor não estão disponíveis no celular.',
    applianceNoWorkspace:
      'Os runtimes de appliance não expõem uma área de trabalho de arquivos local.',
    apiNeedsAppliance: 'A API do appliance só está disponível em um runtime de appliance.',
    noDiagnostics: 'Os diagnósticos não estão disponíveis.',
  },
  command: {
    focusBrowseSearch: 'Focar a busca de Explorar',
    importMib: 'Importar MIB',
    colorTheme: 'Preferências: Tema de cores',
    browseColorThemes: 'Preferências: Explorar mais temas de cores',
    importColorTheme: 'Preferências: Importar tema de cores',
    createAgentProfile: 'Criar perfil de agente',
    showShortcuts: 'Mostrar atalhos de teclado',
    newWindow: 'Nova janela',
    openTrapReceiver: 'Abrir o receptor de traps',
    prepareTrap: 'Preparar uma notificação trap',
    automationHistory: 'Abrir o histórico de automação',
    pauseQueue: 'Pausar a fila de automação',
    resumeQueue: 'Retomar a fila de automação',
    newRule: 'Criar regra de traps',
    editRule: 'Editar regra de traps',
    newWatch: 'Criar monitoramento',
    editWatch: 'Editar monitoramento',
    testProfile: 'Testar perfil de automação',
    retryRun: 'Repetir execução de automação',
    cancelRun: 'Cancelar execução de automação na fila',
    browseSource: 'Explorar fonte do resolvedor',
    testSource: 'Testar fonte do resolvedor',
    refreshListing: 'Atualizar a listagem da fonte',
    copyPath: 'Copiar o caminho selecionado do resolvedor',
    importSelectedMib: 'Importar a MIB remota selecionada',
    checkSourceHealth: 'Verificar a integridade da fonte selecionada',
    checkAllSourceHealth: 'Verificar a integridade de todas as fontes',
    cancelSourceHealth: 'Cancelar as verificações de integridade',
    openHealthHistory: 'Abrir o histórico de integridade do resolvedor',
    toggleHealthSchedule: 'Ativar ou desativar a verificação agendada',
    goTo: 'Ir para {{name}}',
  },
  commandKeywords: {
    navigate: 'navegar,aba,tela',
    focusBrowseSearch: 'mib,oid,buscar,catálogo',
    importMib: 'arquivo,carregar,catálogo',
    colorTheme: 'aparência,cor,tema,claro,escuro',
    browseColorThemes: 'aparência,cor,tema,open vsx,instalar,baixar',
    importColorTheme: 'aparência,cor,tema,json,jsonc,vsix,arquivo',
    createAgentProfile: 'agente,destino,snmp,perfil,mibs ao vivo',
    showShortcuts: 'teclas,ajuda',
    newWindow: 'desktop,abrir',
    openTrapReceiver: 'trap,receber,escutar',
    prepareTrap: 'trap,enviar,notificação',
    automation: 'automação',
    resolver: 'resolvedor,fonte',
    openNavigate: 'abrir,navegar',
  },
  unavailableReason: {
    browseSource:
      'Para explorar é preciso uma fonte selecionada no navegador de fontes; a paleta não tem nenhum navegador registrado.',
    testSource:
      'Para testar é preciso selecionar uma fonte e um módulo nas Configurações; a paleta não recebe essa seleção.',
    refreshListing:
      'Para atualizar é preciso uma sessão ativa do navegador; a paleta não tem nenhum navegador registrado.',
    copyPath:
      'Para copiar é preciso um arquivo remoto selecionado; o navegador não compartilha a seleção com a paleta.',
    importSelectedMib:
      'Para importar é preciso uma MIB remota selecionada; o navegador não compartilha a seleção com a paleta.',
    checkSourceHealth:
      'A verificação exige uma fonte selecionada no painel de integridade; a paleta não tem nenhuma.',
    checkAllSourceHealth:
      'As ações de integridade não estão registradas na paleta; execute a verificação das fontes ativas nas configurações de prioridade de fontes.',
    cancelSourceHealth:
      'Para cancelar é preciso uma verificação ativa do painel de integridade; a paleta não recebe nenhuma.',
    openHealthHistory:
      'O histórico exige uma fonte selecionada no painel de integridade; a paleta não tem nenhuma.',
    toggleHealthSchedule:
      'Alterar o agendamento exige o estado atual e o consentimento do resolvedor; a paleta não tem nenhum controlador registrado.',
  },
  group: {
    Navigation: 'Navegação',
    Application: 'Aplicativo',
    Preferences: 'Preferências',
    Agents: 'Agentes',
    Traps: 'Traps',
    Automation: 'Automação',
    PacketConsole: 'Console de pacotes',
    Query: 'Consulta',
    Browse: 'Explorar',
    Tools: 'Ferramentas',
    Settings: 'Configurações',
    LiveMibs: 'MIBs ao vivo',
    MibWorkspace: 'Área de trabalho MIB',
    Recents: 'Recentes',
    Objects: 'Objetos',
    Commands: 'Comandos',
    Actions: 'Ações',
    LightThemes: 'Temas claros',
    DarkThemes: 'Temas escuros',
    HighContrastThemes: 'Temas de alto contraste',
    Server: 'Servidor',
  },
  palette: {
    emptyOidPrompt: 'Digite um nome de objeto ou OID numérico depois de @.',
    emptyOid: 'Nenhum objeto MIB carregado corresponde a esta busca.',
    emptyCommands: 'Nenhum comando corresponde a esta busca.',
    close: 'Fechar a paleta de comandos',
    title: 'Paleta de comandos',
    inputLabel: 'Entrada da paleta de comandos',
    placeholder: 'Digite um comando ou @ para buscar OIDs…',
    clearRecentsLabel: 'Limpar os recentes da paleta',
    clearRecents: 'Limpar recentes',
    footerKeys: '↑↓ Navegar · Enter Selecionar · Esc Fechar',
    openOid: 'Abrir {{name}} em {{oid}}',
  },
  theme: {
    enableCatalog: 'Ativar o catálogo de temas do Open VSX',
    selectPlaceholder: 'Selecione um tema de cores (setas para cima/baixo para visualizar)',
    searchPlaceholder: 'Buscar temas de cores licenciados no Open VSX',
    catalogDisabled: 'O catálogo do Open VSX está desativado',
    title: 'Tema de cores',
    closePicker: 'Fechar o seletor de temas',
    back: 'Voltar',
    downloads_one: '{{count}} download',
    downloads_other: '{{count}} downloads',
    scheme_light: 'claro',
    scheme_dark: 'escuro',
    highContrast: 'alto contraste',
    enableHint: 'Necessário antes de o MIB Beacon contatar o registro hospedado pela Eclipse.',
    browseHint: 'Busque e visualize temas licenciados do Open VSX.',
    previewHint: 'Passe o cursor ou foque para visualizar. Pressione para aplicar.',
    verified: 'VERIFICADO',
    typeTwo: 'Digite pelo menos dois caracteres para buscar temas.',
    noMatches: 'Nenhum tema de cores licenciado corresponde.',
    footerKeys: '↑↓ Visualizar · Enter Aplicar · Esc Voltar',
    footerPointer: 'Passar o cursor visualiza · Um toque visualiza · Outro toque aplica',
    downloads_zero: '{{count}} downloads',
    downloads_two: '{{count}} downloads',
    downloads_few: '{{count}} downloads',
    downloads_many: '{{count}} downloads',
  },
  packet: {
    activity: 'Atividade de pacotes: transmissão {{tx}}, recepção {{rx}}, erros {{errors}}',
    active: 'ativa',
    idle: 'inativa',
    noExporter: 'Este host não oferece um exportador de capturas de pacotes.',
    exported: '{{name}} exportado',
    collapse: 'Recolher o console de pacotes',
    open: 'Abrir o console de pacotes',
    resumeFeed: 'Retomar o fluxo de pacotes',
    pauseFeed: 'Pausar o fluxo de pacotes',
    clearHistory: 'Limpar o histórico de pacotes',
    alreadyEmpty: 'O histórico de pacotes já está vazio.',
    clearTitle: 'Limpar o histórico de pacotes?',
    clearDescription: 'Os registros de pacotes capturados serão removidos do motor atual.',
    exportCapture: 'Exportar a captura de pacotes como PCAPNG',
    exportRunning: 'Já há uma exportação de pacotes em andamento.',
    captureFirst: 'Capture pelo menos um pacote antes de exportar.',
    tab: 'PACOTES',
    inspector: 'INSPETOR DE CARGA UDP · AO VIVO',
    resume: 'Retomar',
    pause: 'Pausar',
    clear: 'Limpar',
    exporting: 'Exportando…',
    any: 'TODOS',
    ok: 'OK',
    errors: 'ERR',
    all: 'TODOS',
    paused: 'FLUXO PAUSADO',
    waiting: 'Aguardando datagramas SNMP…',
    bytes: '{{count}} BYTES',
    select: 'Selecione um pacote para inspecionar seu conteúdo exato.',
    footer:
      'O SNMP bruto pode expor comunidades ou valores sem criptografia. Histórico: {{mode}} · limite de {{size}} MiB.',
    persistence_active: 'ativo',
    persistence_disabled: 'desativado',
    persistence_degraded: 'degradado',
    persistence_loading: 'carregando',
    status_valid: 'VÁLIDO',
    status_invalid: 'INVÁLIDO',
    status_pending: 'PENDENTE',
    unknownHost: 'desconhecido',
  },
  actions: {
    unresolved: 'Não foi possível resolver o OID ou símbolo "{{value}}"',
    enterAgentHost: 'Informe primeiro o host do agente.',
    setSent_one: 'Requisição Set enviada ({{count}} varbind)',
    setSent_other: 'Requisição Set enviada ({{count}} varbinds)',
    notTable: '{{name}} não é uma tabela nem uma entrada',
    noColumns: '{{name}} não expõe colunas de tabela',
    noIndex: 'Não foi possível resolver o índice de tabela {{name}}',
    commandLostOwnership: 'O comando de agente perdeu a posse do motor',
    testLostOwnership: 'O teste do agente perdeu a posse do motor',
    trapMutationLostOwnership: 'A alteração do registro de traps perdeu a posse do motor',
    enterDestination: 'Informe primeiro o host de destino.',
    informSent: 'Inform enviado',
    trapSent: 'Trap enviado',
    resolverStatusUnavailable: 'O status da operação do resolvedor não está disponível: {{id}}',
    sourceUpdated: 'Fonte atualizada',
    sourceAdded: 'Fonte adicionada',
    testSuperseded: 'Substituído por um teste de fonte mais recente.',
    objectGone: 'O objeto MIB não está mais disponível: {{oid}}',
    needsScalarOrColumn: 'Get e Set exigem um objeto escalar ou coluna.',
    notReadable: 'Este objeto não pode ser lido diretamente.',
    notWritable: 'Este objeto não pode ser gravado.',
    needsInstance: 'Informe o sufixo de instância da linha antes de executar a operação.',
    walkRunning: 'Pare a varredura em andamento antes de iniciar outra operação.',
    operationUnavailable: 'Esta operação não está disponível.',
    adHoc: 'Ad hoc',
    group: 'Grupo',
    agent: 'Agente',
    setSent_zero: 'Requisição Set enviada ({{count}} varbinds)',
    setSent_two: 'Requisição Set enviada ({{count}} varbinds)',
    setSent_few: 'Requisição Set enviada ({{count}} varbinds)',
    setSent_many: 'Requisição Set enviada ({{count}} varbinds)',
  },
  import: {
    done_one: '{{count}} módulo importado',
    done_other: '{{count}} módulos importados',
    partial_one: '{{count}} módulo importado · {{failed}} com falha',
    partial_other: '{{count}} módulos importados · {{failed}} com falha',
    incomplete: 'Importação incompleta: faltam dependências, o catálogo não foi alterado',
    expired: 'A importação expirou antes de ser concluída',
    failed: 'A importação falhou',
    done_zero: '{{count}} módulos importados',
    done_two: '{{count}} módulos importados',
    done_few: '{{count}} módulos importados',
    done_many: '{{count}} módulos importados',
    partial_zero: '{{count}} módulos importados · {{failed}} com falha',
    partial_two: '{{count}} módulos importados · {{failed}} com falha',
    partial_few: '{{count}} módulos importados · {{failed}} com falha',
    partial_many: '{{count}} módulos importados · {{failed}} com falha',
  },
  cacheAction: {
    label: 'Limpar o cache de dependências',
    title: 'Limpar o cache de dependências?',
    description: 'Os arquivos MIB de dependências em cache serão removidos do host do motor.',
    loading: 'As estatísticas do cache ainda estão carregando.',
    running: 'Já há uma limpeza de cache em andamento.',
    uncertain: 'Reconcilie a limpeza de cache incerta antes de tentar novamente.',
    empty: 'O cache de dependências já está vazio.',
  },
  importPanel: {
    parser: 'analisador: {{stage}}',
    stage: {
      queued: 'na fila',
      parsing: 'analisando',
      applying: 'aplicando',
      completed: 'concluída',
      cancelled: 'cancelada',
      failed: 'com falha',
    },
    state: {
      started: 'iniciada',
      resolving_cache: 'consultando o cache',
      awaiting_consent: 'aguardando consentimento',
      resolving: 'resolvendo',
      done: 'concluída',
      partial: 'parcial',
      incomplete: 'incompleta',
      error: 'com erro',
      cancelled: 'cancelada',
      expired: 'expirada',
    },
    startingResolver: 'iniciando o resolvedor',
    finished: 'concluído',
    review: 'Revisão do analisador',
    reviewHint:
      'O catálogo confirmado continua visível; o motor aplica a revisão de forma atômica.',
    resolved: 'Resolvidos: {{modules}}',
    loaded: 'Carregados: {{modules}}',
    cancelParser: 'Cancelar a análise',
    cancelResolution: 'Cancelar a resolução',
    cancelledByUser: 'Análise cancelada pelo usuário',
  },
  misc: {
    unload: 'Descarregar',
    resizeConsole: 'Redimensionar o console de operações MIB',
    browseVendor: 'Explorar MIBs de {{vendor}}?',
    downloadImport: 'Baixar e importar',
    loadCached: 'Carregar do cache',
    unavailableOffline: 'Indisponível offline',
    browseThemes: '+ Explorar mais temas de cores...',
    actionsSection: 'Ações',
    tableIndexRequired: 'Todos os valores do índice da tabela são obrigatórios',
    tableIndexIpv4: '{{name}} deve ser um endereço IPv4',
    tableIndexInteger: '{{name}} deve ser um número inteiro',
    retentionRange: 'Informe um número inteiro de 0 a 256 MiB.',
    wholeNumber: '{{name}} deve ser um número inteiro.',
    unsafeNumber: '{{name}} está fora do intervalo numérico seguro.',
    browserNotifications: 'notificações do navegador',
    watchThreshold: 'Limite do monitoramento: {{name}}',
    vsxRateLimit: 'Limite de requisições do Open VSX atingido. Tente mais tarde.',
    vsxRequestFailed: 'A requisição ao Open VSX falhou ({{status}}).',
    vsxTwoChars: 'Digite pelo menos dois caracteres para buscar temas.',
    vsxInvalidSearch: 'O Open VSX retornou uma resposta de busca inválida.',
    vsxUntrustedUrl: 'URL de download do Open VSX não confiável recusada.',
    vsxDownloadFailed: 'O download do Open VSX falhou ({{status}}).',
    vsxUntrustedRedirect: 'Download do Open VSX redirecionado para um host não confiável recusado.',
    vsxTooLarge: 'O tema do Open VSX excede o limite de segurança de download.',
    vsxLengthRequired:
      'O download do Open VSX exige Content-Length quando o streaming não está disponível.',
  },
  actionName: {
    queryExportCsv: 'Exportar CSV',
    queryExportJson: 'Exportar JSON',
    queryCopyRow: 'Copiar linha',
    queryGetRow: 'Get da linha',
    querySetRow: 'Set da linha',
    queryInspectRow: 'Inspecionar linha',
    queryGraphRow: 'Criar gráfico da linha',
    queryEditTarget: 'Editar destino',
    queryToggleSavedWork: 'Mostrar ou ocultar trabalho salvo',
    browseClearModuleFocus: 'Remover o filtro de módulo',
    browseRefresh: 'Atualizar',
    browseOpenSelectedLive: 'Abrir a seleção ao vivo',
    browseShowConsole: 'Mostrar console',
    browseHideConsole: 'Ocultar console',
    toolsShowGraphs: 'Mostrar gráficos',
    toolsShowWatches: 'Mostrar monitoramentos',
    toolsShowDiscovery: 'Mostrar descoberta',
    toolsShowCompare: 'Mostrar comparação',
    toolsShowPorts: 'Mostrar portas',
    toolsShowSwitchMap: 'Mostrar mapa do switch',
    toolsShowCisco: 'Mostrar Cisco',
    toolsShowReachability: 'Mostrar alcançabilidade',
    toolsShowExports: 'Mostrar exportações',
    toolsStartPattern: 'Iniciar padrão',
    toolsStopPattern: 'Parar padrão',
    toolsSampleNow: 'Coletar amostra agora',
    toolsAddSeries: 'Adicionar série',
    toolsTogglePause: 'Pausar ou retomar',
    toolsExportChartPng: 'Exportar gráfico como PNG',
    toolsExportSeriesCsv: 'Exportar séries como CSV',
    toolsCycleRange: 'Alternar o intervalo de tempo',
    toolsSaveChart: 'Salvar gráfico',
    toolsSaveChartAs: 'Salvar gráfico como',
    toolsDeleteChart: 'Excluir gráfico',
    toolsStartDiscovery: 'Iniciar descoberta',
    toolsEditSetup: 'Editar a configuração da ferramenta',
    toolsStartCompare: 'Iniciar comparação',
    toolsStartPorts: 'Iniciar portas',
    toolsStartSwitchMap: 'Iniciar mapa do switch',
    toolsSaveSwitchMap: 'Salvar mapa do switch',
    toolsCompareSwitchMap: 'Comparar mapa do switch',
    toolsExportSwitchMap: 'Exportar mapa do switch',
    toolsFocusSwitchMapFilter: 'Focar o filtro do mapa do switch',
    toolsStartReachability: 'Iniciar teste de alcançabilidade',
    toolsCancelDiscovery: 'Cancelar descoberta',
    toolsCancelCompare: 'Cancelar comparação',
    toolsCancelPorts: 'Cancelar portas',
    toolsCancelSwitchMap: 'Cancelar mapa do switch',
    toolsProbeCiscoSnapshot: 'Sondar captura Cisco',
    toolsStartCiscoSnapshot: 'Iniciar captura Cisco',
    toolsCompareCiscoSnapshot: 'Comparar captura Cisco',
    toolsExportCiscoSnapshot: 'Exportar captura Cisco',
    toolsFocusCiscoSnapshotFilter: 'Focar o filtro da captura Cisco',
    toolsCancelCiscoSnapshot: 'Cancelar captura Cisco',
    toolsCancelReachability: 'Cancelar teste de alcançabilidade',
    trapsToggleReceiver: 'Iniciar ou parar o receptor',
    trapsApplyFilter: 'Aplicar filtro',
    trapsResetFilter: 'Redefinir filtro',
    trapsExportCsv: 'Exportar CSV',
    trapsExportJson: 'Exportar JSON',
    trapsCompose: 'Compor notificação',
    trapsShowInbox: 'Mostrar caixa de traps',
    trapsShowRules: 'Mostrar regras',
    trapsShowV3Users: 'Mostrar usuários v3',
    trapsRefresh: 'Atualizar',
    trapsClearCapture: 'Limpar a captura',
    packetsToggleConsole: 'Abrir ou recolher o console',
    packetsTogglePause: 'Pausar ou retomar',
    packetsClear: 'Limpar',
    packetsExportPcapng: 'Exportar PCAPNG',
    agentsRefresh: 'Atualizar',
    agentsNewProfile: 'Novo perfil',
    agentsShowProfiles: 'Mostrar perfis',
    agentsShowGroups: 'Mostrar grupos',
    agentsReconcile: 'Reconciliar',
    agentsRetry: 'Tentar novamente',
    agentsAcknowledge: 'Reconhecer',
    liveMibsCreateProfile: 'Criar perfil',
    liveMibsFocusSearch: 'Focar a busca',
    liveMibsRefresh: 'Atualizar',
    liveMibsStopScan: 'Parar varredura',
    liveMibsResumeAutoRefresh: 'Retomar atualização automática',
    mibWorkspaceOpen: 'Abrir',
    mibWorkspaceNew: 'Novo',
    mibWorkspaceCloneSelected: 'Clonar seleção',
    mibWorkspaceValidate: 'Validar',
    mibWorkspaceCompareActive: 'Comparar com a ativa',
    mibWorkspaceActivate: 'Ativar',
    mibWorkspaceExport: 'Exportar',
    mibWorkspaceUndo: 'Desfazer',
    mibWorkspaceDiscard: 'Descartar',
    mibWorkspaceReconcile: 'Reconciliar',
    mibWorkspaceSearch: 'Pesquisar',
    mibWorkspaceRestore: 'Restaurar',
    mibWorkspaceDelete: 'Excluir',
    settingsShowAppearance: 'Mostrar aparência',
    settingsShowMotion: 'Mostrar movimento',
    settingsShowLanguage: 'Mostrar idioma',
    settingsRestartLayoutDirection: 'Reiniciar para mudar a direção',
    settingsShowRuntime: 'Mostrar ambiente de execução',
    settingsShowLiveMibs: 'Mostrar MIBs ao vivo',
    settingsShowTools: 'Mostrar ferramentas',
    settingsShowUpdates: 'Mostrar atualizações',
    settingsShowNotifications: 'Mostrar notificações',
    settingsShowLayout: 'Mostrar layout',
    settingsShowPrivacy: 'Mostrar privacidade',
    settingsShowCache: 'Mostrar cache',
    settingsShowSources: 'Mostrar fontes',
    settingsShowTransfer: 'Mostrar transferência',
    settingsShowActivity: 'Mostrar atividade',
    settingsShowAbout: 'Mostrar sobre',
    settingsRequestNotificationPermission: 'Pedir permissão de notificações',
    settingsSendTestNotification: 'Enviar notificação de teste',
    settingsResetSplitLayout: 'Redefinir painéis divididos',
    settingsResetPacketDock: 'Redefinir painel de pacotes',
    settingsTogglePacketConsolePlacement: 'Alterar posição do console de pacotes',
    settingsOpenPacketConsole: 'Abrir console de pacotes',
    settingsOpenDiagnostics: 'Abrir diagnósticos',
    settingsCheckUpdate: 'Verificar atualizações',
    settingsSaveLiveMibs: 'Salvar ajustes de MIBs ao vivo',
    settingsCancelLiveMibs: 'Cancelar alterações de MIBs ao vivo',
    settingsRetryLiveMibs: 'Tentar novamente os ajustes de MIBs ao vivo',
    settingsReconcileLiveMibs: 'Reconciliar ajustes de MIBs ao vivo',
    settingsAcknowledgeLiveMibs: 'Reconhecer aviso de MIBs ao vivo',
    settingsSaveUpdatePreference: 'Salvar preferência de atualizações',
    settingsCancelUpdatePreference: 'Cancelar alterações de atualizações',
    settingsRetryUpdatePreference: 'Tentar novamente a preferência de atualizações',
    settingsReconcileUpdatePreference: 'Reconciliar preferência de atualizações',
    settingsAcknowledgeUpdatePreference: 'Reconhecer aviso de atualizações',
    settingsSaveResolver: 'Salvar resolvedor',
    settingsCancelResolver: 'Cancelar alterações do resolvedor',
    settingsRetryResolver: 'Tentar novamente o resolvedor',
    settingsReconcileResolver: 'Reconciliar resolvedor',
    settingsAcknowledgeResolver: 'Reconhecer aviso do resolvedor',
    settingsSavePacketRetention: 'Salvar retenção de pacotes',
    settingsCancelPacketRetention: 'Cancelar alterações de retenção',
    settingsRetryPacketRetention: 'Tentar novamente a retenção de pacotes',
    settingsReconcilePacketRetention: 'Reconciliar retenção de pacotes',
    settingsAcknowledgePacketRetention: 'Reconhecer aviso de retenção',
  },
  ownerName: {
    query: 'Consulta',
    browse: 'Explorar',
    tools: 'Ferramentas',
    traps: 'Traps',
    packets: 'Console de pacotes',
    agents: 'Agentes',
    liveMibs: 'MIBs ao vivo',
    mibWorkspace: 'Área de trabalho MIB',
    settings: 'Configurações',
    action: '{{owner}}: {{name}}',
  },
};

export const shellUiFr: ShellUiMessages = {
  nav: {
    browse: 'Parcourir',
    query: 'Requête',
    traps: 'Traps',
    tools: 'Outils',
    liveMibs: 'MIB en direct',
    liveMibsDescription: 'Analysez et modifiez les valeurs en direct d’une cible enregistrée.',
    agents: 'Agents',
    agentsDescription: 'Créez, testez, modifiez et supprimez des cibles SNMP enregistrées.',
    settings: 'Paramètres',
    settingsDescription:
      'Gérez l’apparence, le résolveur, la capture et les préférences de l’application.',
    mibWorkspace: 'Espace de travail MIB',
    mibWorkspaceDescription:
      'Modifiez, validez, comparez et activez des brouillons isolés de sources MIB.',
    more: 'Plus',
    moreSubtitle: 'Autres espaces de travail et préférences',
    brandKicker: 'Atelier réseau',
    regionLabel: 'Navigation et actions de l’atelier',
    commandPalette: 'Palette de commandes',
    commandsShort: 'Commandes',
    shortcuts: 'Raccourcis clavier',
    shortcutsShort: 'Raccourcis',
    newWindow: 'Nouvelle fenêtre',
    engineReady: 'Moteur prêt',
  },
  app: {
    cancel: 'Annuler',
    continue: 'Continuer',
    close: 'Fermer',
    closeNamed: 'Fermer {{name}}',
    noOptions: 'Aucune option disponible.',
    clearSearch: 'Effacer la recherche',
    showMore: 'Afficher plus',
    openFileReviewFailed:
      'Impossible d’examiner le fichier ouvert par le système d’exploitation : {{reason}}',
    walkFailed: 'le parcours a échoué',
    openPalette: 'Ouvrir la palette de commandes',
    openPaletteHint: 'Rechercher des commandes et des objets MIB chargés',
    themesInstalled_one: '{{count}} thème de couleurs installé',
    themesInstalled_other: '{{count}} thèmes de couleurs installés',
    themeApplied: '{{name}} installé et appliqué.',
    themesInstalled_zero: '{{count}} thèmes de couleurs installés',
    themesInstalled_two: '{{count}} thèmes de couleurs installés',
    themesInstalled_few: '{{count}} thèmes de couleurs installés',
    themesInstalled_many: '{{count}} thèmes de couleurs installés',
  },
  consent: {
    title: 'Recherche externe de MIB',
    subtitle: 'Vérifiez les définitions manquantes et les hôtes externes avant de continuer.',
    heading: 'Rechercher dans les sources externes configurées ?',
    body: 'L’analyse locale a trouvé des définitions manquantes. MIB Beacon peut contacter les hôtes activés ci-dessous. Les modules valides sont mis en cache sur l’hôte du moteur (le serveur LAN avec l’application web). Ces sources sont configurées pour la recherche ; elles ne sont pas pour autant fiables ni approuvées.',
    hosts: 'Hôtes : {{hosts}}',
    askAgainLabel: 'Me redemander avant toute recherche externe de MIB',
    askAgain: 'Me redemander la prochaine fois',
    remembered: 'L’accès externe sera mémorisé jusqu’à sa révocation dans les Paramètres.',
  },
  shortcuts: {
    overlay: 'Ouvrir cette liste de raccourcis',
    palette: 'Ouvrir la palette de commandes (bureau et navigateurs compatibles)',
    paletteLan: 'Ouvrir la palette de commandes en Web LAN',
    focusSearch: 'Aller à la recherche de MIB',
    get: 'Get',
    getNext: 'Get Next',
    getBulk: 'Get Bulk',
    walk: 'Walk',
    stageSet: 'Préparer Set',
    stop: 'Arrêter l’opération en cours',
    repeat: 'Répéter l’opération de requête sélectionnée hors des champs de texte',
    resize: 'Redimensionner le séparateur de panneaux sélectionné',
  },
  capability: {
    trapReceive: 'Réception de traps',
    notify: 'Notifications',
    sound: 'Lecture audio',
    backgroundRuntime: 'Exécution en arrière-plan',
    commandDirect: 'Commandes directes',
    commandShell: 'Actions shell',
    smtp: 'Envoi SMTP',
    trapForward: 'Transfert de traps',
    resolverSsh: 'Sources SSH du résolveur',
    resolverWebDav: 'Sources WebDAV du résolveur',
    localFileWorkspace: 'Espace de travail MIB local',
    applianceApi: 'API de l’appliance',
    diagnosticsExport: 'Export des diagnostics',
    availableTitle: '{{name}} : disponible',
    availableBody: '{{name}} est disponible sur cet hôte.',
    configurationTitle: '{{name}} : configuration requise',
    unavailableTitle: '{{name}} : indisponible',
  },
  capabilityReason: {
    waitingRegistry: 'En attente du registre des capacités de l’appliance.',
    noSound: 'La lecture audio n’est pas disponible sur cet hôte.',
    mobileBackground: 'La surveillance en arrière-plan n’est pas encore disponible sur mobile.',
    mobileBackgroundAlternative:
      'Gardez l’application au premier plan ou surveillez depuis un serveur MIB Beacon.',
    noBackgroundAfterClose:
      'Cette application ne peut pas encore surveiller après la fermeture de sa fenêtre.',
    keepOpenAlternative: 'Gardez l’application ouverte ou surveillez depuis un serveur MIB Beacon.',
    mobileCommands: 'Les commandes système directes ne sont pas disponibles sur mobile.',
    noCommandRunner: 'Cet hôte n’a pas d’exécuteur de commandes.',
    commandsDisabled:
      'Les actions de commande sont désactivées tant qu’elles ne sont pas activées explicitement.',
    shellNeedsAppliance: 'Les scripts shell nécessitent un environnement appliance.',
    shellDisabled:
      'Les actions shell sont désactivées tant qu’elles ne sont pas activées explicitement.',
    noEmail: 'Cet hôte ne peut pas envoyer d’e-mails.',
    noSsh: 'Cet hôte n’a pas de client SSH.',
    mobileWebDav: 'Les sources WebDAV du résolveur ne sont pas disponibles sur mobile.',
    applianceNoWorkspace: 'Les environnements appliance n’exposent pas d’espace de fichiers local.',
    apiNeedsAppliance: 'L’API de l’appliance n’est disponible que sur un environnement appliance.',
    noDiagnostics: 'Les diagnostics ne sont pas disponibles.',
  },
  command: {
    focusBrowseSearch: 'Aller à la recherche de Parcourir',
    importMib: 'Importer une MIB',
    colorTheme: 'Préférences : thème de couleurs',
    browseColorThemes: 'Préférences : parcourir d’autres thèmes de couleurs',
    importColorTheme: 'Préférences : importer un thème de couleurs',
    createAgentProfile: 'Créer un profil d’agent',
    showShortcuts: 'Afficher les raccourcis clavier',
    newWindow: 'Nouvelle fenêtre',
    openTrapReceiver: 'Ouvrir le récepteur de traps',
    prepareTrap: 'Préparer une notification trap',
    automationHistory: 'Ouvrir l’historique d’automatisation',
    pauseQueue: 'Mettre en pause la file d’automatisation',
    resumeQueue: 'Reprendre la file d’automatisation',
    newRule: 'Créer une règle de traps',
    editRule: 'Modifier une règle de traps',
    newWatch: 'Créer une surveillance',
    editWatch: 'Modifier une surveillance',
    testProfile: 'Tester un profil d’automatisation',
    retryRun: 'Relancer une exécution d’automatisation',
    cancelRun: 'Annuler une exécution d’automatisation en attente',
    browseSource: 'Parcourir une source du résolveur',
    testSource: 'Tester une source du résolveur',
    refreshListing: 'Actualiser la liste de la source',
    copyPath: 'Copier le chemin sélectionné du résolveur',
    importSelectedMib: 'Importer la MIB distante sélectionnée',
    checkSourceHealth: 'Vérifier l’état de la source sélectionnée',
    checkAllSourceHealth: 'Vérifier l’état de toutes les sources',
    cancelSourceHealth: 'Annuler les vérifications d’état',
    openHealthHistory: 'Ouvrir l’historique d’état du résolveur',
    toggleHealthSchedule: 'Activer ou désactiver la vérification planifiée',
    goTo: 'Aller à {{name}}',
  },
  commandKeywords: {
    navigate: 'naviguer,onglet,écran',
    focusBrowseSearch: 'mib,oid,rechercher,catalogue',
    importMib: 'fichier,charger,catalogue',
    colorTheme: 'apparence,couleur,thème,clair,sombre',
    browseColorThemes: 'apparence,couleur,thème,open vsx,installer,télécharger',
    importColorTheme: 'apparence,couleur,thème,json,jsonc,vsix,fichier',
    createAgentProfile: 'agent,cible,snmp,profil,mib en direct',
    showShortcuts: 'touches,aide',
    newWindow: 'bureau,ouvrir',
    openTrapReceiver: 'trap,recevoir,écouter',
    prepareTrap: 'trap,envoyer,notification',
    automation: 'automatisation',
    resolver: 'résolveur,source',
    openNavigate: 'ouvrir,naviguer',
  },
  unavailableReason: {
    browseSource:
      'Parcourir nécessite une source sélectionnée dans l’explorateur de sources ; aucun explorateur n’est enregistré auprès de la palette.',
    testSource:
      'Le test nécessite une source et un module sélectionnés dans les Paramètres ; aucune de ces sélections n’est transmise à la palette.',
    refreshListing:
      'L’actualisation nécessite une session d’exploration active ; aucun explorateur n’est enregistré auprès de la palette.',
    copyPath:
      'La copie nécessite un fichier distant sélectionné ; l’explorateur ne transmet pas la sélection à la palette.',
    importSelectedMib:
      'L’import nécessite une MIB distante sélectionnée ; l’explorateur ne transmet pas la sélection à la palette.',
    checkSourceHealth:
      'La vérification nécessite une source sélectionnée dans le tableau d’état ; aucune n’est sélectionnée dans la palette.',
    checkAllSourceHealth:
      'Les actions d’état ne sont pas enregistrées dans la palette ; lancez la vérification des sources activées depuis les paramètres de priorité des sources.',
    cancelSourceHealth:
      'L’annulation nécessite une vérification en cours appartenant au tableau d’état ; aucune n’est transmise à la palette.',
    openHealthHistory:
      'L’historique nécessite une source sélectionnée dans le tableau d’état ; aucune n’est sélectionnée dans la palette.',
    toggleHealthSchedule:
      'La modification de la planification nécessite l’état actuel et le consentement du résolveur ; aucun contrôleur n’est enregistré auprès de la palette.',
  },
  group: {
    Navigation: 'Navigation',
    Application: 'Application',
    Preferences: 'Préférences',
    Agents: 'Agents',
    Traps: 'Traps',
    Automation: 'Automatisation',
    PacketConsole: 'Console de paquets',
    Query: 'Requête',
    Browse: 'Parcourir',
    Tools: 'Outils',
    Settings: 'Paramètres',
    LiveMibs: 'MIB en direct',
    MibWorkspace: 'Espace de travail MIB',
    Recents: 'Récents',
    Objects: 'Objets',
    Commands: 'Commandes',
    Actions: 'Actions disponibles',
    LightThemes: 'Thèmes clairs',
    DarkThemes: 'Thèmes sombres',
    HighContrastThemes: 'Thèmes à contraste élevé',
    Server: 'Serveur',
  },
  palette: {
    emptyOidPrompt: 'Saisissez un nom d’objet ou un OID numérique après @.',
    emptyOid: 'Aucun objet MIB chargé ne correspond à cette recherche.',
    emptyCommands: 'Aucune commande ne correspond à cette recherche.',
    close: 'Fermer la palette de commandes',
    title: 'Palette de commandes',
    inputLabel: 'Saisie de la palette de commandes',
    placeholder: 'Saisissez une commande ou @ pour chercher des OID…',
    clearRecentsLabel: 'Effacer les éléments récents de la palette',
    clearRecents: 'Effacer les récents',
    footerKeys: '↑↓ Naviguer · Entrée Choisir · Échap Fermer',
    openOid: 'Ouvrir {{name}} à {{oid}}',
  },
  theme: {
    enableCatalog: 'Activer le catalogue de thèmes Open VSX',
    selectPlaceholder: 'Choisissez un thème de couleurs (flèches haut/bas pour l’aperçu)',
    searchPlaceholder: 'Rechercher des thèmes Open VSX sous licence',
    catalogDisabled: 'Le catalogue Open VSX est désactivé',
    title: 'Thème de couleurs',
    closePicker: 'Fermer le sélecteur de thèmes',
    back: 'Retour',
    downloads_one: '{{count}} téléchargement',
    downloads_other: '{{count}} téléchargements',
    scheme_light: 'clair',
    scheme_dark: 'sombre',
    highContrast: 'contraste élevé',
    enableHint: 'Requis avant que MIB Beacon contacte le registre hébergé par Eclipse.',
    browseHint: 'Recherchez et prévisualisez des thèmes sous licence d’Open VSX.',
    previewHint: 'Survolez ou mettez en focus pour l’aperçu. Appuyez pour appliquer.',
    verified: 'VÉRIFIÉ',
    typeTwo: 'Saisissez au moins deux caractères pour chercher des thèmes.',
    noMatches: 'Aucun thème de couleurs sous licence ne correspond.',
    footerKeys: '↑↓ Aperçu · Entrée Appliquer · Échap Retour',
    footerPointer: 'Survol : aperçu · Un appui : aperçu · Un second : appliquer',
    downloads_zero: '{{count}} téléchargements',
    downloads_two: '{{count}} téléchargements',
    downloads_few: '{{count}} téléchargements',
    downloads_many: '{{count}} téléchargements',
  },
  packet: {
    activity: 'Activité des paquets : émission {{tx}}, réception {{rx}}, erreurs {{errors}}',
    active: 'active',
    idle: 'inactive',
    noExporter: 'Cet hôte ne propose pas d’export de captures de paquets.',
    exported: '{{name}} exporté',
    collapse: 'Réduire la console de paquets',
    open: 'Ouvrir la console de paquets',
    resumeFeed: 'Reprendre le flux de paquets',
    pauseFeed: 'Mettre en pause le flux de paquets',
    clearHistory: 'Effacer l’historique des paquets',
    alreadyEmpty: 'L’historique des paquets est déjà vide.',
    clearTitle: 'Effacer l’historique des paquets ?',
    clearDescription: 'Les paquets capturés seront supprimés du moteur actuel.',
    exportCapture: 'Exporter la capture de paquets en PCAPNG',
    exportRunning: 'Un export de paquets est déjà en cours.',
    captureFirst: 'Capturez au moins un paquet avant d’exporter.',
    tab: 'PAQUETS',
    inspector: 'INSPECTEUR DE CHARGE UDP · EN DIRECT',
    resume: 'Reprendre',
    pause: 'Pause',
    clear: 'Effacer',
    exporting: 'Export en cours…',
    any: 'TOUS',
    ok: 'OK',
    errors: 'ERR',
    all: 'TOUS',
    paused: 'FLUX EN PAUSE',
    waiting: 'En attente de datagrammes SNMP…',
    bytes: '{{count}} OCTETS',
    select: 'Sélectionnez un paquet pour inspecter son contenu exact.',
    footer:
      'Le SNMP brut peut exposer des communautés ou des valeurs non chiffrées. Historique : {{mode}} · limite de {{size}} Mio.',
    persistence_active: 'actif',
    persistence_disabled: 'désactivé',
    persistence_degraded: 'dégradé',
    persistence_loading: 'chargement',
    status_valid: 'VALIDE',
    status_invalid: 'NON VALIDE',
    status_pending: 'EN ATTENTE',
    unknownHost: 'inconnu',
  },
  actions: {
    unresolved: 'Impossible de résoudre l’OID ou le symbole « {{value}} »',
    enterAgentHost: 'Saisissez d’abord l’hôte de l’agent.',
    setSent_one: 'Requête Set envoyée ({{count}} varbind)',
    setSent_other: 'Requête Set envoyée ({{count}} varbinds)',
    notTable: '{{name}} n’est ni une table ni une entrée',
    noColumns: '{{name}} n’expose aucune colonne de table',
    noIndex: 'Impossible de résoudre l’index de table {{name}}',
    commandLostOwnership: 'La commande d’agent a perdu le contrôle du moteur',
    testLostOwnership: 'Le test d’agent a perdu le contrôle du moteur',
    trapMutationLostOwnership: 'La modification du trap a perdu le contrôle du moteur',
    enterDestination: 'Saisissez d’abord l’hôte de destination.',
    informSent: 'Inform envoyé',
    trapSent: 'Trap envoyé',
    resolverStatusUnavailable: 'L’état de l’opération du résolveur n’est pas disponible : {{id}}',
    sourceUpdated: 'Source mise à jour',
    sourceAdded: 'Source ajoutée',
    testSuperseded: 'Remplacé par un test de source plus récent.',
    objectGone: 'L’objet MIB n’est plus disponible : {{oid}}',
    needsScalarOrColumn: 'Get et Set nécessitent un objet scalaire ou colonne.',
    notReadable: 'Cet objet n’est pas lisible directement.',
    notWritable: 'Cet objet n’est pas modifiable.',
    needsInstance: 'Saisissez le suffixe d’instance de la ligne avant d’exécuter l’opération.',
    walkRunning: 'Arrêtez le parcours en cours avant de lancer une autre opération.',
    operationUnavailable: 'Cette opération n’est pas disponible.',
    adHoc: 'Ad hoc',
    group: 'Groupe',
    agent: 'Agent',
    setSent_zero: 'Requête Set envoyée ({{count}} varbinds)',
    setSent_two: 'Requête Set envoyée ({{count}} varbinds)',
    setSent_few: 'Requête Set envoyée ({{count}} varbinds)',
    setSent_many: 'Requête Set envoyée ({{count}} varbinds)',
  },
  import: {
    done_one: '{{count}} module importé',
    done_other: '{{count}} modules importés',
    partial_one: '{{count}} module importé · {{failed}} en échec',
    partial_other: '{{count}} modules importés · {{failed}} en échec',
    incomplete: 'Import incomplete : dépendances manquantes, le catalogue n’a pas été modifié',
    expired: 'L’import a expiré avant de se terminer',
    failed: 'L’import a échoué',
    done_zero: '{{count}} modules importés',
    done_two: '{{count}} modules importés',
    done_few: '{{count}} modules importés',
    done_many: '{{count}} modules importés',
    partial_zero: '{{count}} modules importés · {{failed}} en échec',
    partial_two: '{{count}} modules importés · {{failed}} en échec',
    partial_few: '{{count}} modules importés · {{failed}} en échec',
    partial_many: '{{count}} modules importés · {{failed}} en échec',
  },
  cacheAction: {
    label: 'Vider le cache des dépendances',
    title: 'Vider le cache des dépendances ?',
    description: 'Les fichiers MIB de dépendances en cache seront supprimés de l’hôte du moteur.',
    loading: 'Les statistiques du cache sont encore en cours de chargement.',
    running: 'Un vidage du cache est déjà en cours.',
    uncertain: 'Réconciliez le vidage de cache incertain avant de réessayer.',
    empty: 'Le cache des dépendances est déjà vide.',
  },
  importPanel: {
    parser: 'analyseur : {{stage}}',
    stage: {
      queued: 'en attente',
      parsing: 'analyse en cours',
      applying: 'application en cours',
      completed: 'terminée',
      cancelled: 'annulée',
      failed: 'en échec',
    },
    state: {
      started: 'démarrée',
      resolving_cache: 'recherche dans le cache',
      awaiting_consent: 'en attente du consentement',
      resolving: 'résolution en cours',
      done: 'terminée',
      partial: 'partielle',
      incomplete: 'incomplète',
      error: 'en erreur',
      cancelled: 'annulée',
      expired: 'expirée',
    },
    startingResolver: 'démarrage du résolveur',
    finished: 'terminé',
    review: 'Vérification de l’analyseur',
    reviewHint:
      'Le catalogue confirmé reste visible ; le moteur applique la vérification de façon atomique.',
    resolved: 'Résolus : {{modules}}',
    loaded: 'Chargés : {{modules}}',
    cancelParser: 'Annuler l’analyse',
    cancelResolution: 'Annuler la résolution',
    cancelledByUser: 'Analyse annulée par l’utilisateur',
  },
  misc: {
    unload: 'Décharger',
    resizeConsole: 'Redimensionner la console d’opérations MIB',
    browseVendor: 'Parcourir les MIB de {{vendor}} ?',
    downloadImport: 'Télécharger et importer',
    loadCached: 'Charger depuis le cache',
    unavailableOffline: 'Indisponible hors connexion',
    browseThemes: '+ Parcourir d’autres thèmes de couleurs...',
    actionsSection: 'Actions disponibles',
    tableIndexRequired: 'Toutes les valeurs d’index de la table sont requises',
    tableIndexIpv4: '{{name}} doit être une adresse IPv4',
    tableIndexInteger: '{{name}} doit être un entier',
    retentionRange: 'Saisissez un nombre entier de 0 à 256 Mio.',
    wholeNumber: '{{name}} doit être un nombre entier.',
    unsafeNumber: '{{name}} est hors de la plage numérique sûre.',
    browserNotifications: 'notifications du navigateur',
    watchThreshold: 'Seuil de surveillance : {{name}}',
    vsxRateLimit: 'Limite de requêtes Open VSX atteinte. Réessayez plus tard.',
    vsxRequestFailed: 'La requête Open VSX a échoué ({{status}}).',
    vsxTwoChars: 'Saisissez au moins deux caractères pour chercher des thèmes.',
    vsxInvalidSearch: 'Open VSX a renvoyé une réponse de recherche non valide.',
    vsxUntrustedUrl: 'URL de téléchargement Open VSX non fiable refusée.',
    vsxDownloadFailed: 'Le téléchargement Open VSX a échoué ({{status}}).',
    vsxUntrustedRedirect: 'Téléchargement Open VSX redirigé vers un hôte non fiable refusé.',
    vsxTooLarge: 'Le thème Open VSX dépasse la limite de sécurité de téléchargement.',
    vsxLengthRequired:
      'Le téléchargement Open VSX exige Content-Length lorsque le flux n’est pas disponible.',
  },
  actionName: {
    queryExportCsv: 'Exporter en CSV',
    queryExportJson: 'Exporter en JSON',
    queryCopyRow: 'Copier la ligne',
    queryGetRow: 'Get de la ligne',
    querySetRow: 'Set de la ligne',
    queryInspectRow: 'Inspecter la ligne',
    queryGraphRow: 'Tracer la ligne',
    queryEditTarget: 'Modifier la cible',
    queryToggleSavedWork: 'Afficher ou masquer le travail enregistré',
    browseClearModuleFocus: 'Retirer le filtre de module',
    browseRefresh: 'Actualiser',
    browseOpenSelectedLive: 'Ouvrir la sélection en direct',
    browseShowConsole: 'Afficher la console',
    browseHideConsole: 'Masquer la console',
    toolsShowGraphs: 'Afficher les graphiques',
    toolsShowWatches: 'Afficher les surveillances',
    toolsShowDiscovery: 'Afficher la découverte',
    toolsShowCompare: 'Afficher la comparaison',
    toolsShowPorts: 'Afficher les ports',
    toolsShowSwitchMap: 'Afficher la carte du switch',
    toolsShowCisco: 'Afficher Cisco',
    toolsShowReachability: 'Afficher l’accessibilité',
    toolsShowExports: 'Afficher les exports',
    toolsStartPattern: 'Démarrer le motif',
    toolsStopPattern: 'Arrêter le motif',
    toolsSampleNow: 'Échantillonner maintenant',
    toolsAddSeries: 'Ajouter une série',
    toolsTogglePause: 'Mettre en pause ou reprendre',
    toolsExportChartPng: 'Exporter le graphique en PNG',
    toolsExportSeriesCsv: 'Exporter les séries en CSV',
    toolsCycleRange: 'Changer la plage de temps',
    toolsSaveChart: 'Enregistrer le graphique',
    toolsSaveChartAs: 'Enregistrer le graphique sous',
    toolsDeleteChart: 'Supprimer le graphique',
    toolsStartDiscovery: 'Démarrer la découverte',
    toolsEditSetup: 'Modifier la configuration de l’outil',
    toolsStartCompare: 'Démarrer la comparaison',
    toolsStartPorts: 'Démarrer les ports',
    toolsStartSwitchMap: 'Démarrer la carte du switch',
    toolsSaveSwitchMap: 'Enregistrer la carte du switch',
    toolsCompareSwitchMap: 'Comparer la carte du switch',
    toolsExportSwitchMap: 'Exporter la carte du switch',
    toolsFocusSwitchMapFilter: 'Aller au filtre de la carte du switch',
    toolsStartReachability: 'Démarrer le test d’accessibilité',
    toolsCancelDiscovery: 'Annuler la découverte',
    toolsCancelCompare: 'Annuler la comparaison',
    toolsCancelPorts: 'Annuler les ports',
    toolsCancelSwitchMap: 'Annuler la carte du switch',
    toolsProbeCiscoSnapshot: 'Sonder l’instantané Cisco',
    toolsStartCiscoSnapshot: 'Démarrer l’instantané Cisco',
    toolsCompareCiscoSnapshot: 'Comparer l’instantané Cisco',
    toolsExportCiscoSnapshot: 'Exporter l’instantané Cisco',
    toolsFocusCiscoSnapshotFilter: 'Aller au filtre de l’instantané Cisco',
    toolsCancelCiscoSnapshot: 'Annuler l’instantané Cisco',
    toolsCancelReachability: 'Annuler le test d’accessibilité',
    trapsToggleReceiver: 'Démarrer ou arrêter le récepteur',
    trapsApplyFilter: 'Appliquer le filtre',
    trapsResetFilter: 'Réinitialiser le filtre',
    trapsExportCsv: 'Exporter en CSV',
    trapsExportJson: 'Exporter en JSON',
    trapsCompose: 'Composer une notification',
    trapsShowInbox: 'Afficher la boîte des traps',
    trapsShowRules: 'Afficher les règles',
    trapsShowV3Users: 'Afficher les utilisateurs v3',
    trapsRefresh: 'Actualiser',
    trapsClearCapture: 'Effacer la capture',
    packetsToggleConsole: 'Ouvrir ou réduire la console',
    packetsTogglePause: 'Mettre en pause ou reprendre',
    packetsClear: 'Effacer',
    packetsExportPcapng: 'Exporter en PCAPNG',
    agentsRefresh: 'Actualiser',
    agentsNewProfile: 'Nouveau profil',
    agentsShowProfiles: 'Afficher les profils',
    agentsShowGroups: 'Afficher les groupes',
    agentsReconcile: 'Réconcilier',
    agentsRetry: 'Réessayer',
    agentsAcknowledge: 'Acquitter',
    liveMibsCreateProfile: 'Créer un profil',
    liveMibsFocusSearch: 'Aller à la recherche',
    liveMibsRefresh: 'Actualiser',
    liveMibsStopScan: 'Arrêter l’analyse',
    liveMibsResumeAutoRefresh: 'Reprendre l’actualisation automatique',
    mibWorkspaceOpen: 'Ouvrir',
    mibWorkspaceNew: 'Nouveau',
    mibWorkspaceCloneSelected: 'Cloner la sélection',
    mibWorkspaceValidate: 'Valider',
    mibWorkspaceCompareActive: 'Comparer avec la version active',
    mibWorkspaceActivate: 'Activer',
    mibWorkspaceExport: 'Exporter',
    mibWorkspaceUndo: 'Annuler la modification',
    mibWorkspaceDiscard: 'Abandonner',
    mibWorkspaceReconcile: 'Réconcilier',
    mibWorkspaceSearch: 'Rechercher',
    mibWorkspaceRestore: 'Restaurer',
    mibWorkspaceDelete: 'Supprimer',
    settingsShowAppearance: 'Afficher l’apparence',
    settingsShowMotion: 'Afficher les animations',
    settingsShowLanguage: 'Afficher la langue',
    settingsRestartLayoutDirection: 'Redémarrer pour changer le sens',
    settingsShowRuntime: 'Afficher l’environnement d’exécution',
    settingsShowLiveMibs: 'Afficher les MIB en direct',
    settingsShowTools: 'Afficher les outils',
    settingsShowUpdates: 'Afficher les mises à jour',
    settingsShowNotifications: 'Afficher les notifications',
    settingsShowLayout: 'Afficher la disposition',
    settingsShowPrivacy: 'Afficher la confidentialité',
    settingsShowCache: 'Afficher le cache',
    settingsShowSources: 'Afficher les sources',
    settingsShowTransfer: 'Afficher le transfert',
    settingsShowActivity: 'Afficher l’activité',
    settingsShowAbout: 'Afficher À propos',
    settingsRequestNotificationPermission: 'Demander l’autorisation de notification',
    settingsSendTestNotification: 'Envoyer une notification de test',
    settingsResetSplitLayout: 'Réinitialiser les panneaux',
    settingsResetPacketDock: 'Réinitialiser le panneau des paquets',
    settingsTogglePacketConsolePlacement: 'Changer la position de la console de paquets',
    settingsOpenPacketConsole: 'Ouvrir la console de paquets',
    settingsOpenDiagnostics: 'Ouvrir les diagnostics',
    settingsCheckUpdate: 'Rechercher des mises à jour',
    settingsSaveLiveMibs: 'Enregistrer les réglages des MIB en direct',
    settingsCancelLiveMibs: 'Annuler les changements des MIB en direct',
    settingsRetryLiveMibs: 'Réessayer les réglages des MIB en direct',
    settingsReconcileLiveMibs: 'Réconcilier les réglages des MIB en direct',
    settingsAcknowledgeLiveMibs: 'Acquitter l’avis des MIB en direct',
    settingsSaveUpdatePreference: 'Enregistrer la préférence de mise à jour',
    settingsCancelUpdatePreference: 'Annuler les changements de mise à jour',
    settingsRetryUpdatePreference: 'Réessayer la préférence de mise à jour',
    settingsReconcileUpdatePreference: 'Réconcilier la préférence de mise à jour',
    settingsAcknowledgeUpdatePreference: 'Acquitter l’avis de mise à jour',
    settingsSaveResolver: 'Enregistrer le résolveur',
    settingsCancelResolver: 'Annuler les changements du résolveur',
    settingsRetryResolver: 'Réessayer le résolveur',
    settingsReconcileResolver: 'Réconcilier le résolveur',
    settingsAcknowledgeResolver: 'Acquitter l’avis du résolveur',
    settingsSavePacketRetention: 'Enregistrer la rétention des paquets',
    settingsCancelPacketRetention: 'Annuler les changements de rétention',
    settingsRetryPacketRetention: 'Réessayer la rétention des paquets',
    settingsReconcilePacketRetention: 'Réconcilier la rétention des paquets',
    settingsAcknowledgePacketRetention: 'Acquitter l’avis de rétention',
  },
  ownerName: {
    query: 'Requête',
    browse: 'Parcourir',
    tools: 'Outils',
    traps: 'Traps',
    packets: 'Console de paquets',
    agents: 'Agents',
    liveMibs: 'MIB en direct',
    mibWorkspace: 'Espace de travail MIB',
    settings: 'Paramètres',
    action: '{{owner}} : {{name}}',
  },
};

export const shellUiAr: ShellUiMessages = {
  nav: {
    browse: 'استعراض',
    query: 'الاستعلام',
    traps: 'الفخاخ',
    tools: 'الأدوات',
    liveMibs: 'MIB المباشرة',
    liveMibsDescription: 'امسح القيم المباشرة لهدف محفوظ وعدّلها.',
    agents: 'الوكلاء',
    agentsDescription: 'أنشئ أهداف SNMP المحفوظة واختبرها وعدّلها واحذفها.',
    settings: 'الإعدادات',
    settingsDescription: 'أدر المظهر والمحلِّل والالتقاط وتفضيلات التطبيق.',
    mibWorkspace: 'مساحة عمل MIB',
    mibWorkspaceDescription: 'حرّر مسودات مصادر MIB المعزولة وتحقق منها وقارنها وفعّلها.',
    more: 'المزيد',
    moreSubtitle: 'مساحات عمل وتفضيلات إضافية',
    brandKicker: 'منضدة عمل الشبكة',
    regionLabel: 'التنقل وإجراءات منضدة العمل',
    commandPalette: 'لوحة الأوامر',
    commandsShort: 'الأوامر',
    shortcuts: 'اختصارات لوحة المفاتيح',
    shortcutsShort: 'الاختصارات',
    newWindow: 'نافذة جديدة',
    engineReady: 'المحرك جاهز',
  },
  app: {
    cancel: 'إلغاء',
    continue: 'متابعة',
    close: 'إغلاق',
    closeNamed: 'إغلاق {{name}}',
    noOptions: 'لا توجد خيارات متاحة.',
    clearSearch: 'مسح البحث',
    showMore: 'عرض المزيد',
    openFileReviewFailed: 'تعذّرت مراجعة الملف الذي فتحه نظام التشغيل: {{reason}}',
    walkFailed: 'فشل المسح',
    openPalette: 'فتح لوحة الأوامر',
    openPaletteHint: 'ابحث في الأوامر وكائنات MIB المحمّلة',
    themesInstalled_one: 'تم تثبيت سمة ألوان واحدة ({{count}})',
    themesInstalled_other: 'تم تثبيت {{count}} من سمات الألوان',
    themeApplied: 'تم تثبيت {{name}} وتطبيقه.',
    themesInstalled_zero: 'تم تثبيت {{count}} من سمات الألوان',
    themesInstalled_two: 'تم تثبيت {{count}} من سمات الألوان',
    themesInstalled_few: 'تم تثبيت {{count}} من سمات الألوان',
    themesInstalled_many: 'تم تثبيت {{count}} من سمات الألوان',
  },
  consent: {
    title: 'بحث خارجي عن MIB',
    subtitle: 'راجع التعريفات المفقودة والمضيفين الخارجيين قبل المتابعة.',
    heading: 'هل تريد البحث في المصادر الخارجية المهيأة؟',
    body: 'عثر التحليل المحلي على تعريفات مفقودة. يمكن لـ MIB Beacon الاتصال بالمضيفين المفعّلين أدناه. تُخزَّن الوحدات الصالحة مؤقتًا على مضيف المحرك (خادم الشبكة المحلية عند استخدام تطبيق الويب). هذه المصادر مهيأة للبحث فقط، ولا يعني ذلك أنها موثوقة أو معتمدة.',
    hosts: 'المضيفون: {{hosts}}',
    askAgainLabel: 'اسألني مرة أخرى قبل البحث الخارجي عن MIB',
    askAgain: 'اسألني في المرة القادمة',
    remembered: 'سيُحفظ الإذن بالوصول الخارجي إلى أن يُلغى من الإعدادات.',
  },
  shortcuts: {
    overlay: 'فتح قائمة الاختصارات هذه',
    palette: 'فتح لوحة الأوامر (سطح المكتب والمتصفحات المدعومة)',
    paletteLan: 'فتح لوحة الأوامر في Web LAN',
    focusSearch: 'الانتقال إلى بحث MIB',
    get: 'Get',
    getNext: 'Get Next',
    getBulk: 'Get Bulk',
    walk: 'Walk',
    stageSet: 'تجهيز Set',
    stop: 'إيقاف العملية النشطة',
    repeat: 'تكرار عملية الاستعلام المحددة خارج حقول النص',
    resize: 'تغيير حجم فاصل اللوحات المحدد',
  },
  capability: {
    trapReceive: 'استقبال الفخاخ',
    notify: 'الإشعارات',
    sound: 'تشغيل الصوت',
    backgroundRuntime: 'التشغيل في الخلفية',
    commandDirect: 'الأوامر المباشرة',
    commandShell: 'إجراءات الصدفة',
    smtp: 'الإرسال عبر SMTP',
    trapForward: 'إعادة توجيه الفخاخ',
    resolverSsh: 'مصادر SSH للمحلِّل',
    resolverWebDav: 'مصادر WebDAV للمحلِّل',
    localFileWorkspace: 'مساحة عمل MIB المحلية',
    applianceApi: 'واجهة API للجهاز',
    diagnosticsExport: 'تصدير التشخيصات',
    availableTitle: '{{name}}: متاح',
    availableBody: '{{name}} متاح على هذا المضيف.',
    configurationTitle: '{{name}}: يحتاج إلى تهيئة',
    unavailableTitle: '{{name}}: غير متاح',
  },
  capabilityReason: {
    waitingRegistry: 'بانتظار سجل إمكانات الجهاز.',
    noSound: 'تشغيل الصوت غير متاح على هذا المضيف.',
    mobileBackground: 'المراقبة في الخلفية غير منفذة بعد على الهاتف.',
    mobileBackgroundAlternative: 'أبقِ التطبيق في المقدمة، أو راقب من خادم MIB Beacon.',
    noBackgroundAfterClose: 'لا يستطيع هذا التطبيق المراقبة بعد إغلاق نافذته حتى الآن.',
    keepOpenAlternative: 'أبقِ التطبيق مفتوحًا، أو راقب من خادم MIB Beacon.',
    mobileCommands: 'أوامر النظام المباشرة غير متاحة على الهاتف.',
    noCommandRunner: 'لا يحتوي هذا المضيف على منفّذ أوامر.',
    commandsDisabled: 'إجراءات الأوامر معطّلة إلى أن تُفعَّل صراحةً.',
    shellNeedsAppliance: 'تتطلب نصوص الصدفة بيئة تشغيل الجهاز.',
    shellDisabled: 'إجراءات الصدفة معطّلة إلى أن تُفعَّل صراحةً.',
    noEmail: 'لا يستطيع هذا المضيف إرسال البريد الإلكتروني.',
    noSsh: 'لا يحتوي هذا المضيف على عميل SSH.',
    mobileWebDav: 'مصادر WebDAV للمحلِّل غير متاحة على الهاتف.',
    applianceNoWorkspace: 'لا توفّر بيئات تشغيل الأجهزة مساحة عمل ملفات محلية.',
    apiNeedsAppliance: 'واجهة API للجهاز متاحة فقط في بيئة تشغيل الجهاز.',
    noDiagnostics: 'التشخيصات غير متاحة.',
  },
  command: {
    focusBrowseSearch: 'الانتقال إلى بحث الاستعراض',
    importMib: 'استيراد MIB',
    colorTheme: 'التفضيلات: سمة الألوان',
    browseColorThemes: 'التفضيلات: استعراض سمات ألوان إضافية',
    importColorTheme: 'التفضيلات: استيراد سمة ألوان',
    createAgentProfile: 'إنشاء ملف تعريف وكيل',
    showShortcuts: 'عرض اختصارات لوحة المفاتيح',
    newWindow: 'نافذة جديدة',
    openTrapReceiver: 'فتح مستقبِل الفخاخ',
    prepareTrap: 'تجهيز إشعار فخ',
    automationHistory: 'فتح سجل الأتمتة',
    pauseQueue: 'إيقاف طابور الأتمتة مؤقتًا',
    resumeQueue: 'استئناف طابور الأتمتة',
    newRule: 'إنشاء قاعدة فخاخ',
    editRule: 'تعديل قاعدة فخاخ',
    newWatch: 'إنشاء مراقبة',
    editWatch: 'تعديل مراقبة',
    testProfile: 'اختبار ملف أتمتة',
    retryRun: 'إعادة محاولة تشغيل الأتمتة',
    cancelRun: 'إلغاء تشغيل أتمتة في الطابور',
    browseSource: 'استعراض مصدر المحلِّل',
    testSource: 'اختبار مصدر المحلِّل',
    refreshListing: 'تحديث قائمة المصدر',
    copyPath: 'نسخ المسار المحدد للمحلِّل',
    importSelectedMib: 'استيراد MIB البعيدة المحددة',
    checkSourceHealth: 'فحص سلامة المصدر المحدد',
    checkAllSourceHealth: 'فحص سلامة جميع المصادر',
    cancelSourceHealth: 'إلغاء فحوص السلامة',
    openHealthHistory: 'فتح سجل سلامة المحلِّل',
    toggleHealthSchedule: 'تفعيل جدول فحص المحلِّل أو تعطيله',
    goTo: 'الانتقال إلى {{name}}',
  },
  commandKeywords: {
    navigate: 'تنقل,تبويب,شاشة',
    focusBrowseSearch: 'mib,oid,بحث,فهرس',
    importMib: 'ملف,تحميل,فهرس',
    colorTheme: 'مظهر,لون,سمة,فاتح,داكن',
    browseColorThemes: 'مظهر,لون,سمة,open vsx,تثبيت,تنزيل',
    importColorTheme: 'مظهر,لون,سمة,json,jsonc,vsix,ملف',
    createAgentProfile: 'وكيل,هدف,snmp,ملف تعريف,mib المباشرة',
    showShortcuts: 'مفاتيح,مساعدة',
    newWindow: 'سطح المكتب,فتح',
    openTrapReceiver: 'فخ,استقبال,استماع',
    prepareTrap: 'فخ,إرسال,إشعار',
    automation: 'أتمتة',
    resolver: 'محلِّل,مصدر',
    openNavigate: 'فتح,تنقل',
  },
  unavailableReason: {
    browseSource:
      'يتطلب الاستعراض مصدرًا محددًا في مستعرض المصادر، ولا يوجد مستعرض مسجل لدى اللوحة.',
    testSource:
      'يتطلب الاختبار مصدرًا ووحدة محددين في الإعدادات، ولا يصل أي من التحديدين إلى اللوحة.',
    refreshListing: 'يتطلب التحديث جلسة استعراض نشطة، ولا يوجد مستعرض مسجل لدى اللوحة.',
    copyPath: 'يتطلب النسخ ملفًا بعيدًا محددًا، ولا يشارك المستعرض التحديد مع اللوحة.',
    importSelectedMib: 'يتطلب الاستيراد MIB بعيدة محددة، ولا يشارك المستعرض التحديد مع اللوحة.',
    checkSourceHealth: 'يتطلب الفحص مصدرًا محددًا في لوحة السلامة، ولا يوجد مصدر محدد في اللوحة.',
    checkAllSourceHealth:
      'إجراءات السلامة غير مسجلة في اللوحة؛ شغّل فحص المصادر المفعّلة من إعدادات أولوية المصادر.',
    cancelSourceHealth: 'يتطلب الإلغاء فحصًا نشطًا تملكه لوحة السلامة، ولا يصل أي فحص إلى اللوحة.',
    openHealthHistory: 'يتطلب السجل مصدرًا محددًا في لوحة السلامة، ولا يوجد مصدر محدد في اللوحة.',
    toggleHealthSchedule:
      'يتطلب تغيير الجدول حالة المحلِّل والموافقة الحالية، ولا يوجد متحكم مسجل لدى اللوحة.',
  },
  group: {
    Navigation: 'التنقل',
    Application: 'التطبيق',
    Preferences: 'التفضيلات',
    Agents: 'الوكلاء',
    Traps: 'الفخاخ',
    Automation: 'الأتمتة',
    PacketConsole: 'وحدة الحزم',
    Query: 'الاستعلام',
    Browse: 'استعراض',
    Tools: 'الأدوات',
    Settings: 'الإعدادات',
    LiveMibs: 'MIB المباشرة',
    MibWorkspace: 'مساحة عمل MIB',
    Recents: 'الأخيرة',
    Objects: 'الكائنات',
    Commands: 'الأوامر',
    Actions: 'الإجراءات',
    LightThemes: 'سمات فاتحة',
    DarkThemes: 'سمات داكنة',
    HighContrastThemes: 'سمات عالية التباين',
    Server: 'الخادم',
  },
  palette: {
    emptyOidPrompt: 'اكتب اسم كائن أو OID رقميًا بعد @.',
    emptyOid: 'لا توجد كائنات MIB محمّلة تطابق هذا البحث.',
    emptyCommands: 'لا توجد أوامر تطابق هذا البحث.',
    close: 'إغلاق لوحة الأوامر',
    title: 'لوحة الأوامر',
    inputLabel: 'حقل إدخال لوحة الأوامر',
    placeholder: 'اكتب أمرًا أو @ للبحث في OID…',
    clearRecentsLabel: 'مسح العناصر الأخيرة من لوحة الأوامر',
    clearRecents: 'مسح الأخيرة',
    footerKeys: '↑↓ تنقل · Enter تحديد · Esc إغلاق',
    openOid: 'فتح {{name}} عند {{oid}}',
  },
  theme: {
    enableCatalog: 'تفعيل كتالوج سمات Open VSX',
    selectPlaceholder: 'اختر سمة الألوان (سهما الأعلى والأسفل للمعاينة)',
    searchPlaceholder: 'ابحث في سمات الألوان المرخصة على Open VSX',
    catalogDisabled: 'كتالوج Open VSX معطّل',
    title: 'سمة الألوان',
    closePicker: 'إغلاق منتقي السمات',
    back: 'رجوع',
    downloads_one: 'تنزيل واحد ({{count}})',
    downloads_other: '{{count}} من التنزيلات',
    scheme_light: 'فاتح',
    scheme_dark: 'داكن',
    highContrast: 'تباين عالٍ',
    enableHint: 'مطلوب قبل أن يتصل MIB Beacon بالسجل المستضاف لدى Eclipse.',
    browseHint: 'ابحث في السمات المرخصة من Open VSX وعاينها.',
    previewHint: 'مرّر المؤشر أو ركّز للمعاينة، واضغط للتطبيق.',
    verified: 'موثّق',
    typeTwo: 'اكتب حرفين على الأقل للبحث عن السمات.',
    noMatches: 'لا توجد سمات ألوان مرخصة مطابقة.',
    footerKeys: '↑↓ معاينة · Enter تطبيق · Esc رجوع',
    footerPointer: 'التمرير للمعاينة · لمسة للمعاينة · لمسة ثانية للتطبيق',
    downloads_zero: '{{count}} من التنزيلات',
    downloads_two: '{{count}} من التنزيلات',
    downloads_few: '{{count}} من التنزيلات',
    downloads_many: '{{count}} من التنزيلات',
  },
  packet: {
    activity: 'نشاط الحزم: الإرسال {{tx}}، الاستقبال {{rx}}، الأخطاء {{errors}}',
    active: 'نشط',
    idle: 'خامل',
    noExporter: 'لا يوفّر هذا المضيف مُصدِّرًا لملفات التقاط الحزم.',
    exported: 'تم تصدير {{name}}',
    collapse: 'طي وحدة الحزم',
    open: 'فتح وحدة الحزم',
    resumeFeed: 'استئناف تدفق الحزم',
    pauseFeed: 'إيقاف تدفق الحزم مؤقتًا',
    clearHistory: 'مسح سجل الحزم',
    alreadyEmpty: 'سجل الحزم فارغ بالفعل.',
    clearTitle: 'هل تريد مسح سجل الحزم؟',
    clearDescription: 'ستُحذف سجلات الحزم الملتقطة من المحرك الحالي.',
    exportCapture: 'تصدير التقاط الحزم بصيغة PCAPNG',
    exportRunning: 'هناك تصدير للحزم قيد التنفيذ.',
    captureFirst: 'التقط حزمة واحدة على الأقل قبل التصدير.',
    tab: 'الحزم',
    inspector: 'فاحص حمولة UDP · مباشر',
    resume: 'استئناف',
    pause: 'إيقاف مؤقت',
    clear: 'مسح',
    exporting: 'جارٍ التصدير…',
    any: 'الكل',
    ok: 'سليم',
    errors: 'خطأ',
    all: 'الكل',
    paused: 'التدفق متوقف مؤقتًا',
    waiting: 'بانتظار رسائل SNMP…',
    bytes: '{{count}} بايت',
    select: 'اختر حزمة لفحص محتواها الفعلي.',
    footer:
      'قد يكشف SNMP الخام سلاسل المجتمع أو قيمًا غير مشفرة. السجل: {{mode}} · الحد {{size}} MiB.',
    persistence_active: 'نشط',
    persistence_disabled: 'معطّل',
    persistence_degraded: 'متدهور',
    persistence_loading: 'جارٍ التحميل',
    status_valid: 'صالح',
    status_invalid: 'غير صالح',
    status_pending: 'قيد الانتظار',
    unknownHost: 'غير معروف',
  },
  actions: {
    unresolved: 'تعذّر تحليل OID أو الرمز "{{value}}"',
    enterAgentHost: 'أدخل مضيف الوكيل أولًا.',
    setSent_one: 'تم إرسال طلب Set ‏({{count}} varbind)',
    setSent_other: 'تم إرسال طلب Set ‏({{count}} varbind)',
    notTable: '{{name}} ليس جدولًا ولا مدخلًا',
    noColumns: 'لا يوفّر {{name}} أي أعمدة جدول',
    noIndex: 'تعذّر تحليل فهرس الجدول {{name}}',
    commandLostOwnership: 'فقد أمر الوكيل ملكية المحرك',
    testLostOwnership: 'فقد اختبار الوكيل ملكية المحرك',
    trapMutationLostOwnership: 'فقد تعديل سجل الفخ ملكية المحرك',
    enterDestination: 'أدخل مضيف الوجهة أولًا.',
    informSent: 'تم إرسال Inform',
    trapSent: 'تم إرسال الفخ',
    resolverStatusUnavailable: 'حالة عملية المحلِّل غير متاحة: {{id}}',
    sourceUpdated: 'تم تحديث المصدر',
    sourceAdded: 'تمت إضافة المصدر',
    testSuperseded: 'حلّ محله اختبار أحدث للمصدر.',
    objectGone: 'لم يعد كائن MIB متاحًا: {{oid}}',
    needsScalarOrColumn: 'يتطلب Get وSet كائنًا مفردًا أو عمودًا.',
    notReadable: 'لا يمكن قراءة هذا الكائن مباشرة.',
    notWritable: 'هذا الكائن غير قابل للكتابة.',
    needsInstance: 'أدخل لاحقة مثيل الصف قبل تنفيذ العملية.',
    walkRunning: 'أوقف المسح الجاري قبل بدء عملية أخرى.',
    operationUnavailable: 'هذه العملية غير متاحة.',
    adHoc: 'مخصص',
    group: 'مجموعة',
    agent: 'وكيل',
    setSent_zero: 'تم إرسال طلب Set ‏({{count}} varbind)',
    setSent_two: 'تم إرسال طلب Set ‏({{count}} varbind)',
    setSent_few: 'تم إرسال طلب Set ‏({{count}} varbind)',
    setSent_many: 'تم إرسال طلب Set ‏({{count}} varbind)',
  },
  import: {
    done_one: 'تم استيراد وحدة واحدة ({{count}})',
    done_other: 'تم استيراد {{count}} من الوحدات',
    partial_one: 'تم استيراد وحدة واحدة ({{count}}) · فشل {{failed}}',
    partial_other: 'تم استيراد {{count}} من الوحدات · فشل {{failed}}',
    incomplete: 'استيراد غير مكتمل: تبعيات مفقودة، ولم يتغير الفهرس',
    expired: 'انتهت صلاحية الاستيراد قبل اكتماله',
    failed: 'فشل الاستيراد',
    done_zero: 'تم استيراد {{count}} من الوحدات',
    done_two: 'تم استيراد {{count}} من الوحدات',
    done_few: 'تم استيراد {{count}} من الوحدات',
    done_many: 'تم استيراد {{count}} من الوحدات',
    partial_zero: 'تم استيراد {{count}} من الوحدات · فشل {{failed}}',
    partial_two: 'تم استيراد {{count}} من الوحدات · فشل {{failed}}',
    partial_few: 'تم استيراد {{count}} من الوحدات · فشل {{failed}}',
    partial_many: 'تم استيراد {{count}} من الوحدات · فشل {{failed}}',
  },
  cacheAction: {
    label: 'مسح ذاكرة التبعيات',
    title: 'هل تريد مسح ذاكرة التبعيات؟',
    description: 'ستُحذف ملفات MIB للتبعيات المخزنة مؤقتًا من مضيف المحرك.',
    loading: 'لا تزال إحصاءات الذاكرة المؤقتة قيد التحميل.',
    running: 'هناك عملية مسح للذاكرة المؤقتة قيد التنفيذ.',
    uncertain: 'طابق عملية المسح غير المؤكدة قبل إعادة المحاولة.',
    empty: 'ذاكرة التبعيات فارغة بالفعل.',
  },
  importPanel: {
    parser: 'المحلِّل اللغوي: {{stage}}',
    stage: {
      queued: 'في الطابور',
      parsing: 'قيد التحليل',
      applying: 'قيد التطبيق',
      completed: 'اكتمل',
      cancelled: 'أُلغي',
      failed: 'فشل',
    },
    state: {
      started: 'بدأت',
      resolving_cache: 'البحث في الذاكرة المؤقتة',
      awaiting_consent: 'بانتظار الموافقة',
      resolving: 'قيد الحل',
      done: 'تم',
      partial: 'جزئي',
      incomplete: 'غير مكتمل',
      error: 'خطأ',
      cancelled: 'أُلغي',
      expired: 'انتهت صلاحيته',
    },
    startingResolver: 'بدء المحلِّل',
    finished: 'انتهى',
    review: 'مراجعة المحلِّل اللغوي',
    reviewHint: 'يبقى الفهرس المؤكد ظاهرًا، ويطبّق المحرك المراجعة دفعة واحدة.',
    resolved: 'تم حلها: {{modules}}',
    loaded: 'المحمّلة: {{modules}}',
    cancelParser: 'إلغاء التحليل',
    cancelResolution: 'إلغاء الحل',
    cancelledByUser: 'ألغى المستخدم التحليل',
  },
  misc: {
    unload: 'إلغاء التحميل',
    resizeConsole: 'تغيير حجم وحدة عمليات MIB',
    browseVendor: 'هل تريد استعراض MIB الخاصة بـ {{vendor}}؟',
    downloadImport: 'تنزيل واستيراد',
    loadCached: 'تحميل من الذاكرة المؤقتة',
    unavailableOffline: 'غير متاح دون اتصال',
    browseThemes: '+ استعراض سمات ألوان إضافية...',
    actionsSection: 'الإجراءات',
    tableIndexRequired: 'جميع قيم فهرس الجدول مطلوبة',
    tableIndexIpv4: 'يجب أن يكون {{name}} عنوان IPv4',
    tableIndexInteger: 'يجب أن يكون {{name}} عددًا صحيحًا',
    retentionRange: 'أدخل عددًا صحيحًا من 0 إلى 256 MiB.',
    wholeNumber: 'يجب أن يكون {{name}} عددًا صحيحًا.',
    unsafeNumber: '{{name}} خارج النطاق الرقمي الآمن.',
    browserNotifications: 'إشعارات المتصفح',
    watchThreshold: 'حد المراقبة: {{name}}',
    vsxRateLimit: 'تم بلوغ حد الطلبات في Open VSX. حاول لاحقًا.',
    vsxRequestFailed: 'فشل طلب Open VSX ({{status}}).',
    vsxTwoChars: 'اكتب حرفين على الأقل للبحث عن السمات.',
    vsxInvalidSearch: 'أعاد Open VSX استجابة بحث غير صالحة.',
    vsxUntrustedUrl: 'رُفض عنوان تنزيل غير موثوق من Open VSX.',
    vsxDownloadFailed: 'فشل التنزيل من Open VSX ({{status}}).',
    vsxUntrustedRedirect: 'رُفض تنزيل من Open VSX أعيد توجيهه إلى مضيف غير موثوق.',
    vsxTooLarge: 'تتجاوز سمة Open VSX حد الأمان للتنزيل.',
    vsxLengthRequired: 'يتطلب تنزيل Open VSX الترويسة Content-Length عند تعذّر البث.',
  },
  actionName: {
    queryExportCsv: 'تصدير CSV',
    queryExportJson: 'تصدير JSON',
    queryCopyRow: 'نسخ الصف',
    queryGetRow: 'Get للصف',
    querySetRow: 'Set للصف',
    queryInspectRow: 'فحص الصف',
    queryGraphRow: 'رسم الصف',
    queryEditTarget: 'تعديل الهدف',
    queryToggleSavedWork: 'إظهار العمل المحفوظ أو إخفاؤه',
    browseClearModuleFocus: 'إزالة التركيز على الوحدة',
    browseRefresh: 'تحديث',
    browseOpenSelectedLive: 'فتح المحدد مباشرة',
    browseShowConsole: 'إظهار وحدة التحكم',
    browseHideConsole: 'إخفاء وحدة التحكم',
    toolsShowGraphs: 'عرض الرسوم البيانية',
    toolsShowWatches: 'عرض المراقبات',
    toolsShowDiscovery: 'عرض الاكتشاف',
    toolsShowCompare: 'عرض المقارنة',
    toolsShowPorts: 'عرض المنافذ',
    toolsShowSwitchMap: 'عرض خريطة المبدّل',
    toolsShowCisco: 'عرض Cisco',
    toolsShowReachability: 'عرض إمكانية الوصول',
    toolsShowExports: 'عرض عمليات التصدير',
    toolsStartPattern: 'بدء النمط',
    toolsStopPattern: 'إيقاف النمط',
    toolsSampleNow: 'أخذ عينة الآن',
    toolsAddSeries: 'إضافة سلسلة',
    toolsTogglePause: 'إيقاف مؤقت أو استئناف',
    toolsExportChartPng: 'تصدير الرسم بصيغة PNG',
    toolsExportSeriesCsv: 'تصدير السلاسل بصيغة CSV',
    toolsCycleRange: 'تبديل النطاق الزمني',
    toolsSaveChart: 'حفظ الرسم',
    toolsSaveChartAs: 'حفظ الرسم باسم',
    toolsDeleteChart: 'حذف الرسم',
    toolsStartDiscovery: 'بدء الاكتشاف',
    toolsEditSetup: 'تعديل إعداد الأداة',
    toolsStartCompare: 'بدء المقارنة',
    toolsStartPorts: 'بدء المنافذ',
    toolsStartSwitchMap: 'بدء خريطة المبدّل',
    toolsSaveSwitchMap: 'حفظ خريطة المبدّل',
    toolsCompareSwitchMap: 'مقارنة خريطة المبدّل',
    toolsExportSwitchMap: 'تصدير خريطة المبدّل',
    toolsFocusSwitchMapFilter: 'الانتقال إلى مرشح خريطة المبدّل',
    toolsStartReachability: 'بدء فحص الوصول',
    toolsCancelDiscovery: 'إلغاء الاكتشاف',
    toolsCancelCompare: 'إلغاء المقارنة',
    toolsCancelPorts: 'إلغاء المنافذ',
    toolsCancelSwitchMap: 'إلغاء خريطة المبدّل',
    toolsProbeCiscoSnapshot: 'فحص لقطة Cisco',
    toolsStartCiscoSnapshot: 'بدء لقطة Cisco',
    toolsCompareCiscoSnapshot: 'مقارنة لقطة Cisco',
    toolsExportCiscoSnapshot: 'تصدير لقطة Cisco',
    toolsFocusCiscoSnapshotFilter: 'الانتقال إلى مرشح لقطة Cisco',
    toolsCancelCiscoSnapshot: 'إلغاء لقطة Cisco',
    toolsCancelReachability: 'إلغاء فحص الوصول',
    trapsToggleReceiver: 'تشغيل المستقبِل أو إيقافه',
    trapsApplyFilter: 'تطبيق المرشح',
    trapsResetFilter: 'إعادة ضبط المرشح',
    trapsExportCsv: 'تصدير CSV',
    trapsExportJson: 'تصدير JSON',
    trapsCompose: 'إنشاء إشعار',
    trapsShowInbox: 'عرض صندوق الفخاخ',
    trapsShowRules: 'عرض القواعد',
    trapsShowV3Users: 'عرض مستخدمي v3',
    trapsRefresh: 'تحديث',
    trapsClearCapture: 'مسح الالتقاط',
    packetsToggleConsole: 'فتح وحدة التحكم أو طيها',
    packetsTogglePause: 'إيقاف مؤقت أو استئناف',
    packetsClear: 'مسح',
    packetsExportPcapng: 'تصدير PCAPNG',
    agentsRefresh: 'تحديث',
    agentsNewProfile: 'ملف تعريف جديد',
    agentsShowProfiles: 'عرض ملفات التعريف',
    agentsShowGroups: 'عرض المجموعات',
    agentsReconcile: 'مطابقة',
    agentsRetry: 'إعادة المحاولة',
    agentsAcknowledge: 'إقرار',
    liveMibsCreateProfile: 'إنشاء ملف تعريف',
    liveMibsFocusSearch: 'الانتقال إلى البحث',
    liveMibsRefresh: 'تحديث',
    liveMibsStopScan: 'إيقاف المسح',
    liveMibsResumeAutoRefresh: 'استئناف التحديث التلقائي',
    mibWorkspaceOpen: 'فتح',
    mibWorkspaceNew: 'جديد',
    mibWorkspaceCloneSelected: 'استنساخ المحدد',
    mibWorkspaceValidate: 'تحقق',
    mibWorkspaceCompareActive: 'مقارنة بالنسخة النشطة',
    mibWorkspaceActivate: 'تفعيل',
    mibWorkspaceExport: 'تصدير',
    mibWorkspaceUndo: 'تراجع',
    mibWorkspaceDiscard: 'تجاهل',
    mibWorkspaceReconcile: 'مطابقة',
    mibWorkspaceSearch: 'بحث',
    mibWorkspaceRestore: 'استعادة',
    mibWorkspaceDelete: 'حذف',
    settingsShowAppearance: 'عرض المظهر',
    settingsShowMotion: 'عرض الحركة',
    settingsShowLanguage: 'عرض اللغة',
    settingsRestartLayoutDirection: 'إعادة التشغيل لتغيير الاتجاه',
    settingsShowRuntime: 'عرض بيئة التشغيل',
    settingsShowLiveMibs: 'عرض MIB المباشرة',
    settingsShowTools: 'عرض الأدوات',
    settingsShowUpdates: 'عرض التحديثات',
    settingsShowNotifications: 'عرض الإشعارات',
    settingsShowLayout: 'عرض التخطيط',
    settingsShowPrivacy: 'عرض الخصوصية',
    settingsShowCache: 'عرض الذاكرة المؤقتة',
    settingsShowSources: 'عرض المصادر',
    settingsShowTransfer: 'عرض النقل',
    settingsShowActivity: 'عرض النشاط',
    settingsShowAbout: 'عرض حول التطبيق',
    settingsRequestNotificationPermission: 'طلب إذن الإشعارات',
    settingsSendTestNotification: 'إرسال إشعار تجريبي',
    settingsResetSplitLayout: 'إعادة ضبط اللوحات المقسمة',
    settingsResetPacketDock: 'إعادة ضبط لوحة الحزم',
    settingsTogglePacketConsolePlacement: 'تغيير موضع وحدة الحزم',
    settingsOpenPacketConsole: 'فتح وحدة الحزم',
    settingsOpenDiagnostics: 'فتح التشخيصات',
    settingsCheckUpdate: 'التحقق من التحديثات',
    settingsSaveLiveMibs: 'حفظ إعدادات MIB المباشرة',
    settingsCancelLiveMibs: 'إلغاء تغييرات MIB المباشرة',
    settingsRetryLiveMibs: 'إعادة محاولة إعدادات MIB المباشرة',
    settingsReconcileLiveMibs: 'مطابقة إعدادات MIB المباشرة',
    settingsAcknowledgeLiveMibs: 'إقرار تنبيه MIB المباشرة',
    settingsSaveUpdatePreference: 'حفظ تفضيل التحديثات',
    settingsCancelUpdatePreference: 'إلغاء تغييرات تفضيل التحديثات',
    settingsRetryUpdatePreference: 'إعادة محاولة تفضيل التحديثات',
    settingsReconcileUpdatePreference: 'مطابقة تفضيل التحديثات',
    settingsAcknowledgeUpdatePreference: 'إقرار تنبيه التحديثات',
    settingsSaveResolver: 'حفظ المحلِّل',
    settingsCancelResolver: 'إلغاء تغييرات المحلِّل',
    settingsRetryResolver: 'إعادة محاولة المحلِّل',
    settingsReconcileResolver: 'مطابقة المحلِّل',
    settingsAcknowledgeResolver: 'إقرار تنبيه المحلِّل',
    settingsSavePacketRetention: 'حفظ مدة الاحتفاظ بالحزم',
    settingsCancelPacketRetention: 'إلغاء تغييرات الاحتفاظ',
    settingsRetryPacketRetention: 'إعادة محاولة الاحتفاظ بالحزم',
    settingsReconcilePacketRetention: 'مطابقة الاحتفاظ بالحزم',
    settingsAcknowledgePacketRetention: 'إقرار تنبيه الاحتفاظ',
  },
  ownerName: {
    query: 'الاستعلام',
    browse: 'استعراض',
    tools: 'الأدوات',
    traps: 'الفخاخ',
    packets: 'وحدة الحزم',
    agents: 'الوكلاء',
    liveMibs: 'MIB المباشرة',
    mibWorkspace: 'مساحة عمل MIB',
    settings: 'الإعدادات',
    action: '{{owner}}: {{name}}',
  },
};
