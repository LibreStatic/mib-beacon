/** Tools sections: graphs, watches, discovery, compare, ports, reachability and their commands. */
export interface ToolScreensUiMessages {
  targetAdded: string;
  showTools: string;
  tools: string;
  startPattern: string;
  annotateHistory: string;
  selectSeriesFirst: string;
  patternRunning: string;
  patternNotReady: string;
  stopPattern: string;
  noPattern: string;
  stopPatternConfirm: string;
  sampleSelected: string;
  selectPollSeries: string;
  addGraphSeries: string;
  resumeSeries: string;
  pauseSeries: string;
  savedStateNotReady: string;
  exportPngCmd: string;
  openGraphsFirst: string;
  exportCsvCmd: string;
  changeRange: string;
  saveSelectedChart: string;
  saveChartNew: string;
  deleteSavedChart: string;
  openSavedFirst: string;
  deleteSavedChartConfirm: string;
  startDiscovery: string;
  discoveryRunning: string;
  credentialFirst: string;
  startCompare: string;
  compareRunning: string;
  twoAgentsFirst: string;
  loadInterfaces: string;
  interfacesRunning: string;
  agentFirst: string;
  runSwitchMap: string;
  saveSwitchMap: string;
  compareSwitchMap: string;
  exportSwitchMap: string;
  focusSwitchMap: string;
  cancelSwitchMap: string;
  cancelSwitchMapConfirm: string;
  probeCisco: string;
  runCisco: string;
  compareCisco: string;
  exportCisco: string;
  focusCisco: string;
  cancelCisco: string;
  cancelCiscoConfirm: string;
  runReach: string;
  reachRunning: string;
  hostFirst: string;
  cancelDiscovery: string;
  noDiscovery: string;
  cancelDiscoveryConfirm: string;
  cancelCompare: string;
  noCompare: string;
  cancelCompareConfirm: string;
  cancelInterfaces: string;
  noInterfaces: string;
  cancelInterfacesConfirm: string;
  cancelReach: string;
  noReach: string;
  cancelReachConfirm: string;
  dismiss: string;
  savedToolsState: string;
  retry: string;
  acknowledge: string;
  retryLoad: string;
  reconcile: string;
  addTarget: string;
  addTargetHint: string;
  saveAddTarget: string;
  saveUseTarget: string;
  sectionGraphs: string;
  sectionWatches: string;
  sectionDiscovery: string;
  sectionCompare: string;
  sectionPorts: string;
  sectionSwitchMap: string;
  sectionCisco: string;
  sectionReachability: string;
  sectionExports: string;
  chooseTool: string;
  graphsSummary: string;
  watchesSummary: string;
  discoverySummary: string;
  compareSummary: string;
  portsSummary: string;
  switchMapSummary: string;
  ciscoSummary: string;
  reachabilitySummary: string;
  exportsSummary: string;
  headerSubtitle: string;
  newSeries: string;
  patternTrace: string;
  graphsNeedAgent: string;
  startGraph: string;
  stepWhere: string;
  stepSeries: string;
  name: string;
  numericOid: string;
  intervalMs: string;
  createSeries: string;
  choosePollTarget: string;
  threshold: string;
  derivedRate: string;
  raw: string;
  onBreach: string;
  onClear: string;
  saveWatch: string;
  breach: string;
  delete: string;
  addTargetFirst: string;
  addTargetButton: string;
  manageProfiles: string;
  pollingLine: string;
  chartDefaultName: string;
  watch: string;
  noForwardTrap: string;
  noForwardTrapAlt: string;
  watchStats: string;
  lastChange: string;
  unknown: string;
  operator: string;
  thresholdMode: string;
  sampleMode: string;
  portsPickAgent: string;
  startPortView: string;
  stepPortTarget: string;
  stepInterfaceData: string;
  loading: string;
  loadIfTable: string;
  cancel: string;
  portsPickAbove: string;
  desktopReach: string;
  hostOrAddress: string;
  pingCount: string;
  pingInterval: string;
  reachDesktopHint: string;
  reachMobileHint: string;
  running: string;
  run: string;
  pingStats: string;
  subnetDiscovery: string;
  cidrRange: string;
  adHoc: string;
  mobileLimit: string;
  prePing: string;
  start: string;
  responded: string;
  saveAgent: string;
  saving: string;
  reenterCommunity: string;
  compareNeeds: string;
  startComparison: string;
  stepTwoTargets: string;
  stepLive: string;
  subtreeOid: string;
  comparing: string;
  compareWalks: string;
  compareAbove: string;
  snapshotDiff: string;
  compareSnapshots: string;
  offlineDiff: string;
  walkA: string;
  walkB: string;
  parseDiff: string;
  differencesOnly: string;
  stopping: string;
  runningUpper: string;
  patternIntro: string;
  activeTest: string;
  annotate: string;
  cadenceMs: string;
  durationMs: string;
  startIso: string;
  endIso: string;
  startPatternShort: string;
  stoppingButton: string;
  stop: string;
  retryPatterns: string;
  reconcilePatterns: string;
  ackPatternError: string;
  markerColor: string;
  patternsQueued_zero: string;
  patternsQueued_one: string;
  patternsQueued_two: string;
  patternsQueued_few: string;
  patternsQueued_many: string;
  patternsQueued_other: string;
  updatingPatterns: string;
  patterns: string;
  patternPhase_confirmed: string;
  patternPhase_queued: string;
  patternPhase_updating: string;
  patternPhase_success: string;
  'patternPhase_error-reverted': string;
  patternPhase_uncertain: string;
  patternPhase_conflict: string;
  sampleMode_raw: string;
  sampleMode_delta: string;
  'sampleMode_rate-per-sec': string;
  patternNotConfirmed: string;
  patternRecoverFirst: string;
  patternDiscardedRecover: string;
  patternDiscardedReconcile: string;
  patternChange_start: string;
  patternChange_annotate: string;
  patternChange_cancel: string;
  patternChange_remove: string;
  patternPersistence: string;
  successful: string;
  statusFilter: string;
  sortBy: string;
  filterAll: string;
  filterUp: string;
  filterDown: string;
  sortIndex: string;
  sortName: string;
  sortSpeed: string;
  ifIndex: string;
  adminPill: string;
  operPill: string;
  adminUp: string;
  adminDown: string;
  unknownState: string;
  speedBps: string;
  speedUnknown: string;
  hcCounters: string;
  fallback32: string;
  portSummary: string;
  octets: string;
  portTraffic: string;
  hideDetails: string;
  details: string;
  monitorGraph: string;
  received: string;
  rtt: string;
  idle: string;
  starting: string;
  discoveryProgress: string;
  communityN: string;
  diffRows_zero: string;
  diffRows_one: string;
  diffRows_two: string;
  diffRows_few: string;
  diffRows_many: string;
  diffRows_other: string;
  openSwitchSection: string;
  openCiscoSection: string;
  engineNotReady: string;
  switchRunning: string;
  noSwitchRunning: string;
  engineChangedCancel: string;
  switchCancelRequested: string;
  twoSwitchSnapshots: string;
  switchSelectionChangedCompare: string;
  switchExportNeeds: string;
  switchSelectionChangedExport: string;
  switchExportShared: string;
  ciscoRunning: string;
  ciscoProbeRunning: string;
  probeFirst: string;
  notCisco: string;
  noCisco: string;
  ciscoCancelRequested: string;
  twoCisco: string;
  ciscoSelectionChangedCompare: string;
  ciscoCompared: string;
  ciscoExportNeeds: string;
  ciscoSelectionChangedExport: string;
  ciscoExportShared: string;
  waitSwitchMount: string;
  openSwitchFirst: string;
  switchHistoryLoading: string;
  switchHistoryFailed: string;
  waitCiscoMount: string;
  openCiscoFirst: string;
  ciscoHistoryLoading: string;
  ciscoHistoryFailed: string;
  switchCompared_zero: string;
  switchCompared_one: string;
  switchCompared_two: string;
  switchCompared_few: string;
  switchCompared_many: string;
  switchCompared_other: string;
  loadingSaved: string;
  savedTools: string;
  savedConfirmed: string;
  disposed: string;
  lostOwnership: string;
  disposedOrLost: string;
  updatingSaved: string;
  noExpected: string;
  savedQueued_zero: string;
  savedQueued_one: string;
  savedQueued_two: string;
  savedQueued_few: string;
  savedQueued_many: string;
  savedQueued_other: string;
  opCancelled: string;
  opGone: string;
  opTimeout: string;
  opState: string;
  ok: string;
  invalidCidr: string;
  invalidRange: string;
  emptyTarget: string;
  invalidAddress: string;
  tooManyHosts: string;
  invalidReachTarget: string;
}

export const toolScreensUiEn: ToolScreensUiMessages = {
  targetAdded: 'Target added',
  showTools: 'Show Tools {{label}}',
  tools: 'Tools',
  startPattern: 'Start pattern trace',
  annotateHistory: 'Annotate pattern history',
  selectSeriesFirst: 'Select at least one series first.',
  patternRunning: 'A pattern trace is already running.',
  patternNotReady: 'Pattern state is not ready for changes.',
  stopPattern: 'Stop pattern trace',
  noPattern: 'No stoppable pattern trace is running.',
  stopPatternConfirm: 'Stop pattern trace?',
  sampleSelected: 'Sample selected series now',
  selectPollSeries: 'Select at least one poll series first.',
  addGraphSeries: 'Add a graph series',
  resumeSeries: 'Resume plotted series',
  pauseSeries: 'Pause plotted series',
  savedStateNotReady: 'Saved Tools state is not ready for changes.',
  exportPngCmd: 'Export chart as PNG',
  openGraphsFirst: 'Open Graphs and plot a series first.',
  exportCsvCmd: 'Export plotted series as CSV',
  changeRange: 'Change chart time range',
  saveSelectedChart: 'Save selected chart',
  saveChartNew: 'Save chart as a new chart',
  deleteSavedChart: 'Delete saved chart',
  openSavedFirst: 'Open a saved chart first.',
  deleteSavedChartConfirm: 'Delete saved chart?',
  startDiscovery: 'Start discovery',
  discoveryRunning: 'A discovery is already running.',
  credentialFirst: 'Choose a saved credential or enter a community first.',
  startCompare: 'Start live comparison',
  compareRunning: 'A live comparison is already running.',
  twoAgentsFirst: 'Choose two saved agents first.',
  loadInterfaces: 'Load interface table',
  interfacesRunning: 'An interface load is already running.',
  agentFirst: 'Choose a saved agent first.',
  runSwitchMap: 'Run and save switch map snapshot',
  saveSwitchMap: 'Save switch map snapshot',
  compareSwitchMap: 'Compare latest switch map snapshots',
  exportSwitchMap: 'Export switch map CSV',
  focusSwitchMap: 'Focus switch map filter',
  cancelSwitchMap: 'Cancel switch map collection',
  cancelSwitchMapConfirm: 'Cancel switch map collection?',
  probeCisco: 'Probe Cisco snapshot capabilities',
  runCisco: 'Run and save Cisco snapshot',
  compareCisco: 'Compare Cisco snapshot history',
  exportCisco: 'Export latest Cisco snapshot',
  focusCisco: 'Focus Cisco snapshot filter',
  cancelCisco: 'Cancel Cisco snapshot',
  cancelCiscoConfirm: 'Cancel Cisco snapshot?',
  runReach: 'Run reachability tool',
  reachRunning: 'A reachability operation is already running.',
  hostFirst: 'Enter a host or address first.',
  cancelDiscovery: 'Cancel discovery',
  noDiscovery: 'No discovery is running.',
  cancelDiscoveryConfirm: 'Cancel discovery?',
  cancelCompare: 'Cancel live comparison',
  noCompare: 'No live comparison is running.',
  cancelCompareConfirm: 'Cancel live comparison?',
  cancelInterfaces: 'Cancel interface load',
  noInterfaces: 'No interface load is running.',
  cancelInterfacesConfirm: 'Cancel interface load?',
  cancelReach: 'Cancel reachability tool',
  noReach: 'No reachability operation is running.',
  cancelReachConfirm: 'Cancel reachability operation?',
  dismiss: 'Dismiss',
  savedToolsState: 'Saved tools state',
  retry: 'Retry',
  acknowledge: 'Acknowledge',
  retryLoad: 'Retry load',
  reconcile: 'Reconcile',
  addTarget: 'Add an SNMP target',
  addTargetHint: 'Enter the SNMP target, credentials, and optional v3 security settings.',
  saveAddTarget: 'Save and add target',
  saveUseTarget: 'Save and use target',
  sectionGraphs: 'Graphs',
  sectionWatches: 'Watches',
  sectionDiscovery: 'Discovery',
  sectionCompare: 'Compare',
  sectionPorts: 'Ports',
  sectionSwitchMap: 'Switch map',
  sectionCisco: 'Cisco snapshot',
  sectionReachability: 'Ping / trace',
  sectionExports: 'Exports',
  chooseTool: 'Choose a tool',
  graphsSummary: 'Performance history',
  watchesSummary: 'Rules that check polled values',
  discoverySummary: 'Find SNMP agents on a subnet',
  compareSummary: 'Differences between two devices',
  portsSummary: 'Status of the network interfaces',
  switchMapSummary: 'Devices behind each switch port',
  ciscoSummary: 'State of a Cisco device',
  reachabilitySummary: 'Connectivity and route to a host',
  exportsSummary: 'Files for monitoring systems',
  headerSubtitle: 'POLLS · GRAPHS · WATCHES · DISCOVERY · DIFF · PORTS · REACHABILITY · EXPORTS',
  newSeries: 'New series',
  patternTrace: 'Pattern trace',
  graphsNeedAgent:
    'Graphs query a saved SNMP agent. Select the device that should receive this poll.',
  startGraph: 'Start a graph',
  stepWhere: '1. Choose where to poll',
  stepSeries: '2. Configure the series',
  name: 'Name',
  numericOid: 'Numeric OID',
  intervalMs: 'Interval ms',
  createSeries: 'Create series',
  choosePollTarget: 'Choose a poll target above to configure the OID, interval, and mode.',
  threshold: 'Threshold',
  derivedRate: 'Derived/rate',
  raw: 'Raw',
  onBreach: 'When the threshold is breached',
  onClear: 'When the threshold clears',
  saveWatch: 'Save watch',
  breach: 'BREACH',
  delete: 'Delete',
  addTargetFirst: 'Add a saved SNMP target here, then select it to begin using this utility.',
  addTargetButton: 'Add target',
  manageProfiles: 'Manage profiles',
  pollingLine: 'Polling: {{name}} — {{address}} · SNMP {{version}}',
  chartDefaultName: 'Chart {{time}}',
  watch: 'Watch',
  noForwardTrap: 'Trap forwarding is not supported as a watch transition action.',
  noForwardTrapAlt: 'Use a notification or configured email delivery instead.',
  watchStats: 'min {{min}} · max {{max}} · avg {{avg}}',
  lastChange: 'last change {{time}}',
  unknown: 'unknown',
  operator: 'Operator',
  thresholdMode: 'Threshold input',
  sampleMode: 'Sample mode',
  portsPickAgent: 'Choose the saved SNMP agent whose interfaces you want to inspect.',
  startPortView: 'Start a port view',
  stepPortTarget: '1. Choose a port target',
  stepInterfaceData: '2. Load interface data',
  loading: 'Loading…',
  loadIfTable: 'Load ifTable / ifXTable',
  cancel: 'Cancel',
  portsPickAbove: 'Choose a port target above to load its interface table.',
  desktopReach: 'Desktop reachability',
  hostOrAddress: 'Host or address',
  pingCount: 'Count (1–20)',
  pingInterval: 'Interval ms (Unix)',
  reachDesktopHint:
    'Desktop host command output streams below. Windows ping uses its native fixed interval.',
  reachMobileHint: 'ICMP/traceroute require the desktop host; mobile uses SNMP discovery.',
  running: 'Running…',
  run: 'Run',
  pingStats: 'Ping statistics',
  subnetDiscovery: 'SNMP subnet discovery',
  cidrRange: 'CIDR or inclusive range',
  adHoc: 'Ad-hoc v2c communities (comma-separated, never emitted)',
  mobileLimit: 'Mobile defaults to at most 254 hosts to protect battery and local networks.',
  prePing: 'Desktop ICMP pre-ping',
  start: 'Start',
  responded: 'Responded',
  saveAgent: 'Save agent',
  saving: 'Saving…',
  reenterCommunity: 'Re-enter the discovery community before saving.',
  compareNeeds: 'Compare needs two saved SNMP agents. Choose A, then B.',
  startComparison: 'Start a comparison',
  stepTwoTargets: '1. Choose two poll targets',
  stepLive: '2. Configure live comparison',
  subtreeOid: 'Subtree OID',
  comparing: 'Comparing…',
  compareWalks: 'Compare live walks',
  compareAbove: 'Choose two poll targets above to compare live SNMP walks.',
  snapshotDiff: 'Saved snapshot diff',
  compareSnapshots: 'Compare snapshots',
  offlineDiff: 'Offline snmpwalk diff',
  walkA: 'Walk A (-On numeric output)',
  walkB: 'Walk B (-On numeric output)',
  parseDiff: 'Parse & diff',
  differencesOnly: 'Differences only',
  stopping: 'STOPPING',
  runningUpper: 'RUNNING',
  patternIntro:
    'Mark repeated requests over the graph and overlay measured response time. Active runs use fixed cadence; history mode adds markers without sending traffic.',
  activeTest: 'Active test',
  annotate: 'Annotate history',
  cadenceMs: 'Cadence ms',
  durationMs: 'Duration ms',
  startIso: 'Start ISO time',
  endIso: 'End ISO time',
  startPatternShort: 'Start pattern',
  stoppingButton: 'Stopping…',
  stop: 'Stop',
  retryPatterns: 'Retry pattern load',
  reconcilePatterns: 'Reconcile pattern state',
  ackPatternError: 'Acknowledge pattern error',
  markerColor: 'Marker color: {{color}}',
  patternsQueued_zero: '{{count}} pattern changes queued',
  patternsQueued_one: '{{count}} pattern change queued',
  patternsQueued_two: '{{count}} pattern changes queued',
  patternsQueued_few: '{{count}} pattern changes queued',
  patternsQueued_many: '{{count}} pattern changes queued',
  patternsQueued_other: '{{count}} pattern changes queued',
  updatingPatterns: 'Updating {{name}}…',
  patterns: 'patterns',
  patternPhase_confirmed: 'saved',
  patternPhase_queued: 'queued',
  patternPhase_updating: 'updating',
  patternPhase_success: 'saved',
  'patternPhase_error-reverted': 'rejected and reverted',
  patternPhase_uncertain: 'uncertain',
  patternPhase_conflict: 'conflict',
  sampleMode_raw: 'raw',
  sampleMode_delta: 'delta',
  'sampleMode_rate-per-sec': 'rate per second',
  patternNotConfirmed: 'Authoritative pattern state does not confirm {{change}}',
  patternRecoverFirst: 'Recover pattern persistence before submitting another change',
  patternDiscardedRecover: 'Queued pattern changes were discarded; recover pattern persistence',
  patternDiscardedReconcile: 'Queued pattern changes were discarded; reconcile pattern persistence',
  patternChange_start: 'pattern session start',
  patternChange_annotate: 'pattern annotation',
  patternChange_cancel: 'pattern session cancellation',
  patternChange_remove: 'pattern session removal',
  patternPersistence: 'Pattern persistence {{phase}}',
  successful: '{{name}} · {{mode}} · {{success}}/{{total}} successful',
  statusFilter: 'Status: {{value}}',
  sortBy: 'Sort: {{value}}',
  filterAll: 'all',
  filterUp: 'up',
  filterDown: 'down',
  sortIndex: 'index',
  sortName: 'name',
  sortSpeed: 'speed',
  ifIndex: 'index {{index}}',
  adminPill: 'ADMIN {{status}}',
  operPill: 'OPER {{status}}',
  adminUp: 'up',
  adminDown: 'down',
  unknownState: 'unknown',
  speedBps: '{{speed}} bps',
  speedUnknown: 'unknown · absolute bps remains available',
  hcCounters: 'HC counters',
  fallback32: '32-bit fallback',
  portSummary: 'admin {{admin}} · speed {{speed}} · {{counters}}',
  octets: 'octets',
  portTraffic: 'in {{in}} {{inUnit}} · out {{out}} {{outUnit}} · error rate {{errors}}',
  hideDetails: 'Hide details',
  details: 'Details',
  monitorGraph: 'Monitor & graph',
  received: '{{received}}/{{sent}} received · {{loss}}% loss',
  rtt: 'min/avg/max {{min}}/{{avg}}/{{max}} ms',
  idle: 'Idle',
  starting: 'Starting…',
  discoveryProgress: '{{completed}}/{{total}} · {{found}} found',
  communityN: 'Community #{{n}}',
  diffRows_zero: 'Aligned diff · {{count}} rows',
  diffRows_one: 'Aligned diff · {{count}} row',
  diffRows_two: 'Aligned diff · {{count}} rows',
  diffRows_few: 'Aligned diff · {{count}} rows',
  diffRows_many: 'Aligned diff · {{count}} rows',
  diffRows_other: 'Aligned diff · {{count}} rows',
  openSwitchSection: 'Open the Switch map section before using this command.',
  openCiscoSection: 'Open the Cisco snapshot section before using this command.',
  engineNotReady: 'The engine connection is not ready.',
  switchRunning: 'A switch map collection is already running.',
  noSwitchRunning: 'No switch map collection is running.',
  engineChangedCancel: 'The engine connection changed during cancellation.',
  switchCancelRequested: 'Switch map cancellation requested.',
  twoSwitchSnapshots: 'At least two switch map snapshots are required.',
  switchSelectionChangedCompare: 'The switch map selection changed before comparison completed.',
  switchExportNeeds: 'A saved switch map snapshot is required for export.',
  switchSelectionChangedExport: 'The switch map selection changed before export completed.',
  switchExportShared: 'Shared the latest switch map CSV export.',
  ciscoRunning: 'A Cisco snapshot is already running.',
  ciscoProbeRunning: 'A Cisco capability probe is already running.',
  probeFirst: 'Probe the selected Cisco target first.',
  notCisco: 'The selected target is not a Cisco Enterprise device.',
  noCisco: 'No Cisco snapshot is running.',
  ciscoCancelRequested: 'Cisco snapshot cancellation requested.',
  twoCisco: 'At least two Cisco snapshots are required.',
  ciscoSelectionChangedCompare: 'The Cisco snapshot selection changed before comparison completed.',
  ciscoCompared: 'Compared the latest two Cisco snapshots.',
  ciscoExportNeeds: 'A saved Cisco snapshot is required for export.',
  ciscoSelectionChangedExport: 'The Cisco snapshot selection changed before export completed.',
  ciscoExportShared: 'Shared the latest Cisco snapshot JSON export.',
  waitSwitchMount: 'Wait for the Switch map workflow to finish mounting.',
  openSwitchFirst: 'Open the Switch map section first.',
  switchHistoryLoading: 'Switch map snapshot history is still loading.',
  switchHistoryFailed: 'Switch map snapshot history could not be loaded.',
  waitCiscoMount: 'Wait for the Cisco snapshot workflow to finish mounting.',
  openCiscoFirst: 'Open the Cisco snapshot section first.',
  ciscoHistoryLoading: 'Cisco snapshot history is still loading.',
  ciscoHistoryFailed: 'Cisco snapshot history could not be loaded.',
  switchCompared_zero: 'Compared the latest switch map snapshots: {{count}} changed rows.',
  switchCompared_one: 'Compared the latest switch map snapshots: {{count}} changed row.',
  switchCompared_two: 'Compared the latest switch map snapshots: {{count}} changed rows.',
  switchCompared_few: 'Compared the latest switch map snapshots: {{count}} changed rows.',
  switchCompared_many: 'Compared the latest switch map snapshots: {{count}} changed rows.',
  switchCompared_other: 'Compared the latest switch map snapshots: {{count}} changed rows.',
  loadingSaved: 'Loading confirmed polls, watches, and charts…',
  savedTools: 'saved tools',
  savedConfirmed: 'Saved and confirmed by the engine',
  disposed: 'Tools collections controller was disposed',
  lostOwnership: 'Tools collection command lost engine ownership',
  disposedOrLost: 'Tools collections controller was disposed or lost ownership',
  updatingSaved: 'Updating {{name}}… · {{queued}} queued',
  noExpected: 'Remote authority does not contain the expected result of {{label}}',
  savedQueued_zero: '{{count}} saved changes queued',
  savedQueued_one: '{{count}} saved change queued',
  savedQueued_two: '{{count}} saved changes queued',
  savedQueued_few: '{{count}} saved changes queued',
  savedQueued_many: '{{count}} saved changes queued',
  savedQueued_other: '{{count}} saved changes queued',
  opCancelled: 'Operation cancelled',
  opGone: 'The resolver operation is no longer available',
  opTimeout: 'Operation timed out',
  opState: 'Operation {{state}}',
  ok: 'OK',
  invalidCidr: 'Invalid IPv4 CIDR: {{target}}',
  invalidRange: 'Invalid IPv4 range: {{target}}',
  emptyTarget: 'Invalid or empty IPv4 target: {{target}}',
  invalidAddress: 'Invalid IPv4 address: {{target}}',
  tooManyHosts: 'Discovery target has {{total}} hosts and exceeds the {{limit}} host limit',
  invalidReachTarget: 'Reachability target contains invalid characters',
};

export const toolScreensUiEs: ToolScreensUiMessages = {
  targetAdded: 'Destino agregado',
  showTools: 'Mostrar Herramientas: {{label}}',
  tools: 'Herramientas',
  startPattern: 'Iniciar trazado de patrón',
  annotateHistory: 'Anotar historial de patrones',
  selectSeriesFirst: 'Primero seleccioná al menos una serie.',
  patternRunning: 'Ya hay un trazado de patrón en curso.',
  patternNotReady: 'El estado de patrones no está listo para cambios.',
  stopPattern: 'Detener trazado de patrón',
  noPattern: 'No hay un trazado de patrón que se pueda detener.',
  stopPatternConfirm: '¿Detener el trazado de patrón?',
  sampleSelected: 'Muestrear ahora las series seleccionadas',
  selectPollSeries: 'Primero seleccioná al menos una serie de sondeo.',
  addGraphSeries: 'Agregar una serie al gráfico',
  resumeSeries: 'Reanudar series graficadas',
  pauseSeries: 'Pausar series graficadas',
  savedStateNotReady: 'El estado guardado de Herramientas no está listo para cambios.',
  exportPngCmd: 'Exportar gráfico como PNG',
  openGraphsFirst: 'Primero abrí Gráficos y graficá una serie.',
  exportCsvCmd: 'Exportar series graficadas como CSV',
  changeRange: 'Cambiar el intervalo del gráfico',
  saveSelectedChart: 'Guardar el gráfico seleccionado',
  saveChartNew: 'Guardar como gráfico nuevo',
  deleteSavedChart: 'Eliminar gráfico guardado',
  openSavedFirst: 'Primero abrí un gráfico guardado.',
  deleteSavedChartConfirm: '¿Eliminar el gráfico guardado?',
  startDiscovery: 'Iniciar descubrimiento',
  discoveryRunning: 'Ya hay un descubrimiento en curso.',
  credentialFirst: 'Primero elegí una credencial guardada o ingresá una comunidad.',
  startCompare: 'Iniciar comparación en vivo',
  compareRunning: 'Ya hay una comparación en vivo en curso.',
  twoAgentsFirst: 'Primero elegí dos agentes guardados.',
  loadInterfaces: 'Cargar tabla de interfaces',
  interfacesRunning: 'Ya hay una carga de interfaces en curso.',
  agentFirst: 'Primero elegí un agente guardado.',
  runSwitchMap: 'Ejecutar y guardar instantánea del mapa de switch',
  saveSwitchMap: 'Guardar instantánea del mapa de switch',
  compareSwitchMap: 'Comparar las últimas instantáneas del mapa de switch',
  exportSwitchMap: 'Exportar mapa de switch a CSV',
  focusSwitchMap: 'Enfocar el filtro del mapa de switch',
  cancelSwitchMap: 'Cancelar la recolección del mapa de switch',
  cancelSwitchMapConfirm: '¿Cancelar la recolección del mapa de switch?',
  probeCisco: 'Sondear capacidades de instantánea Cisco',
  runCisco: 'Ejecutar y guardar instantánea Cisco',
  compareCisco: 'Comparar el historial de instantáneas Cisco',
  exportCisco: 'Exportar la última instantánea Cisco',
  focusCisco: 'Enfocar el filtro de la instantánea Cisco',
  cancelCisco: 'Cancelar instantánea Cisco',
  cancelCiscoConfirm: '¿Cancelar la instantánea Cisco?',
  runReach: 'Ejecutar herramienta de alcance',
  reachRunning: 'Ya hay una operación de alcance en curso.',
  hostFirst: 'Primero ingresá un host o una dirección.',
  cancelDiscovery: 'Cancelar descubrimiento',
  noDiscovery: 'No hay ningún descubrimiento en curso.',
  cancelDiscoveryConfirm: '¿Cancelar el descubrimiento?',
  cancelCompare: 'Cancelar comparación en vivo',
  noCompare: 'No hay ninguna comparación en vivo en curso.',
  cancelCompareConfirm: '¿Cancelar la comparación en vivo?',
  cancelInterfaces: 'Cancelar carga de interfaces',
  noInterfaces: 'No hay ninguna carga de interfaces en curso.',
  cancelInterfacesConfirm: '¿Cancelar la carga de interfaces?',
  cancelReach: 'Cancelar herramienta de alcance',
  noReach: 'No hay ninguna operación de alcance en curso.',
  cancelReachConfirm: '¿Cancelar la operación de alcance?',
  dismiss: 'Descartar',
  savedToolsState: 'Estado guardado de herramientas',
  retry: 'Reintentar',
  acknowledge: 'Entendido',
  retryLoad: 'Reintentar carga',
  reconcile: 'Conciliar',
  addTarget: 'Agregar un destino SNMP',
  addTargetHint: 'Ingresá el destino SNMP, las credenciales y las opciones de seguridad v3.',
  saveAddTarget: 'Guardar y agregar destino',
  saveUseTarget: 'Guardar y usar destino',
  sectionGraphs: 'Gráficos',
  sectionWatches: 'Alertas',
  sectionDiscovery: 'Descubrimiento',
  sectionCompare: 'Comparar',
  sectionPorts: 'Puertos',
  sectionSwitchMap: 'Mapa de switch',
  sectionCisco: 'Instantánea Cisco',
  sectionReachability: 'Ping / traza',
  sectionExports: 'Exportaciones',
  chooseTool: 'Elegí una herramienta',
  graphsSummary: 'Historial de rendimiento',
  watchesSummary: 'Reglas que revisan valores sondeados',
  discoverySummary: 'Buscá agentes SNMP en una subred',
  compareSummary: 'Diferencias entre dos equipos',
  portsSummary: 'Estado de las interfaces de red',
  switchMapSummary: 'Equipos detrás de cada puerto',
  ciscoSummary: 'Estado de un equipo Cisco',
  reachabilitySummary: 'Conectividad y ruta hasta un host',
  exportsSummary: 'Archivos para sistemas de monitoreo',
  headerSubtitle:
    'SONDEOS · GRÁFICOS · ALERTAS · DESCUBRIMIENTO · DIFERENCIAS · PUERTOS · ALCANCE · EXPORTACIONES',
  newSeries: 'Nueva serie',
  patternTrace: 'Trazado de patrón',
  graphsNeedAgent:
    'Los gráficos consultan un agente SNMP guardado. Seleccioná el dispositivo que debe recibir este sondeo.',
  startGraph: 'Empezar un gráfico',
  stepWhere: '1. Elegí dónde sondear',
  stepSeries: '2. Configurá la serie',
  name: 'Nombre',
  numericOid: 'OID numérico',
  intervalMs: 'Intervalo (ms)',
  createSeries: 'Crear serie',
  choosePollTarget:
    'Elegí un destino de sondeo arriba para configurar el OID, el intervalo y el modo.',
  threshold: 'Umbral',
  derivedRate: 'Derivado/tasa',
  raw: 'Sin procesar',
  onBreach: 'Cuando se supera el umbral',
  onClear: 'Cuando se restablece el umbral',
  saveWatch: 'Guardar alerta',
  breach: 'SUPERADO',
  delete: 'Eliminar',
  addTargetFirst:
    'Agregá acá un destino SNMP guardado y seleccionalo para empezar a usar esta utilidad.',
  addTargetButton: 'Agregar destino',
  manageProfiles: 'Administrar perfiles',
  pollingLine: 'Sondeando: {{name}} — {{address}} · SNMP {{version}}',
  chartDefaultName: 'Gráfico {{time}}',
  watch: 'Alerta',
  noForwardTrap: 'El reenvío de traps no se admite como acción de transición de una alerta.',
  noForwardTrapAlt: 'Usá en su lugar una notificación o el envío por correo configurado.',
  watchStats: 'mín {{min}} · máx {{max}} · prom {{avg}}',
  lastChange: 'último cambio {{time}}',
  unknown: 'desconocido',
  operator: 'Operador',
  thresholdMode: 'Valor evaluado',
  sampleMode: 'Modo de muestreo',
  portsPickAgent: 'Elegí el agente SNMP guardado cuyas interfaces querés inspeccionar.',
  startPortView: 'Empezar una vista de puertos',
  stepPortTarget: '1. Elegí un destino para los puertos',
  stepInterfaceData: '2. Cargá los datos de interfaces',
  loading: 'Cargando…',
  loadIfTable: 'Cargar ifTable / ifXTable',
  cancel: 'Cancelar',
  portsPickAbove: 'Elegí arriba un destino para cargar su tabla de interfaces.',
  desktopReach: 'Alcance desde escritorio',
  hostOrAddress: 'Host o dirección',
  pingCount: 'Cantidad (1–20)',
  pingInterval: 'Intervalo ms (Unix)',
  reachDesktopHint:
    'La salida del comando del host de escritorio aparece abajo. El ping de Windows usa su intervalo fijo nativo.',
  reachMobileHint:
    'ICMP y traceroute requieren el host de escritorio; en el móvil se usa el descubrimiento SNMP.',
  running: 'Ejecutando…',
  run: 'Ejecutar',
  pingStats: 'Estadísticas de ping',
  subnetDiscovery: 'Descubrimiento de subredes SNMP',
  cidrRange: 'CIDR o rango inclusivo',
  adHoc: 'Comunidades v2c temporales (separadas por comas, nunca se emiten)',
  mobileLimit:
    'En el móvil el límite predeterminado es de 254 hosts, para cuidar la batería y la red local.',
  prePing: 'Ping ICMP previo (escritorio)',
  start: 'Iniciar',
  responded: 'Respondió',
  saveAgent: 'Guardar agente',
  saving: 'Guardando…',
  reenterCommunity: 'Volvé a ingresar la comunidad de descubrimiento antes de guardar.',
  compareNeeds: 'Comparar requiere dos agentes SNMP guardados. Elegí A y después B.',
  startComparison: 'Empezar una comparación',
  stepTwoTargets: '1. Elegí dos destinos de sondeo',
  stepLive: '2. Configurá la comparación en vivo',
  subtreeOid: 'OID del subárbol',
  comparing: 'Comparando…',
  compareWalks: 'Comparar recorridos en vivo',
  compareAbove: 'Elegí arriba dos destinos para comparar recorridos SNMP en vivo.',
  snapshotDiff: 'Diferencias entre instantáneas guardadas',
  compareSnapshots: 'Comparar instantáneas',
  offlineDiff: 'Comparación de snmpwalk sin conexión',
  walkA: 'Walk A (salida numérica -On)',
  walkB: 'Walk B (salida numérica -On)',
  parseDiff: 'Analizar y comparar',
  differencesOnly: 'Solo diferencias',
  stopping: 'DETENIENDO',
  runningUpper: 'EN CURSO',
  patternIntro:
    'Marcá solicitudes repetidas sobre el gráfico y superponé el tiempo de respuesta medido. Las pruebas activas usan una cadencia fija; el modo historial agrega marcadores sin enviar tráfico.',
  activeTest: 'Prueba activa',
  annotate: 'Anotar historial',
  cadenceMs: 'Cadencia (ms)',
  durationMs: 'Duración (ms)',
  startIso: 'Hora de inicio ISO',
  endIso: 'Hora de fin ISO',
  startPatternShort: 'Iniciar patrón',
  stoppingButton: 'Deteniendo…',
  stop: 'Detener',
  retryPatterns: 'Reintentar carga de patrones',
  reconcilePatterns: 'Conciliar estado de patrones',
  ackPatternError: 'Descartar error de patrones',
  markerColor: 'Color del marcador: {{color}}',
  patternsQueued_zero: '{{count}} cambios de patrones en cola',
  patternsQueued_one: '{{count}} cambio de patrón en cola',
  patternsQueued_two: '{{count}} cambios de patrones en cola',
  patternsQueued_few: '{{count}} cambios de patrones en cola',
  patternsQueued_many: '{{count}} cambios de patrones en cola',
  patternsQueued_other: '{{count}} cambios de patrones en cola',
  updatingPatterns: 'Actualizando {{name}}…',
  patterns: 'patrones',
  patternPhase_confirmed: 'guardado',
  patternPhase_queued: 'en cola',
  patternPhase_updating: 'actualizando',
  patternPhase_success: 'guardado',
  'patternPhase_error-reverted': 'rechazado y revertido',
  patternPhase_uncertain: 'incierto',
  patternPhase_conflict: 'conflicto',
  sampleMode_raw: 'sin procesar',
  sampleMode_delta: 'diferencia',
  'sampleMode_rate-per-sec': 'tasa por segundo',
  patternNotConfirmed: 'El estado confirmado de los patrones no refleja {{change}}',
  patternRecoverFirst: 'Recuperá la persistencia de patrones antes de enviar otro cambio',
  patternDiscardedRecover:
    'Se descartaron los cambios de patrones en cola; recuperá la persistencia',
  patternDiscardedReconcile:
    'Se descartaron los cambios de patrones en cola; reconciliá la persistencia',
  patternChange_start: 'el inicio de la sesión de patrones',
  patternChange_annotate: 'la anotación del patrón',
  patternChange_cancel: 'la cancelación de la sesión de patrones',
  patternChange_remove: 'la eliminación de la sesión de patrones',
  patternPersistence: 'Persistencia de patrones: {{phase}}',
  successful: '{{name}} · {{mode}} · {{success}}/{{total}} exitosos',
  statusFilter: 'Estado: {{value}}',
  sortBy: 'Orden: {{value}}',
  filterAll: 'todas',
  filterUp: 'activas',
  filterDown: 'caídas',
  sortIndex: 'índice',
  sortName: 'nombre',
  sortSpeed: 'velocidad',
  ifIndex: 'índice {{index}}',
  adminPill: 'ADMIN.: {{status}}',
  operPill: 'OPERATIVO: {{status}}',
  adminUp: 'activo',
  adminDown: 'caído',
  unknownState: 'desconocido',
  speedBps: '{{speed}} bit/s',
  speedUnknown: 'desconocida · los bps absolutos siguen disponibles',
  hcCounters: 'contadores HC',
  fallback32: 'respaldo de 32 bits',
  portSummary: 'administración: {{admin}} · velocidad {{speed}} · {{counters}}',
  octets: 'octetos',
  portTraffic:
    'entrada {{in}} {{inUnit}} · salida {{out}} {{outUnit}} · tasa de errores {{errors}}',
  hideDetails: 'Ocultar detalles',
  details: 'Detalles',
  monitorGraph: 'Monitorear y graficar',
  received: '{{received}}/{{sent}} recibidos · {{loss}}% de pérdida',
  rtt: 'mín/prom/máx {{min}}/{{avg}}/{{max}} ms',
  idle: 'Inactivo',
  starting: 'Iniciando…',
  discoveryProgress: '{{completed}}/{{total}} · {{found}} encontrados',
  communityN: 'Comunidad n.º {{n}}',
  diffRows_zero: 'Diferencias alineadas · {{count}} filas',
  diffRows_one: 'Diferencias alineadas · {{count}} fila',
  diffRows_two: 'Diferencias alineadas · {{count}} filas',
  diffRows_few: 'Diferencias alineadas · {{count}} filas',
  diffRows_many: 'Diferencias alineadas · {{count}} filas',
  diffRows_other: 'Diferencias alineadas · {{count}} filas',
  openSwitchSection: 'Abrí la sección Mapa de switch antes de usar este comando.',
  openCiscoSection: 'Abrí la sección Instantánea Cisco antes de usar este comando.',
  engineNotReady: 'La conexión con el motor no está lista.',
  switchRunning: 'Ya hay una recolección del mapa de switch en curso.',
  noSwitchRunning: 'No hay ninguna recolección del mapa de switch en curso.',
  engineChangedCancel: 'La conexión con el motor cambió durante la cancelación.',
  switchCancelRequested: 'Se solicitó cancelar el mapa de switch.',
  twoSwitchSnapshots: 'Se necesitan al menos dos instantáneas del mapa de switch.',
  switchSelectionChangedCompare:
    'La selección del mapa de switch cambió antes de terminar la comparación.',
  switchExportNeeds: 'Se necesita una instantánea guardada del mapa de switch para exportar.',
  switchSelectionChangedExport:
    'La selección del mapa de switch cambió antes de terminar la exportación.',
  switchExportShared: 'Se compartió la última exportación CSV del mapa de switch.',
  ciscoRunning: 'Ya hay una instantánea Cisco en curso.',
  ciscoProbeRunning: 'Ya hay un sondeo de capacidades Cisco en curso.',
  probeFirst: 'Primero sondeá el destino Cisco seleccionado.',
  notCisco: 'El destino seleccionado no es un dispositivo Cisco Enterprise.',
  noCisco: 'No hay ninguna instantánea Cisco en curso.',
  ciscoCancelRequested: 'Se solicitó cancelar la instantánea Cisco.',
  twoCisco: 'Se necesitan al menos dos instantáneas Cisco.',
  ciscoSelectionChangedCompare:
    'La selección de la instantánea Cisco cambió antes de terminar la comparación.',
  ciscoCompared: 'Se compararon las dos últimas instantáneas Cisco.',
  ciscoExportNeeds: 'Se necesita una instantánea Cisco guardada para exportar.',
  ciscoSelectionChangedExport:
    'La selección de la instantánea Cisco cambió antes de terminar la exportación.',
  ciscoExportShared: 'Se compartió la última exportación JSON de la instantánea Cisco.',
  waitSwitchMount: 'Esperá a que termine de cargarse el flujo del mapa de switch.',
  openSwitchFirst: 'Primero abrí la sección Mapa de switch.',
  switchHistoryLoading: 'El historial de instantáneas del mapa de switch todavía se está cargando.',
  switchHistoryFailed: 'No se pudo cargar el historial de instantáneas del mapa de switch.',
  waitCiscoMount: 'Esperá a que termine de cargarse el flujo de instantáneas Cisco.',
  openCiscoFirst: 'Primero abrí la sección Instantánea Cisco.',
  ciscoHistoryLoading: 'El historial de instantáneas Cisco todavía se está cargando.',
  ciscoHistoryFailed: 'No se pudo cargar el historial de instantáneas Cisco.',
  switchCompared_zero:
    'Se compararon las últimas instantáneas del mapa de switch: {{count}} filas modificadas.',
  switchCompared_one:
    'Se compararon las últimas instantáneas del mapa de switch: {{count}} fila modificada.',
  switchCompared_two:
    'Se compararon las últimas instantáneas del mapa de switch: {{count}} filas modificadas.',
  switchCompared_few:
    'Se compararon las últimas instantáneas del mapa de switch: {{count}} filas modificadas.',
  switchCompared_many:
    'Se compararon las últimas instantáneas del mapa de switch: {{count}} filas modificadas.',
  switchCompared_other:
    'Se compararon las últimas instantáneas del mapa de switch: {{count}} filas modificadas.',
  loadingSaved: 'Cargando los sondeos, alertas y gráficos confirmados…',
  savedTools: 'herramientas guardadas',
  savedConfirmed: 'Guardado y confirmado por el motor',
  disposed: 'El controlador de colecciones de Herramientas fue descartado',
  lostOwnership: 'El comando de colección perdió el control del motor',
  disposedOrLost:
    'El controlador de colecciones de Herramientas fue descartado o perdió el control',
  updatingSaved: 'Actualizando {{name}}… · {{queued}} en cola',
  noExpected: 'El sistema remoto no contiene el resultado esperado de {{label}}',
  savedQueued_zero: '{{count}} cambios guardados en cola',
  savedQueued_one: '{{count}} cambio guardado en cola',
  savedQueued_two: '{{count}} cambios guardados en cola',
  savedQueued_few: '{{count}} cambios guardados en cola',
  savedQueued_many: '{{count}} cambios guardados en cola',
  savedQueued_other: '{{count}} cambios guardados en cola',
  opCancelled: 'Operación cancelada',
  opGone: 'La operación del resolvedor ya no está disponible',
  opTimeout: 'La operación agotó el tiempo de espera',
  opState: 'Operación: {{state}}',
  ok: 'BIEN',
  invalidCidr: 'CIDR IPv4 no válido: {{target}}',
  invalidRange: 'Rango IPv4 no válido: {{target}}',
  emptyTarget: 'Destino IPv4 no válido o vacío: {{target}}',
  invalidAddress: 'Dirección IPv4 no válida: {{target}}',
  tooManyHosts:
    'El destino de descubrimiento tiene {{total}} hosts y supera el límite de {{limit}}.',
  invalidReachTarget: 'El host o la dirección contiene caracteres no válidos.',
};

export const toolScreensUiPt: ToolScreensUiMessages = {
  targetAdded: 'Destino adicionado',
  showTools: 'Mostrar Ferramentas: {{label}}',
  tools: 'Ferramentas',
  startPattern: 'Iniciar rastreamento de padrão',
  annotateHistory: 'Anotar histórico de padrões',
  selectSeriesFirst: 'Primeiro selecione pelo menos uma série.',
  patternRunning: 'Já há um rastreamento de padrão em execução.',
  patternNotReady: 'O estado de padrões não está pronto para alterações.',
  stopPattern: 'Parar rastreamento de padrão',
  noPattern: 'Não há rastreamento de padrão que possa ser parado.',
  stopPatternConfirm: 'Parar o rastreamento de padrão?',
  sampleSelected: 'Coletar agora as séries selecionadas',
  selectPollSeries: 'Primeiro selecione pelo menos uma série de coleta.',
  addGraphSeries: 'Adicionar uma série ao gráfico',
  resumeSeries: 'Retomar séries do gráfico',
  pauseSeries: 'Pausar séries do gráfico',
  savedStateNotReady: 'O estado salvo de Ferramentas não está pronto para alterações.',
  exportPngCmd: 'Exportar gráfico como PNG',
  openGraphsFirst: 'Primeiro abra Gráficos e plote uma série.',
  exportCsvCmd: 'Exportar séries do gráfico como CSV',
  changeRange: 'Alterar o intervalo do gráfico',
  saveSelectedChart: 'Salvar o gráfico selecionado',
  saveChartNew: 'Salvar como novo gráfico',
  deleteSavedChart: 'Excluir gráfico salvo',
  openSavedFirst: 'Primeiro abra um gráfico salvo.',
  deleteSavedChartConfirm: 'Excluir o gráfico salvo?',
  startDiscovery: 'Iniciar descoberta',
  discoveryRunning: 'Já há uma descoberta em execução.',
  credentialFirst: 'Primeiro escolha uma credencial salva ou digite uma comunidade.',
  startCompare: 'Iniciar comparação ao vivo',
  compareRunning: 'Já há uma comparação ao vivo em execução.',
  twoAgentsFirst: 'Primeiro escolha dois agentes salvos.',
  loadInterfaces: 'Carregar tabela de interfaces',
  interfacesRunning: 'Já há um carregamento de interfaces em execução.',
  agentFirst: 'Primeiro escolha um agente salvo.',
  runSwitchMap: 'Executar e salvar snapshot do mapa do switch',
  saveSwitchMap: 'Salvar snapshot do mapa do switch',
  compareSwitchMap: 'Comparar os últimos snapshots do mapa do switch',
  exportSwitchMap: 'Exportar mapa do switch em CSV',
  focusSwitchMap: 'Focar o filtro do mapa do switch',
  cancelSwitchMap: 'Cancelar a coleta do mapa do switch',
  cancelSwitchMapConfirm: 'Cancelar a coleta do mapa do switch?',
  probeCisco: 'Verificar recursos de snapshot Cisco',
  runCisco: 'Executar e salvar snapshot Cisco',
  compareCisco: 'Comparar o histórico de snapshots Cisco',
  exportCisco: 'Exportar o último snapshot Cisco',
  focusCisco: 'Focar o filtro do snapshot Cisco',
  cancelCisco: 'Cancelar snapshot Cisco',
  cancelCiscoConfirm: 'Cancelar o snapshot Cisco?',
  runReach: 'Executar ferramenta de alcance',
  reachRunning: 'Já há uma operação de alcance em execução.',
  hostFirst: 'Primeiro digite um host ou endereço.',
  cancelDiscovery: 'Cancelar descoberta',
  noDiscovery: 'Não há descoberta em execução.',
  cancelDiscoveryConfirm: 'Cancelar a descoberta?',
  cancelCompare: 'Cancelar comparação ao vivo',
  noCompare: 'Não há comparação ao vivo em execução.',
  cancelCompareConfirm: 'Cancelar a comparação ao vivo?',
  cancelInterfaces: 'Cancelar carregamento de interfaces',
  noInterfaces: 'Não há carregamento de interfaces em execução.',
  cancelInterfacesConfirm: 'Cancelar o carregamento de interfaces?',
  cancelReach: 'Cancelar ferramenta de alcance',
  noReach: 'Não há operação de alcance em execução.',
  cancelReachConfirm: 'Cancelar a operação de alcance?',
  dismiss: 'Dispensar',
  savedToolsState: 'Estado salvo das ferramentas',
  retry: 'Tentar novamente',
  acknowledge: 'Ciente',
  retryLoad: 'Tentar carregar novamente',
  reconcile: 'Reconciliar',
  addTarget: 'Adicionar um destino SNMP',
  addTargetHint: 'Informe o destino SNMP, as credenciais e as opções de segurança v3.',
  saveAddTarget: 'Salvar e adicionar destino',
  saveUseTarget: 'Salvar e usar destino',
  sectionGraphs: 'Gráficos',
  sectionWatches: 'Alertas',
  sectionDiscovery: 'Descoberta',
  sectionCompare: 'Comparar',
  sectionPorts: 'Portas',
  sectionSwitchMap: 'Mapa do switch',
  sectionCisco: 'Snapshot Cisco',
  sectionReachability: 'Ping / rota',
  sectionExports: 'Exportações',
  chooseTool: 'Escolha uma ferramenta',
  graphsSummary: 'Histórico de desempenho',
  watchesSummary: 'Regras que verificam valores coletados',
  discoverySummary: 'Encontre agentes SNMP em uma sub-rede',
  compareSummary: 'Diferenças entre dois equipamentos',
  portsSummary: 'Estado das interfaces de rede',
  switchMapSummary: 'Equipamentos em cada porta do switch',
  ciscoSummary: 'Estado de um equipamento Cisco',
  reachabilitySummary: 'Conectividade e rota até um host',
  exportsSummary: 'Arquivos para sistemas de monitoramento',
  headerSubtitle:
    'COLETAS · GRÁFICOS · ALERTAS · DESCOBERTA · DIFERENÇAS · PORTAS · ALCANCE · EXPORTAÇÕES',
  newSeries: 'Nova série',
  patternTrace: 'Rastreamento de padrão',
  graphsNeedAgent:
    'Os gráficos consultam um agente SNMP salvo. Selecione o dispositivo que deve receber esta coleta.',
  startGraph: 'Começar um gráfico',
  stepWhere: '1. Escolha onde coletar',
  stepSeries: '2. Configure a série',
  name: 'Nome',
  numericOid: 'OID numérico',
  intervalMs: 'Intervalo (ms)',
  createSeries: 'Criar série',
  choosePollTarget:
    'Escolha um destino de coleta acima para configurar o OID, o intervalo e o modo.',
  threshold: 'Limite',
  derivedRate: 'Derivado/taxa',
  raw: 'Bruto',
  onBreach: 'Quando o limite é ultrapassado',
  onClear: 'Quando o limite é restabelecido',
  saveWatch: 'Salvar alerta',
  breach: 'VIOLADO',
  delete: 'Excluir',
  addTargetFirst:
    'Adicione aqui um destino SNMP salvo e selecione-o para começar a usar este utilitário.',
  addTargetButton: 'Adicionar destino',
  manageProfiles: 'Gerenciar perfis',
  pollingLine: 'Coletando: {{name}} — {{address}} · SNMP {{version}}',
  chartDefaultName: 'Gráfico {{time}}',
  watch: 'Alerta',
  noForwardTrap: 'O encaminhamento de traps não é aceito como ação de transição de um alerta.',
  noForwardTrapAlt: 'Use uma notificação ou o envio de e-mail configurado.',
  watchStats: 'mín {{min}} · máx {{max}} · méd {{avg}}',
  lastChange: 'última alteração {{time}}',
  unknown: 'desconhecido',
  operator: 'Operador',
  thresholdMode: 'Valor avaliado',
  sampleMode: 'Modo de amostragem',
  portsPickAgent: 'Escolha o agente SNMP salvo cujas interfaces deseja inspecionar.',
  startPortView: 'Começar uma visão de portas',
  stepPortTarget: '1. Escolha um destino para as portas',
  stepInterfaceData: '2. Carregue os dados das interfaces',
  loading: 'Carregando…',
  loadIfTable: 'Carregar ifTable / ifXTable',
  cancel: 'Cancelar',
  portsPickAbove: 'Escolha um destino acima para carregar a tabela de interfaces.',
  desktopReach: 'Alcance pelo desktop',
  hostOrAddress: 'Host ou endereço',
  pingCount: 'Quantidade (1–20)',
  pingInterval: 'Intervalo ms (Unix)',
  reachDesktopHint:
    'A saída do comando do host desktop aparece abaixo. O ping do Windows usa o intervalo fixo nativo.',
  reachMobileHint: 'ICMP e traceroute exigem o host desktop; no celular use a descoberta SNMP.',
  running: 'Executando…',
  run: 'Executar',
  pingStats: 'Estatísticas de ping',
  subnetDiscovery: 'Descoberta de sub-redes SNMP',
  cidrRange: 'CIDR ou intervalo inclusivo',
  adHoc: 'Comunidades v2c temporárias (separadas por vírgulas, nunca emitidas)',
  mobileLimit: 'No celular o limite padrão é de 254 hosts, para poupar bateria e a rede local.',
  prePing: 'Ping ICMP prévio (desktop)',
  start: 'Iniciar',
  responded: 'Respondeu',
  saveAgent: 'Salvar agente',
  saving: 'Salvando…',
  reenterCommunity: 'Digite novamente a comunidade de descoberta antes de salvar.',
  compareNeeds: 'A comparação precisa de dois agentes SNMP salvos. Escolha A e depois B.',
  startComparison: 'Começar uma comparação',
  stepTwoTargets: '1. Escolha dois destinos de coleta',
  stepLive: '2. Configure a comparação ao vivo',
  subtreeOid: 'OID da subárvore',
  comparing: 'Comparando…',
  compareWalks: 'Comparar walks ao vivo',
  compareAbove: 'Escolha dois destinos acima para comparar walks SNMP ao vivo.',
  snapshotDiff: 'Diferenças entre snapshots salvos',
  compareSnapshots: 'Comparar snapshots',
  offlineDiff: 'Comparação de snmpwalk offline',
  walkA: 'Walk A (saída numérica -On)',
  walkB: 'Walk B (saída numérica -On)',
  parseDiff: 'Analisar e comparar',
  differencesOnly: 'Somente diferenças',
  stopping: 'PARANDO',
  runningUpper: 'EM EXECUÇÃO',
  patternIntro:
    'Marque requisições repetidas no gráfico e sobreponha o tempo de resposta medido. Testes ativos usam cadência fixa; o modo histórico adiciona marcadores sem enviar tráfego.',
  activeTest: 'Teste ativo',
  annotate: 'Anotar histórico',
  cadenceMs: 'Cadência (ms)',
  durationMs: 'Duração (ms)',
  startIso: 'Horário inicial ISO',
  endIso: 'Horário final ISO',
  startPatternShort: 'Iniciar padrão',
  stoppingButton: 'Parando…',
  stop: 'Parar',
  retryPatterns: 'Tentar carregar padrões novamente',
  reconcilePatterns: 'Reconciliar estado dos padrões',
  ackPatternError: 'Reconhecer erro de padrões',
  markerColor: 'Cor do marcador: {{color}}',
  patternsQueued_zero: '{{count}} alterações de padrões na fila',
  patternsQueued_one: '{{count}} alteração de padrão na fila',
  patternsQueued_two: '{{count}} alterações de padrões na fila',
  patternsQueued_few: '{{count}} alterações de padrões na fila',
  patternsQueued_many: '{{count}} alterações de padrões na fila',
  patternsQueued_other: '{{count}} alterações de padrões na fila',
  updatingPatterns: 'Atualizando {{name}}…',
  patterns: 'padrões',
  patternPhase_confirmed: 'salvo',
  patternPhase_queued: 'na fila',
  patternPhase_updating: 'atualizando',
  patternPhase_success: 'salvo',
  'patternPhase_error-reverted': 'rejeitado e revertido',
  patternPhase_uncertain: 'incerto',
  patternPhase_conflict: 'conflito',
  sampleMode_raw: 'bruto',
  sampleMode_delta: 'diferença',
  'sampleMode_rate-per-sec': 'taxa por segundo',
  patternNotConfirmed: 'O estado confirmado dos padrões não reflete {{change}}',
  patternRecoverFirst: 'Recupere a persistência dos padrões antes de enviar outra alteração',
  patternDiscardedRecover:
    'As alterações de padrões na fila foram descartadas; recupere a persistência',
  patternDiscardedReconcile:
    'As alterações de padrões na fila foram descartadas; reconcilie a persistência',
  patternChange_start: 'o início da sessão de padrões',
  patternChange_annotate: 'a anotação do padrão',
  patternChange_cancel: 'o cancelamento da sessão de padrões',
  patternChange_remove: 'a remoção da sessão de padrões',
  patternPersistence: 'Persistência de padrões: {{phase}}',
  successful: '{{name}} · {{mode}} · {{success}}/{{total}} com sucesso',
  statusFilter: 'Situação: {{value}}',
  sortBy: 'Ordenar: {{value}}',
  filterAll: 'todas',
  filterUp: 'ativas',
  filterDown: 'inativas',
  sortIndex: 'índice',
  sortName: 'nome',
  sortSpeed: 'velocidade',
  ifIndex: 'índice {{index}}',
  adminPill: 'ADMIN.: {{status}}',
  operPill: 'OPERAÇÃO: {{status}}',
  adminUp: 'ativo',
  adminDown: 'inativo',
  unknownState: 'desconhecido',
  speedBps: '{{speed}} bit/s',
  speedUnknown: 'desconhecida · os bps absolutos continuam disponíveis',
  hcCounters: 'contadores HC',
  fallback32: 'alternativa de 32 bits',
  portSummary: 'administração: {{admin}} · velocidade {{speed}} · {{counters}}',
  octets: 'octetos',
  portTraffic: 'entrada {{in}} {{inUnit}} · saída {{out}} {{outUnit}} · taxa de erros {{errors}}',
  hideDetails: 'Ocultar detalhes',
  details: 'Detalhes',
  monitorGraph: 'Monitorar e criar gráfico',
  received: '{{received}}/{{sent}} recebidos · {{loss}}% de perda',
  rtt: 'mín/méd/máx {{min}}/{{avg}}/{{max}} ms',
  idle: 'Ocioso',
  starting: 'Iniciando…',
  discoveryProgress: '{{completed}}/{{total}} · {{found}} encontrados',
  communityN: 'Comunidade nº {{n}}',
  diffRows_zero: 'Diferenças alinhadas · {{count}} linhas',
  diffRows_one: 'Diferenças alinhadas · {{count}} linha',
  diffRows_two: 'Diferenças alinhadas · {{count}} linhas',
  diffRows_few: 'Diferenças alinhadas · {{count}} linhas',
  diffRows_many: 'Diferenças alinhadas · {{count}} linhas',
  diffRows_other: 'Diferenças alinhadas · {{count}} linhas',
  openSwitchSection: 'Abra a seção Mapa do switch antes de usar este comando.',
  openCiscoSection: 'Abra a seção Snapshot Cisco antes de usar este comando.',
  engineNotReady: 'A conexão com o mecanismo não está pronta.',
  switchRunning: 'Já há uma coleta do mapa do switch em execução.',
  noSwitchRunning: 'Não há coleta do mapa do switch em execução.',
  engineChangedCancel: 'A conexão com o mecanismo mudou durante o cancelamento.',
  switchCancelRequested: 'Cancelamento do mapa do switch solicitado.',
  twoSwitchSnapshots: 'São necessários pelo menos dois snapshots do mapa do switch.',
  switchSelectionChangedCompare: 'A seleção do mapa do switch mudou antes do fim da comparação.',
  switchExportNeeds: 'É necessário um snapshot salvo do mapa do switch para exportar.',
  switchSelectionChangedExport: 'A seleção do mapa do switch mudou antes do fim da exportação.',
  switchExportShared: 'A última exportação CSV do mapa do switch foi compartilhada.',
  ciscoRunning: 'Já há um snapshot Cisco em execução.',
  ciscoProbeRunning: 'Já há uma verificação de recursos Cisco em execução.',
  probeFirst: 'Primeiro verifique o destino Cisco selecionado.',
  notCisco: 'O destino selecionado não é um dispositivo Cisco Enterprise.',
  noCisco: 'Não há snapshot Cisco em execução.',
  ciscoCancelRequested: 'Cancelamento do snapshot Cisco solicitado.',
  twoCisco: 'São necessários pelo menos dois snapshots Cisco.',
  ciscoSelectionChangedCompare: 'A seleção do snapshot Cisco mudou antes do fim da comparação.',
  ciscoCompared: 'Os dois últimos snapshots Cisco foram comparados.',
  ciscoExportNeeds: 'É necessário um snapshot Cisco salvo para exportar.',
  ciscoSelectionChangedExport: 'A seleção do snapshot Cisco mudou antes do fim da exportação.',
  ciscoExportShared: 'A última exportação JSON do snapshot Cisco foi compartilhada.',
  waitSwitchMount: 'Aguarde o fluxo do mapa do switch terminar de carregar.',
  openSwitchFirst: 'Primeiro abra a seção Mapa do switch.',
  switchHistoryLoading: 'O histórico de snapshots do mapa do switch ainda está carregando.',
  switchHistoryFailed: 'Não foi possível carregar o histórico de snapshots do mapa do switch.',
  waitCiscoMount: 'Aguarde o fluxo de snapshots Cisco terminar de carregar.',
  openCiscoFirst: 'Primeiro abra a seção Snapshot Cisco.',
  ciscoHistoryLoading: 'O histórico de snapshots Cisco ainda está carregando.',
  ciscoHistoryFailed: 'Não foi possível carregar o histórico de snapshots Cisco.',
  switchCompared_zero:
    'Últimos snapshots do mapa do switch comparados: {{count}} linhas alteradas.',
  switchCompared_one: 'Últimos snapshots do mapa do switch comparados: {{count}} linha alterada.',
  switchCompared_two: 'Últimos snapshots do mapa do switch comparados: {{count}} linhas alteradas.',
  switchCompared_few: 'Últimos snapshots do mapa do switch comparados: {{count}} linhas alteradas.',
  switchCompared_many:
    'Últimos snapshots do mapa do switch comparados: {{count}} linhas alteradas.',
  switchCompared_other:
    'Últimos snapshots do mapa do switch comparados: {{count}} linhas alteradas.',
  loadingSaved: 'Carregando coletas, alertas e gráficos confirmados…',
  savedTools: 'ferramentas salvas',
  savedConfirmed: 'Salvo e confirmado pelo mecanismo',
  disposed: 'O controlador de coleções de Ferramentas foi descartado',
  lostOwnership: 'O comando de coleção perdeu o controle do mecanismo',
  disposedOrLost: 'O controlador de coleções de Ferramentas foi descartado ou perdeu o controle',
  updatingSaved: 'Atualizando {{name}}… · {{queued}} na fila',
  noExpected: 'O sistema remoto não contém o resultado esperado de {{label}}',
  savedQueued_zero: '{{count}} alterações salvas na fila',
  savedQueued_one: '{{count}} alteração salva na fila',
  savedQueued_two: '{{count}} alterações salvas na fila',
  savedQueued_few: '{{count}} alterações salvas na fila',
  savedQueued_many: '{{count}} alterações salvas na fila',
  savedQueued_other: '{{count}} alterações salvas na fila',
  opCancelled: 'Operação cancelada',
  opGone: 'A operação do resolvedor não está mais disponível',
  opTimeout: 'A operação excedeu o tempo limite',
  opState: 'Operação: {{state}}',
  ok: 'NORMAL',
  invalidCidr: 'CIDR IPv4 inválido: {{target}}',
  invalidRange: 'Intervalo IPv4 inválido: {{target}}',
  emptyTarget: 'Destino IPv4 inválido ou vazio: {{target}}',
  invalidAddress: 'Endereço IPv4 inválido: {{target}}',
  tooManyHosts: 'O destino da descoberta tem {{total}} hosts e excede o limite de {{limit}}.',
  invalidReachTarget: 'O host ou endereço contém caracteres inválidos.',
};

export const toolScreensUiFr: ToolScreensUiMessages = {
  targetAdded: 'Cible ajoutée',
  showTools: 'Afficher Outils : {{label}}',
  tools: 'Outils',
  startPattern: 'Démarrer le tracé de motif',
  annotateHistory: 'Annoter l’historique des motifs',
  selectSeriesFirst: 'Sélectionnez d’abord au moins une série.',
  patternRunning: 'Un tracé de motif est déjà en cours.',
  patternNotReady: 'L’état des motifs n’est pas prêt pour les modifications.',
  stopPattern: 'Arrêter le tracé de motif',
  noPattern: 'Aucun tracé de motif à arrêter.',
  stopPatternConfirm: 'Arrêter le tracé de motif ?',
  sampleSelected: 'Échantillonner les séries sélectionnées',
  selectPollSeries: 'Sélectionnez d’abord au moins une série d’interrogation.',
  addGraphSeries: 'Ajouter une série au graphique',
  resumeSeries: 'Reprendre les séries tracées',
  pauseSeries: 'Suspendre les séries tracées',
  savedStateNotReady: 'L’état enregistré des Outils n’est pas prêt pour les modifications.',
  exportPngCmd: 'Exporter le graphique en PNG',
  openGraphsFirst: 'Ouvrez d’abord Graphiques et tracez une série.',
  exportCsvCmd: 'Exporter les séries tracées en CSV',
  changeRange: 'Changer la période du graphique',
  saveSelectedChart: 'Enregistrer le graphique sélectionné',
  saveChartNew: 'Enregistrer comme nouveau graphique',
  deleteSavedChart: 'Supprimer le graphique enregistré',
  openSavedFirst: 'Ouvrez d’abord un graphique enregistré.',
  deleteSavedChartConfirm: 'Supprimer le graphique enregistré ?',
  startDiscovery: 'Démarrer la découverte',
  discoveryRunning: 'Une découverte est déjà en cours.',
  credentialFirst: 'Choisissez d’abord un identifiant enregistré ou saisissez une communauté.',
  startCompare: 'Démarrer la comparaison en direct',
  compareRunning: 'Une comparaison en direct est déjà en cours.',
  twoAgentsFirst: 'Choisissez d’abord deux agents enregistrés.',
  loadInterfaces: 'Charger la table des interfaces',
  interfacesRunning: 'Un chargement des interfaces est déjà en cours.',
  agentFirst: 'Choisissez d’abord un agent enregistré.',
  runSwitchMap: 'Exécuter et enregistrer l’instantané de la carte du commutateur',
  saveSwitchMap: 'Enregistrer l’instantané de la carte du commutateur',
  compareSwitchMap: 'Comparer les derniers instantanés de la carte du commutateur',
  exportSwitchMap: 'Exporter la carte du commutateur en CSV',
  focusSwitchMap: 'Activer le filtre de la carte du commutateur',
  cancelSwitchMap: 'Annuler la collecte de la carte du commutateur',
  cancelSwitchMapConfirm: 'Annuler la collecte de la carte du commutateur ?',
  probeCisco: 'Sonder les capacités d’instantané Cisco',
  runCisco: 'Exécuter et enregistrer l’instantané Cisco',
  compareCisco: 'Comparer l’historique des instantanés Cisco',
  exportCisco: 'Exporter le dernier instantané Cisco',
  focusCisco: 'Activer le filtre de l’instantané Cisco',
  cancelCisco: 'Annuler l’instantané Cisco',
  cancelCiscoConfirm: 'Annuler l’instantané Cisco ?',
  runReach: 'Lancer l’outil d’accessibilité',
  reachRunning: 'Une opération d’accessibilité est déjà en cours.',
  hostFirst: 'Saisissez d’abord un hôte ou une adresse.',
  cancelDiscovery: 'Annuler la découverte',
  noDiscovery: 'Aucune découverte en cours.',
  cancelDiscoveryConfirm: 'Annuler la découverte ?',
  cancelCompare: 'Annuler la comparaison en direct',
  noCompare: 'Aucune comparaison en direct en cours.',
  cancelCompareConfirm: 'Annuler la comparaison en direct ?',
  cancelInterfaces: 'Annuler le chargement des interfaces',
  noInterfaces: 'Aucun chargement des interfaces en cours.',
  cancelInterfacesConfirm: 'Annuler le chargement des interfaces ?',
  cancelReach: 'Annuler l’outil d’accessibilité',
  noReach: 'Aucune opération d’accessibilité en cours.',
  cancelReachConfirm: 'Annuler l’opération d’accessibilité ?',
  dismiss: 'Ignorer',
  savedToolsState: 'État enregistré des outils',
  retry: 'Réessayer',
  acknowledge: 'Compris',
  retryLoad: 'Réessayer le chargement',
  reconcile: 'Réconcilier',
  addTarget: 'Ajouter une cible SNMP',
  addTargetHint:
    'Saisissez la cible SNMP, les identifiants et les paramètres de sécurité v3 facultatifs.',
  saveAddTarget: 'Enregistrer et ajouter la cible',
  saveUseTarget: 'Enregistrer et utiliser la cible',
  sectionGraphs: 'Graphiques',
  sectionWatches: 'Surveillances',
  sectionDiscovery: 'Découverte',
  sectionCompare: 'Comparer',
  sectionPorts: 'Ports',
  sectionSwitchMap: 'Carte du commutateur',
  sectionCisco: 'Instantané Cisco',
  sectionReachability: 'Ping / trace',
  sectionExports: 'Exportations',
  chooseTool: 'Choisir un outil',
  graphsSummary: 'Historique des performances',
  watchesSummary: 'Règles sur les valeurs relevées',
  discoverySummary: 'Trouver les agents SNMP d’un sous-réseau',
  compareSummary: 'Différences entre deux équipements',
  portsSummary: 'État des interfaces réseau',
  switchMapSummary: 'Équipements derrière chaque port',
  ciscoSummary: 'État d’un équipement Cisco',
  reachabilitySummary: 'Connectivité et route vers un hôte',
  exportsSummary: 'Fichiers pour les outils de supervision',
  headerSubtitle:
    'INTERROGATIONS · GRAPHIQUES · SURVEILLANCES · DÉCOUVERTE · DIFFÉRENCES · PORTS · ACCESSIBILITÉ · EXPORTATIONS',
  newSeries: 'Nouvelle série',
  patternTrace: 'Tracé de motif',
  graphsNeedAgent:
    'Les graphiques interrogent un agent SNMP enregistré. Sélectionnez l’appareil qui doit recevoir cette interrogation.',
  startGraph: 'Créer un graphique',
  stepWhere: '1. Choisissez où interroger',
  stepSeries: '2. Configurez la série',
  name: 'Nom',
  numericOid: 'OID numérique',
  intervalMs: 'Intervalle (ms)',
  createSeries: 'Créer la série',
  choosePollTarget:
    'Choisissez une cible d’interrogation ci-dessus pour configurer l’OID, l’intervalle et le mode.',
  threshold: 'Seuil',
  derivedRate: 'Dérivé/débit',
  raw: 'Brut',
  onBreach: 'Quand le seuil est franchi',
  onClear: 'Quand le seuil est rétabli',
  saveWatch: 'Enregistrer la surveillance',
  breach: 'DÉPASSÉ',
  delete: 'Supprimer',
  addTargetFirst:
    'Ajoutez ici une cible SNMP enregistrée, puis sélectionnez-la pour utiliser cet outil.',
  addTargetButton: 'Ajouter une cible',
  manageProfiles: 'Gérer les profils',
  pollingLine: 'Interrogation : {{name}} — {{address}} · SNMP {{version}}',
  chartDefaultName: 'Graphique {{time}}',
  watch: 'Surveillance',
  noForwardTrap:
    'Le transfert de traps n’est pas pris en charge comme action de transition d’une surveillance.',
  noForwardTrapAlt: 'Utilisez plutôt une notification ou l’envoi d’e-mail configuré.',
  watchStats: 'min {{min}} · max {{max}} · moy {{avg}}',
  lastChange: 'dernier changement {{time}}',
  unknown: 'inconnu',
  operator: 'Opérateur',
  thresholdMode: 'Valeur évaluée',
  sampleMode: 'Mode d’échantillonnage',
  portsPickAgent: 'Choisissez l’agent SNMP enregistré dont vous voulez inspecter les interfaces.',
  startPortView: 'Démarrer une vue des ports',
  stepPortTarget: '1. Choisissez une cible de ports',
  stepInterfaceData: '2. Chargez les données des interfaces',
  loading: 'Chargement…',
  loadIfTable: 'Charger ifTable / ifXTable',
  cancel: 'Annuler',
  portsPickAbove: 'Choisissez une cible ci-dessus pour charger sa table des interfaces.',
  desktopReach: 'Accessibilité depuis le bureau',
  hostOrAddress: 'Hôte ou adresse',
  pingCount: 'Nombre (1–20)',
  pingInterval: 'Intervalle ms (Unix)',
  reachDesktopHint:
    'La sortie de la commande de l’hôte de bureau s’affiche ci-dessous. Le ping de Windows utilise son intervalle fixe natif.',
  reachMobileHint:
    'ICMP et traceroute exigent l’hôte de bureau ; sur mobile, utilisez la découverte SNMP.',
  running: 'En cours…',
  run: 'Lancer',
  pingStats: 'Statistiques de ping',
  subnetDiscovery: 'Découverte de sous-réseaux SNMP',
  cidrRange: 'CIDR ou plage inclusive',
  adHoc: 'Communautés v2c ponctuelles (séparées par des virgules, jamais diffusées)',
  mobileLimit:
    'Sur mobile, la limite par défaut est de 254 hôtes pour préserver la batterie et le réseau local.',
  prePing: 'Ping ICMP préalable (bureau)',
  start: 'Démarrer',
  responded: 'A répondu',
  saveAgent: 'Enregistrer l’agent',
  saving: 'Enregistrement…',
  reenterCommunity: 'Saisissez à nouveau la communauté de découverte avant d’enregistrer.',
  compareNeeds: 'La comparaison nécessite deux agents SNMP enregistrés. Choisissez A, puis B.',
  startComparison: 'Démarrer une comparaison',
  stepTwoTargets: '1. Choisissez deux cibles d’interrogation',
  stepLive: '2. Configurez la comparaison en direct',
  subtreeOid: 'OID du sous-arbre',
  comparing: 'Comparaison…',
  compareWalks: 'Comparer les walks en direct',
  compareAbove: 'Choisissez deux cibles ci-dessus pour comparer des walks SNMP en direct.',
  snapshotDiff: 'Différences entre instantanés enregistrés',
  compareSnapshots: 'Comparer les instantanés',
  offlineDiff: 'Comparaison snmpwalk hors ligne',
  walkA: 'Walk A (sortie numérique -On)',
  walkB: 'Walk B (sortie numérique -On)',
  parseDiff: 'Analyser et comparer',
  differencesOnly: 'Différences seulement',
  stopping: 'ARRÊT',
  runningUpper: 'EN COURS',
  patternIntro:
    'Marquez les requêtes répétées sur le graphique et superposez le temps de réponse mesuré. Les essais actifs utilisent une cadence fixe ; le mode historique ajoute des repères sans envoyer de trafic.',
  activeTest: 'Essai actif',
  annotate: 'Annoter l’historique',
  cadenceMs: 'Cadence (ms)',
  durationMs: 'Durée (ms)',
  startIso: 'Heure de début ISO',
  endIso: 'Heure de fin ISO',
  startPatternShort: 'Démarrer le motif',
  stoppingButton: 'Arrêt…',
  stop: 'Arrêter',
  retryPatterns: 'Réessayer le chargement des motifs',
  reconcilePatterns: 'Réconcilier l’état des motifs',
  ackPatternError: 'Acquitter l’erreur de motifs',
  markerColor: 'Couleur du repère : {{color}}',
  patternsQueued_zero: '{{count}} modifications de motifs en attente',
  patternsQueued_one: '{{count}} modification de motif en attente',
  patternsQueued_two: '{{count}} modifications de motifs en attente',
  patternsQueued_few: '{{count}} modifications de motifs en attente',
  patternsQueued_many: '{{count}} modifications de motifs en attente',
  patternsQueued_other: '{{count}} modifications de motifs en attente',
  updatingPatterns: 'Mise à jour de {{name}}…',
  patterns: 'motifs',
  patternPhase_confirmed: 'enregistré',
  patternPhase_queued: 'en file d’attente',
  patternPhase_updating: 'mise à jour',
  patternPhase_success: 'enregistré',
  'patternPhase_error-reverted': 'rejeté et annulé',
  patternPhase_uncertain: 'incertain',
  patternPhase_conflict: 'conflit',
  sampleMode_raw: 'brut',
  sampleMode_delta: 'écart',
  'sampleMode_rate-per-sec': 'débit par seconde',
  patternNotConfirmed: 'L’état confirmé des motifs ne reflète pas {{change}}',
  patternRecoverFirst:
    'Rétablissez l’enregistrement des motifs avant d’envoyer une autre modification',
  patternDiscardedRecover:
    'Les modifications de motifs en attente ont été abandonnées ; rétablissez l’enregistrement',
  patternDiscardedReconcile:
    'Les modifications de motifs en attente ont été abandonnées ; réconciliez l’enregistrement',
  patternChange_start: 'le démarrage de la session de motifs',
  patternChange_annotate: 'l’annotation du motif',
  patternChange_cancel: 'l’annulation de la session de motifs',
  patternChange_remove: 'la suppression de la session de motifs',
  patternPersistence: 'Persistance des motifs : {{phase}}',
  successful: '{{name}} · {{mode}} · {{success}}/{{total}} réussis',
  statusFilter: 'État : {{value}}',
  sortBy: 'Tri : {{value}}',
  filterAll: 'toutes',
  filterUp: 'actives',
  filterDown: 'inactives',
  sortIndex: 'indice',
  sortName: 'nom',
  sortSpeed: 'vitesse',
  ifIndex: 'indice {{index}}',
  adminPill: 'ADMIN. : {{status}}',
  operPill: 'OPÉR. : {{status}}',
  adminUp: 'actif',
  adminDown: 'inactif',
  unknownState: 'inconnu',
  speedBps: '{{speed}} bit/s',
  speedUnknown: 'inconnue · le débit absolu reste disponible',
  hcCounters: 'compteurs HC',
  fallback32: 'repli 32 bits',
  portSummary: 'administration : {{admin}} · vitesse {{speed}} · {{counters}}',
  octets: 'octets (compteur)',
  portTraffic: 'entrée {{in}} {{inUnit}} · sortie {{out}} {{outUnit}} · taux d’erreurs {{errors}}',
  hideDetails: 'Masquer les détails',
  details: 'Détails',
  monitorGraph: 'Surveiller et tracer',
  received: '{{received}}/{{sent}} reçus · {{loss}} % de perte',
  rtt: 'min/moy/max {{min}}/{{avg}}/{{max}} ms',
  idle: 'Inactif',
  starting: 'Démarrage…',
  discoveryProgress: '{{completed}}/{{total}} · {{found}} trouvés',
  communityN: 'Communauté n° {{n}}',
  diffRows_zero: 'Différences alignées · {{count}} lignes',
  diffRows_one: 'Différences alignées · {{count}} ligne',
  diffRows_two: 'Différences alignées · {{count}} lignes',
  diffRows_few: 'Différences alignées · {{count}} lignes',
  diffRows_many: 'Différences alignées · {{count}} lignes',
  diffRows_other: 'Différences alignées · {{count}} lignes',
  openSwitchSection: 'Ouvrez la section Carte du commutateur avant d’utiliser cette commande.',
  openCiscoSection: 'Ouvrez la section Instantané Cisco avant d’utiliser cette commande.',
  engineNotReady: 'La connexion au moteur n’est pas prête.',
  switchRunning: 'Une collecte de la carte du commutateur est déjà en cours.',
  noSwitchRunning: 'Aucune collecte de la carte du commutateur en cours.',
  engineChangedCancel: 'La connexion au moteur a changé pendant l’annulation.',
  switchCancelRequested: 'Annulation de la carte du commutateur demandée.',
  twoSwitchSnapshots: 'Au moins deux instantanés de la carte du commutateur sont nécessaires.',
  switchSelectionChangedCompare:
    'La sélection de la carte du commutateur a changé avant la fin de la comparaison.',
  switchExportNeeds:
    'Un instantané enregistré de la carte du commutateur est nécessaire pour exporter.',
  switchSelectionChangedExport:
    'La sélection de la carte du commutateur a changé avant la fin de l’exportation.',
  switchExportShared: 'Le dernier export CSV de la carte du commutateur a été partagé.',
  ciscoRunning: 'Un instantané Cisco est déjà en cours.',
  ciscoProbeRunning: 'Une sonde des capacités Cisco est déjà en cours.',
  probeFirst: 'Sondez d’abord la cible Cisco sélectionnée.',
  notCisco: 'La cible sélectionnée n’est pas un appareil Cisco Enterprise.',
  noCisco: 'Aucun instantané Cisco en cours.',
  ciscoCancelRequested: 'Annulation de l’instantané Cisco demandée.',
  twoCisco: 'Au moins deux instantanés Cisco sont nécessaires.',
  ciscoSelectionChangedCompare:
    'La sélection de l’instantané Cisco a changé avant la fin de la comparaison.',
  ciscoCompared: 'Les deux derniers instantanés Cisco ont été comparés.',
  ciscoExportNeeds: 'Un instantané Cisco enregistré est nécessaire pour exporter.',
  ciscoSelectionChangedExport:
    'La sélection de l’instantané Cisco a changé avant la fin de l’exportation.',
  ciscoExportShared: 'Le dernier export JSON de l’instantané Cisco a été partagé.',
  waitSwitchMount: 'Attendez que le flux de la carte du commutateur soit chargé.',
  openSwitchFirst: 'Ouvrez d’abord la section Carte du commutateur.',
  switchHistoryLoading:
    'L’historique des instantanés de la carte du commutateur est en cours de chargement.',
  switchHistoryFailed:
    'Impossible de charger l’historique des instantanés de la carte du commutateur.',
  waitCiscoMount: 'Attendez que le flux d’instantané Cisco soit chargé.',
  openCiscoFirst: 'Ouvrez d’abord la section Instantané Cisco.',
  ciscoHistoryLoading: 'L’historique des instantanés Cisco est en cours de chargement.',
  ciscoHistoryFailed: 'Impossible de charger l’historique des instantanés Cisco.',
  switchCompared_zero:
    'Derniers instantanés de la carte du commutateur comparés : {{count}} lignes modifiées.',
  switchCompared_one:
    'Derniers instantanés de la carte du commutateur comparés : {{count}} ligne modifiée.',
  switchCompared_two:
    'Derniers instantanés de la carte du commutateur comparés : {{count}} lignes modifiées.',
  switchCompared_few:
    'Derniers instantanés de la carte du commutateur comparés : {{count}} lignes modifiées.',
  switchCompared_many:
    'Derniers instantanés de la carte du commutateur comparés : {{count}} lignes modifiées.',
  switchCompared_other:
    'Derniers instantanés de la carte du commutateur comparés : {{count}} lignes modifiées.',
  loadingSaved: 'Chargement des interrogations, surveillances et graphiques confirmés…',
  savedTools: 'outils enregistrés',
  savedConfirmed: 'Enregistré et confirmé par le moteur',
  disposed: 'Le contrôleur des collections d’Outils a été libéré',
  lostOwnership: 'La commande de collection a perdu la propriété du moteur',
  disposedOrLost: 'Le contrôleur des collections d’Outils a été libéré ou a perdu la propriété',
  updatingSaved: 'Mise à jour de {{name}}… · {{queued}} en attente',
  noExpected: 'La source distante ne contient pas le résultat attendu de {{label}}',
  savedQueued_zero: '{{count}} modifications enregistrées en attente',
  savedQueued_one: '{{count}} modification enregistrée en attente',
  savedQueued_two: '{{count}} modifications enregistrées en attente',
  savedQueued_few: '{{count}} modifications enregistrées en attente',
  savedQueued_many: '{{count}} modifications enregistrées en attente',
  savedQueued_other: '{{count}} modifications enregistrées en attente',
  opCancelled: 'Opération annulée',
  opGone: 'L’opération du résolveur n’est plus disponible',
  opTimeout: 'L’opération a expiré',
  opState: 'Opération : {{state}}',
  ok: 'NORMAL',
  invalidCidr: 'CIDR IPv4 non valide : {{target}}',
  invalidRange: 'Plage IPv4 non valide : {{target}}',
  emptyTarget: 'Cible IPv4 non valide ou vide : {{target}}',
  invalidAddress: 'Adresse IPv4 non valide : {{target}}',
  tooManyHosts:
    'La cible de découverte contient {{total}} hôtes et dépasse la limite de {{limit}}.',
  invalidReachTarget: 'L’hôte ou l’adresse contient des caractères non valides.',
};

export const toolScreensUiAr: ToolScreensUiMessages = {
  targetAdded: 'تمت إضافة الهدف',
  showTools: 'عرض الأدوات: {{label}}',
  tools: 'الأدوات',
  startPattern: 'بدء تتبع النمط',
  annotateHistory: 'إضافة تعليق توضيحي لسجل الأنماط',
  selectSeriesFirst: 'حدّد سلسلة واحدة على الأقل أولًا.',
  patternRunning: 'يوجد تتبع نمط قيد التشغيل بالفعل.',
  patternNotReady: 'حالة الأنماط غير جاهزة للتغييرات.',
  stopPattern: 'إيقاف تتبع النمط',
  noPattern: 'لا يوجد تتبع نمط يمكن إيقافه.',
  stopPatternConfirm: 'إيقاف تتبع النمط؟',
  sampleSelected: 'أخذ عينة من السلاسل المحددة الآن',
  selectPollSeries: 'حدّد سلسلة استقصاء واحدة على الأقل أولًا.',
  addGraphSeries: 'إضافة سلسلة إلى المخطط',
  resumeSeries: 'استئناف السلاسل المرسومة',
  pauseSeries: 'إيقاف السلاسل المرسومة مؤقتًا',
  savedStateNotReady: 'حالة الأدوات المحفوظة غير جاهزة للتغييرات.',
  exportPngCmd: 'تصدير المخطط بصيغة PNG',
  openGraphsFirst: 'افتح المخططات وارسم سلسلة أولًا.',
  exportCsvCmd: 'تصدير السلاسل المرسومة بصيغة CSV',
  changeRange: 'تغيير النطاق الزمني للمخطط',
  saveSelectedChart: 'حفظ المخطط المحدد',
  saveChartNew: 'حفظ المخطط كمخطط جديد',
  deleteSavedChart: 'حذف المخطط المحفوظ',
  openSavedFirst: 'افتح مخططًا محفوظًا أولًا.',
  deleteSavedChartConfirm: 'حذف المخطط المحفوظ؟',
  startDiscovery: 'بدء الاكتشاف',
  discoveryRunning: 'يوجد اكتشاف قيد التشغيل بالفعل.',
  credentialFirst: 'اختر بيانات اعتماد محفوظة أو أدخل اسم مجتمع أولًا.',
  startCompare: 'بدء المقارنة المباشرة',
  compareRunning: 'توجد مقارنة مباشرة قيد التشغيل بالفعل.',
  twoAgentsFirst: 'اختر عميلين محفوظين أولًا.',
  loadInterfaces: 'تحميل جدول الواجهات',
  interfacesRunning: 'يوجد تحميل واجهات قيد التشغيل بالفعل.',
  agentFirst: 'اختر عميلًا محفوظًا أولًا.',
  runSwitchMap: 'تشغيل لقطة خريطة المبدّل وحفظها',
  saveSwitchMap: 'حفظ لقطة خريطة المبدّل',
  compareSwitchMap: 'مقارنة أحدث لقطات خريطة المبدّل',
  exportSwitchMap: 'تصدير خريطة المبدّل بصيغة CSV',
  focusSwitchMap: 'التركيز على مرشح خريطة المبدّل',
  cancelSwitchMap: 'إلغاء جمع خريطة المبدّل',
  cancelSwitchMapConfirm: 'إلغاء جمع خريطة المبدّل؟',
  probeCisco: 'فحص إمكانات لقطة Cisco',
  runCisco: 'تشغيل لقطة Cisco وحفظها',
  compareCisco: 'مقارنة سجل لقطات Cisco',
  exportCisco: 'تصدير أحدث لقطة Cisco',
  focusCisco: 'التركيز على مرشح لقطة Cisco',
  cancelCisco: 'إلغاء لقطة Cisco',
  cancelCiscoConfirm: 'إلغاء لقطة Cisco؟',
  runReach: 'تشغيل أداة الوصول',
  reachRunning: 'توجد عملية وصول قيد التشغيل بالفعل.',
  hostFirst: 'أدخل مضيفًا أو عنوانًا أولًا.',
  cancelDiscovery: 'إلغاء الاكتشاف',
  noDiscovery: 'لا يوجد اكتشاف قيد التشغيل.',
  cancelDiscoveryConfirm: 'إلغاء الاكتشاف؟',
  cancelCompare: 'إلغاء المقارنة المباشرة',
  noCompare: 'لا توجد مقارنة مباشرة قيد التشغيل.',
  cancelCompareConfirm: 'إلغاء المقارنة المباشرة؟',
  cancelInterfaces: 'إلغاء تحميل الواجهات',
  noInterfaces: 'لا يوجد تحميل واجهات قيد التشغيل.',
  cancelInterfacesConfirm: 'إلغاء تحميل الواجهات؟',
  cancelReach: 'إلغاء أداة الوصول',
  noReach: 'لا توجد عملية وصول قيد التشغيل.',
  cancelReachConfirm: 'إلغاء عملية الوصول؟',
  dismiss: 'تجاهل',
  savedToolsState: 'حالة الأدوات المحفوظة',
  retry: 'إعادة المحاولة',
  acknowledge: 'إقرار',
  retryLoad: 'إعادة محاولة التحميل',
  reconcile: 'مطابقة',
  addTarget: 'إضافة هدف SNMP',
  addTargetHint: 'أدخل هدف SNMP وبيانات الاعتماد وإعدادات أمان v3 الاختيارية.',
  saveAddTarget: 'حفظ الهدف وإضافته',
  saveUseTarget: 'حفظ الهدف واستخدامه',
  sectionGraphs: 'المخططات',
  sectionWatches: 'المراقبة',
  sectionDiscovery: 'الاكتشاف',
  sectionCompare: 'المقارنة',
  sectionPorts: 'المنافذ',
  sectionSwitchMap: 'خريطة المبدّل',
  sectionCisco: 'لقطة Cisco',
  sectionReachability: 'Ping / تتبع المسار',
  sectionExports: 'عمليات التصدير',
  chooseTool: 'اختر أداة',
  graphsSummary: 'سجل الأداء',
  watchesSummary: 'قواعد تفحص القيم المستطلعة',
  discoverySummary: 'ابحث عن وكلاء SNMP في شبكة فرعية',
  compareSummary: 'الفروق بين جهازين',
  portsSummary: 'حالة واجهات الشبكة',
  switchMapSummary: 'الأجهزة خلف كل منفذ في المبدّل',
  ciscoSummary: 'حالة جهاز Cisco',
  reachabilitySummary: 'الاتصال والمسار إلى مضيف',
  exportsSummary: 'ملفات لأنظمة المراقبة',
  headerSubtitle:
    'الاستقصاءات · المخططات · المراقبة · الاكتشاف · الفروق · المنافذ · الوصول · التصدير',
  newSeries: 'سلسلة جديدة',
  patternTrace: 'تتبع النمط',
  graphsNeedAgent: 'تستعلم المخططات من عميل SNMP محفوظ. حدّد الجهاز الذي سيتلقى هذا الاستقصاء.',
  startGraph: 'بدء مخطط',
  stepWhere: '1. اختر مكان الاستقصاء',
  stepSeries: '2. اضبط السلسلة',
  name: 'الاسم',
  numericOid: 'OID رقمي',
  intervalMs: 'الفاصل الزمني (ms)',
  createSeries: 'إنشاء السلسلة',
  choosePollTarget: 'اختر هدف استقصاء أعلاه لضبط OID والفاصل الزمني والوضع.',
  threshold: 'العتبة',
  derivedRate: 'مشتق/معدل',
  raw: 'خام',
  onBreach: 'عند تجاوز العتبة',
  onClear: 'عند زوال تجاوز العتبة',
  saveWatch: 'حفظ المراقبة',
  breach: 'متجاوز',
  delete: 'حذف',
  addTargetFirst: 'أضف هنا هدف SNMP محفوظًا ثم حدّده لبدء استخدام هذه الأداة.',
  addTargetButton: 'إضافة هدف',
  manageProfiles: 'إدارة الملفات الشخصية',
  pollingLine: 'الاستقصاء: {{name}} — {{address}} · SNMP {{version}}',
  chartDefaultName: 'مخطط {{time}}',
  watch: 'مراقبة',
  noForwardTrap: 'إعادة توجيه المصائد غير مدعومة كإجراء انتقال للمراقبة.',
  noForwardTrapAlt: 'استخدم إشعارًا أو التسليم بالبريد المُعدّ بدلًا من ذلك.',
  watchStats: 'الأدنى {{min}} · الأقصى {{max}} · المتوسط {{avg}}',
  lastChange: 'آخر تغيير {{time}}',
  unknown: 'غير معروف',
  operator: 'المعامل',
  thresholdMode: 'القيمة المقيَّمة',
  sampleMode: 'وضع أخذ العينات',
  portsPickAgent: 'اختر عميل SNMP المحفوظ الذي تريد فحص واجهاته.',
  startPortView: 'بدء عرض المنافذ',
  stepPortTarget: '1. اختر هدف المنافذ',
  stepInterfaceData: '2. حمّل بيانات الواجهات',
  loading: 'جارٍ التحميل…',
  loadIfTable: 'تحميل ifTable / ifXTable',
  cancel: 'إلغاء',
  portsPickAbove: 'اختر هدفًا أعلاه لتحميل جدول واجهاته.',
  desktopReach: 'الوصول من سطح المكتب',
  hostOrAddress: 'المضيف أو العنوان',
  pingCount: 'العدد (1–20)',
  pingInterval: 'الفاصل بالمللي ثانية (Unix)',
  reachDesktopHint:
    'يظهر خرج أمر مضيف سطح المكتب أدناه. يستخدم ping في Windows فاصله الزمني الثابت.',
  reachMobileHint: 'يتطلب ICMP وtraceroute مضيف سطح المكتب؛ يستخدم الهاتف اكتشاف SNMP.',
  running: 'جارٍ التشغيل…',
  run: 'تشغيل',
  pingStats: 'إحصاءات ping',
  subnetDiscovery: 'اكتشاف شبكات SNMP الفرعية',
  cidrRange: 'CIDR أو نطاق شامل',
  adHoc: 'مجتمعات v2c مؤقتة (مفصولة بفواصل، ولا تُرسل في الأحداث)',
  mobileLimit: 'يقتصر الهاتف افتراضيًا على 254 مضيفًا على الأكثر لحماية البطارية والشبكات المحلية.',
  prePing: 'اختبار ICMP مسبق (سطح المكتب)',
  start: 'بدء',
  responded: 'استجاب',
  saveAgent: 'حفظ العميل',
  saving: 'جارٍ الحفظ…',
  reenterCommunity: 'أعد إدخال مجتمع الاكتشاف قبل الحفظ.',
  compareNeeds: 'تتطلب المقارنة عميلَي SNMP محفوظين. اختر A ثم B.',
  startComparison: 'بدء مقارنة',
  stepTwoTargets: '1. اختر هدفَي استقصاء',
  stepLive: '2. اضبط المقارنة المباشرة',
  subtreeOid: 'OID الشجرة الفرعية',
  comparing: 'جارٍ المقارنة…',
  compareWalks: 'مقارنة عمليات WALK المباشرة',
  compareAbove: 'اختر هدفين أعلاه لمقارنة عمليات WALK المباشرة.',
  snapshotDiff: 'الفروق بين اللقطات المحفوظة',
  compareSnapshots: 'مقارنة اللقطات',
  offlineDiff: 'مقارنة snmpwalk دون اتصال',
  walkA: 'Walk A (خرج رقمي -On)',
  walkB: 'Walk B (خرج رقمي -On)',
  parseDiff: 'تحليل ومقارنة',
  differencesOnly: 'الاختلافات فقط',
  stopping: 'جارٍ الإيقاف',
  runningUpper: 'قيد التشغيل',
  patternIntro:
    'علِّم الطلبات المتكررة على المخطط وأظهر زمن الاستجابة المقاس. تستخدم الاختبارات النشطة إيقاعًا ثابتًا، أما وضع السجل فيضيف علامات دون إرسال حركة.',
  activeTest: 'اختبار نشط',
  annotate: 'التعليق على السجل',
  cadenceMs: 'الإيقاع (ms)',
  durationMs: 'المدة (ms)',
  startIso: 'وقت البدء بصيغة ISO',
  endIso: 'وقت الانتهاء بصيغة ISO',
  startPatternShort: 'بدء النمط',
  stoppingButton: 'جارٍ الإيقاف…',
  stop: 'إيقاف',
  retryPatterns: 'إعادة محاولة تحميل الأنماط',
  reconcilePatterns: 'مطابقة حالة الأنماط',
  ackPatternError: 'الإقرار بخطأ الأنماط',
  markerColor: 'لون العلامة: {{color}}',
  patternsQueued_zero: 'لا توجد تغييرات أنماط في الانتظار',
  patternsQueued_one: 'تغيير نمط واحد في الانتظار',
  patternsQueued_two: 'تغييرا نمط في الانتظار',
  patternsQueued_few: '{{count}} تغييرات أنماط في الانتظار',
  patternsQueued_many: '{{count}} تغيير نمط في الانتظار',
  patternsQueued_other: '{{count}} تغيير نمط في الانتظار',
  updatingPatterns: 'جارٍ تحديث {{name}}…',
  patterns: 'الأنماط',
  patternPhase_confirmed: 'محفوظ',
  patternPhase_queued: 'في الانتظار',
  patternPhase_updating: 'جارٍ التحديث',
  patternPhase_success: 'تم الحفظ',
  'patternPhase_error-reverted': 'مرفوض وأُعيد',
  patternPhase_uncertain: 'غير مؤكد',
  patternPhase_conflict: 'تعارض',
  sampleMode_raw: 'خام',
  sampleMode_delta: 'الفرق',
  'sampleMode_rate-per-sec': 'المعدل في الثانية',
  patternNotConfirmed: 'حالة الأنماط المؤكدة لا تعكس {{change}}',
  patternRecoverFirst: 'استعد حفظ الأنماط قبل إرسال تغيير آخر',
  patternDiscardedRecover: 'تم تجاهل تغييرات الأنماط المنتظرة؛ استعد الحفظ',
  patternDiscardedReconcile: 'تم تجاهل تغييرات الأنماط المنتظرة؛ قم بمطابقة الحفظ',
  patternChange_start: 'بدء جلسة الأنماط',
  patternChange_annotate: 'تعليق النمط',
  patternChange_cancel: 'إلغاء جلسة الأنماط',
  patternChange_remove: 'إزالة جلسة الأنماط',
  patternPersistence: 'حفظ الأنماط: {{phase}}',
  successful: '{{name}} · {{mode}} · {{success}}/{{total}} ناجحة',
  statusFilter: 'الحالة: {{value}}',
  sortBy: 'الترتيب: {{value}}',
  filterAll: 'الكل',
  filterUp: 'نشطة',
  filterDown: 'متوقفة',
  sortIndex: 'الفهرس',
  sortName: 'الاسم',
  sortSpeed: 'السرعة',
  ifIndex: 'الفهرس {{index}}',
  adminPill: 'الإدارة: {{status}}',
  operPill: 'التشغيل: {{status}}',
  adminUp: 'نشط',
  adminDown: 'متوقف',
  unknownState: 'غير معروف',
  speedBps: '{{speed}} بت/ث',
  speedUnknown: 'غير معروفة · يبقى المعدل المطلق متاحًا',
  hcCounters: 'عدادات HC',
  fallback32: 'الرجوع إلى 32 بت',
  portSummary: 'الإدارة: {{admin}} · السرعة {{speed}} · {{counters}}',
  octets: 'ثمانيات',
  portTraffic: 'الوارد {{in}} {{inUnit}} · الصادر {{out}} {{outUnit}} · معدل الأخطاء {{errors}}',
  hideDetails: 'إخفاء التفاصيل',
  details: 'التفاصيل',
  monitorGraph: 'المراقبة والرسم',
  received: 'تم استلام {{received}}/{{sent}} · الفقد {{loss}}%',
  rtt: 'الأدنى/المتوسط/الأقصى {{min}}/{{avg}}/{{max}} ms',
  idle: 'خامل',
  starting: 'جارٍ البدء…',
  discoveryProgress: '{{completed}}/{{total}} · تم العثور على {{found}}',
  communityN: 'المجتمع رقم {{n}}',
  diffRows_zero: 'الفروق المتوائمة · لا صفوف',
  diffRows_one: 'الفروق المتوائمة · صف واحد',
  diffRows_two: 'الفروق المتوائمة · صفان',
  diffRows_few: 'الفروق المتوائمة · {{count}} صفوف',
  diffRows_many: 'الفروق المتوائمة · {{count}} صفًا',
  diffRows_other: 'الفروق المتوائمة · {{count}} صف',
  openSwitchSection: 'افتح قسم خريطة المبدّل قبل استخدام هذا الأمر.',
  openCiscoSection: 'افتح قسم لقطة Cisco قبل استخدام هذا الأمر.',
  engineNotReady: 'الاتصال بالمحرك غير جاهز.',
  switchRunning: 'يوجد جمع لخريطة المبدّل قيد التشغيل بالفعل.',
  noSwitchRunning: 'لا يوجد جمع لخريطة المبدّل قيد التشغيل.',
  engineChangedCancel: 'تغيّر الاتصال بالمحرك أثناء الإلغاء.',
  switchCancelRequested: 'تم طلب إلغاء خريطة المبدّل.',
  twoSwitchSnapshots: 'يلزم لقطتان على الأقل لخريطة المبدّل.',
  switchSelectionChangedCompare: 'تغيّر تحديد خريطة المبدّل قبل اكتمال المقارنة.',
  switchExportNeeds: 'يلزم وجود لقطة محفوظة لخريطة المبدّل للتصدير.',
  switchSelectionChangedExport: 'تغيّر تحديد خريطة المبدّل قبل اكتمال التصدير.',
  switchExportShared: 'تمت مشاركة أحدث تصدير CSV لخريطة المبدّل.',
  ciscoRunning: 'توجد لقطة Cisco قيد التشغيل بالفعل.',
  ciscoProbeRunning: 'يوجد فحص لإمكانات Cisco قيد التشغيل بالفعل.',
  probeFirst: 'افحص هدف Cisco المحدد أولًا.',
  notCisco: 'الهدف المحدد ليس جهاز Cisco Enterprise.',
  noCisco: 'لا توجد لقطة Cisco قيد التشغيل.',
  ciscoCancelRequested: 'تم طلب إلغاء لقطة Cisco.',
  twoCisco: 'يلزم لقطتا Cisco على الأقل.',
  ciscoSelectionChangedCompare: 'تغيّر تحديد لقطة Cisco قبل اكتمال المقارنة.',
  ciscoCompared: 'تمت مقارنة آخر لقطتَي Cisco.',
  ciscoExportNeeds: 'يلزم وجود لقطة Cisco محفوظة للتصدير.',
  ciscoSelectionChangedExport: 'تغيّر تحديد لقطة Cisco قبل اكتمال التصدير.',
  ciscoExportShared: 'تمت مشاركة أحدث تصدير JSON للقطة Cisco.',
  waitSwitchMount: 'انتظر حتى يكتمل تحميل سير عمل خريطة المبدّل.',
  openSwitchFirst: 'افتح قسم خريطة المبدّل أولًا.',
  switchHistoryLoading: 'لا يزال سجل لقطات خريطة المبدّل قيد التحميل.',
  switchHistoryFailed: 'تعذّر تحميل سجل لقطات خريطة المبدّل.',
  waitCiscoMount: 'انتظر حتى يكتمل تحميل سير عمل لقطة Cisco.',
  openCiscoFirst: 'افتح قسم لقطة Cisco أولًا.',
  ciscoHistoryLoading: 'لا يزال سجل لقطات Cisco قيد التحميل.',
  ciscoHistoryFailed: 'تعذّر تحميل سجل لقطات Cisco.',
  switchCompared_zero: 'تمت مقارنة أحدث لقطات خريطة المبدّل: لا صفوف متغيرة.',
  switchCompared_one: 'تمت مقارنة أحدث لقطات خريطة المبدّل: صف واحد متغير.',
  switchCompared_two: 'تمت مقارنة أحدث لقطات خريطة المبدّل: صفان متغيران.',
  switchCompared_few: 'تمت مقارنة أحدث لقطات خريطة المبدّل: {{count}} صفوف متغيرة.',
  switchCompared_many: 'تمت مقارنة أحدث لقطات خريطة المبدّل: {{count}} صفًا متغيرًا.',
  switchCompared_other: 'تمت مقارنة أحدث لقطات خريطة المبدّل: {{count}} صف متغير.',
  loadingSaved: 'جارٍ تحميل عمليات الاستقصاء والمراقبة والمخططات المؤكدة…',
  savedTools: 'الأدوات المحفوظة',
  savedConfirmed: 'تم الحفظ وتأكيده من المحرك',
  disposed: 'تم التخلص من وحدة التحكم بمجموعات الأدوات',
  lostOwnership: 'فقد أمر المجموعة ملكية المحرك',
  disposedOrLost: 'تم التخلص من وحدة التحكم بمجموعات الأدوات أو فقدت الملكية',
  updatingSaved: 'جارٍ تحديث {{name}}… · {{queued}} في الانتظار',
  noExpected: 'المصدر البعيد لا يحتوي على النتيجة المتوقعة لـ {{label}}',
  savedQueued_zero: 'لا توجد تغييرات محفوظة في الانتظار',
  savedQueued_one: 'تغيير محفوظ واحد في الانتظار',
  savedQueued_two: 'تغييران محفوظان في الانتظار',
  savedQueued_few: '{{count}} تغييرات محفوظة في الانتظار',
  savedQueued_many: '{{count}} تغييرًا محفوظًا في الانتظار',
  savedQueued_other: '{{count}} تغيير محفوظ في الانتظار',
  opCancelled: 'تم إلغاء العملية',
  opGone: 'لم تعد عملية المحلّل متاحة',
  opTimeout: 'انتهت مهلة العملية',
  opState: 'العملية: {{state}}',
  ok: 'طبيعي',
  invalidCidr: 'تدوين CIDR غير صالح لعنوان IPv4: {{target}}',
  invalidRange: 'نطاق IPv4 غير صالح: {{target}}',
  emptyTarget: 'هدف IPv4 غير صالح أو فارغ: {{target}}',
  invalidAddress: 'عنوان IPv4 غير صالح: {{target}}',
  tooManyHosts: 'يحتوي هدف الاكتشاف على {{total}} مضيفًا ويتجاوز حد {{limit}}.',
  invalidReachTarget: 'يحتوي المضيف أو العنوان على أحرف غير صالحة.',
};
