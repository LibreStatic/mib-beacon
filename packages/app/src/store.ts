import { create } from 'zustand';
import { translateNow } from './i18n/runtime';
import { matchesTrapQuery, TRAP_LIVE_WINDOW } from './trap-query';
import type { FileImportReview } from './file-import';
import type {
  DecodedVarbind,
  ImportResult,
  MibNodeDetail,
  MibNodeSummary,
  ModuleTreeNode,
  ModuleView,
  MibSearchHit,
  ModuleInfo,
  SnmpVersion,
  SecurityLevel,
  AuthProtocol,
  PrivProtocol,
  TrapQuery,
  TrapRecord,
  NotificationKind,
  NotificationSendRequest,
  NotificationAgentSendRequest,
  NotificationSendResult,
  SnmpVarbindInput,
  ResolverOperationState,
  ResolverSettings,
  ResolverCacheStats,
  ResolverHistoryEntry,
  ResolverOperationStatus,
  OidLookupResult,
  VendorMibBrowseResult,
  ResolverSourcePreviewResult,
  SourceConfig,
  AgentProfile,
  AgentGroup,
  TableIndexDescriptor,
  PacketTraceEvent,
  PacketTraceServiceStatus,
  CiscoSnapshotCollectorSection,
} from '@mibbeacon/core/client';
import {
  PACKET_CONSOLE_PLACEMENT_KEY,
  PACKET_CONSOLE_PLACEMENTS,
  type PacketConsolePlacement,
  upsertPacketTrace,
} from './packet-console';
import {
  parseQueryResultLimit,
  QUERY_RESULT_LIMIT_KEY,
  retainResults,
  type QueryResultGap,
} from './query-results';
import { enqueueToast, toastDuration, type ToastInput, type ToastItem } from './toast-queue';
import { normalizePatternTraceColor } from './pattern-trace-settings';
import {
  DEFAULT_DARK_THEME_ID,
  DEFAULT_LIGHT_THEME_ID,
  getCodeOssDefaultTheme,
} from '@mibbeacon/ui/default-themes';
import type { ThemeDescriptor } from '@mibbeacon/ui/theme-values';
import {
  THEME_STORAGE_KEYS,
  browserThemeStorage,
  isOpenVsxCatalogEnabled,
  parseStoredThemes,
  type ThemeStorageAdapter,
} from './theme-storage';
import {
  LOCALE_STORAGE_KEY,
  parseLocalePreference,
  serializeLocalePreference,
} from './i18n/locale-storage';
import type { LocalePreference } from './i18n/types';
import {
  MOTION_STORAGE_KEY,
  parseMotionPreference,
  readSystemReducedMotion,
  serializeMotionPreference,
} from './motion-preference';
import {
  resolveMotion,
  type MotionEnvironment,
  type MotionPreference,
  type MotionResolution,
} from '@mibbeacon/ui/motion';

export type Tab =
  'browse' | 'liveMibs' | 'query' | 'agents' | 'traps' | 'tools' | 'mibs' | 'settings';
export type AppThemeMode = 'system' | 'light' | 'dark';
export type AppDensityMode = 'auto' | 'compact' | 'comfortable';
export type MonitoringExportFormat = 'prometheus' | 'zabbix';
export const GRAPH_RANGES = { '5m': 300_000, '30m': 1_800_000, '24h': 86_400_000, all: null };
export type GraphRange = keyof typeof GRAPH_RANGES;
/** Catalog keys of the range names, shared by the chart and Settings. */
export const GRAPH_RANGE_LABELS = {
  '5m': 'toolsUi.range5m',
  '30m': 'toolsUi.range30m',
  '24h': 'toolsUi.range24h',
  all: 'toolsUi.rangeAll',
} as const satisfies Record<GraphRange, string>;
export const parseGraphRange = (value: string | null | undefined): GraphRange =>
  value && value in GRAPH_RANGES ? (value as GraphRange) : '30m';

export interface MonitoringExportPreferences {
  defaultFormat: MonitoringExportFormat;
  defaultIntervalSeconds: number;
  namingPrefix: string;
  includeDescriptions: boolean;
}

export const DEFAULT_MONITORING_EXPORT_PREFERENCES: MonitoringExportPreferences = {
  defaultFormat: 'prometheus',
  defaultIntervalSeconds: 60,
  namingPrefix: 'MIB Beacon monitoring export',
  includeDescriptions: false,
};

export interface SwitchMapPreferences {
  maxRows: number;
  staleEvidenceThresholdMs: number;
  snapshotRetention: number;
  includeLowConfidence: boolean;
}

export const DEFAULT_SWITCH_MAP_PREFERENCES: SwitchMapPreferences = {
  maxRows: 100_000,
  staleEvidenceThresholdMs: 60_000,
  snapshotRetention: 20,
  includeLowConfidence: true,
};

export interface CiscoSnapshotPreferences {
  enabledSections: CiscoSnapshotCollectorSection[];
  maxRows: number;
  sectionTimeoutMs: number;
  snapshotRetention: number;
  includeRawOids: boolean;
  volatileDiffThreshold: number;
}

export const DEFAULT_CISCO_SNAPSHOT_PREFERENCES: CiscoSnapshotPreferences = {
  enabledSections: ['inventory', 'sensors', 'cpu', 'memory', 'software', 'neighbors', 'stack'],
  maxRows: 10_000,
  sectionTimeoutMs: 15_000,
  snapshotRetention: 20,
  includeRawOids: true,
  volatileDiffThreshold: 5,
};

export interface MibWorkspacePreferences {
  autosaveDelayMs: number;
  revisionRetention: number;
  nativeEditorLimitBytes: number;
  includeDescriptions: boolean;
  lineWrapping: boolean;
  tabIndents: boolean;
}

export const DEFAULT_MIB_WORKSPACE_PREFERENCES: MibWorkspacePreferences = {
  autosaveDelayMs: 750,
  revisionRetention: 30,
  nativeEditorLimitBytes: 256 * 1024,
  includeDescriptions: false,
  lineWrapping: false,
  tabIndents: false,
};

export interface AppNotificationPreferences {
  trapRules: boolean;
  watchAlerts: boolean;
}

export interface AgentForm {
  host: string;
  port: string;
  transport: 'udp4' | 'udp6';
  version: SnmpVersion;
  timeoutMs: string;
  retries: string;
  getBulkNonRepeaters: string;
  getBulkMaxRepetitions: string;
  community: string;
  v3: {
    user: string;
    level: SecurityLevel;
    authProtocol: AuthProtocol;
    authKey: string;
    privProtocol: PrivProtocol;
    privKey: string;
    context: string;
    contextEngineId: string;
  };
}

export interface WalkStats {
  count: number;
  batches: number;
  ms: number;
}

export interface QueryResultTab {
  id: string;
  title: string;
  results: DecodedVarbind[];
  stats: WalkStats;
  gap?: QueryResultGap | null;
  pinned: boolean;
  createdAt: number;
}

export interface TableViewState {
  entryOid: string;
  name: string;
  columns: {
    oid: string;
    name: string;
    access?: string;
    syntax?: string;
    textualConventionChain?: string[];
    displayHint?: string;
  }[];
  indexes: TableIndexDescriptor[];
  selectedColumnOids: string[];
  rotate: boolean;
  pollMs: number;
  fetch?: TableFetchState;
}

/**
 * How the last table fetch got started. Once `started`, the running handle and the
 * query error say the rest. `uncertain` means the engine never answered the request.
 */
export interface TableFetchState {
  phase: 'starting' | 'started' | 'cancelled' | 'failed' | 'uncertain';
  request: number;
}

export type BrowseTreeNode = MibNodeSummary | ModuleTreeNode;
export type BrowseSearchPhase = 'idle' | 'debouncing' | 'searching' | 'opening' | 'error';
export type QueryOperation = 'get' | 'getNext' | 'getBulk' | 'walk' | 'set';
export type QueryPane = 'setup' | 'results';
export type TrapMode = 'receive' | 'send';

export interface NotificationForm {
  kind: NotificationKind;
  target: AgentForm;
  trapOid: string;
  upTime: string;
  agentAddress: string;
  v1Enterprise: string;
  v1Generic: string;
  v1Specific: string;
  varbinds: SnmpVarbindInput[];
}

export interface NotificationHistoryItem {
  id: string;
  request: NotificationSendRequest | NotificationAgentSendRequest;
  result?: NotificationSendResult;
  error?: string;
}

export interface FileImportDraft {
  review: FileImportReview;
  selected: string[];
  replacements: string[];
  handleId: string | null;
  visible: boolean;
  reopenMessage?: string;
}

export interface AppState {
  tab: Tab;
  setTab: (tab: Tab) => void;
  themeMode: AppThemeMode;
  lightThemeId: string;
  darkThemeId: string;
  installedThemes: ThemeDescriptor[];
  themesHydrated: boolean;
  openVsxThemeCatalogEnabled: boolean;
  densityMode: AppDensityMode;
  motionPreference: MotionPreference;
  motionResolution: MotionResolution;
  motionSystemReducedMotion: boolean;
  motionCaptureMode: boolean;
  motionVisualRegressionMode: boolean;
  motionHydrated: boolean;
  setMotionPreference: (preference: MotionPreference) => void;
  setMotionSystemReducedMotion: (reduced: boolean) => void;
  setMotionCaptureMode: (capture: boolean) => void;
  setMotionVisualRegressionMode: (visualRegression: boolean) => void;
  localePreference: LocalePreference;
  localeHydrated: boolean;
  setLocalePreference: (preference: LocalePreference) => void;
  /** Why the last preference write failed; null once a write succeeds. */
  preferenceSaveError: string | null;
  setThemeMode: (mode: AppThemeMode) => void;
  setThemeForScheme: (scheme: 'light' | 'dark', themeId: string) => void;
  installThemes: (themes: ThemeDescriptor[]) => void;
  removeTheme: (themeId: string) => void;
  setOpenVsxThemeCatalogEnabled: (enabled: boolean) => void;
  setDensityMode: (mode: AppDensityMode) => void;
  packetConsolePlacement: PacketConsolePlacement;
  setPacketConsolePlacement: (placement: PacketConsolePlacement) => void;
  monitoringExportPreferences: MonitoringExportPreferences;
  setMonitoringExportPreferences: (patch: Partial<MonitoringExportPreferences>) => void;
  switchMapPreferences: SwitchMapPreferences;
  setSwitchMapPreferences: (patch: Partial<SwitchMapPreferences>) => void;
  ciscoSnapshotPreferences: CiscoSnapshotPreferences;
  setCiscoSnapshotPreferences: (patch: Partial<CiscoSnapshotPreferences>) => void;
  mibWorkspacePreferences: MibWorkspacePreferences;
  setMibWorkspacePreferences: (patch: Partial<MibWorkspacePreferences>) => void;
  mibWorkspaceOpen: boolean;
  setMibWorkspaceOpen: (open: boolean) => void;
  patternTraceColor: string;
  setPatternTraceColor: (color: string) => void;
  /** Time window of the performance chart, remembered between sessions. */
  graphRange: GraphRange;
  setGraphRange: (range: GraphRange) => void;
  notificationPreferences: AppNotificationPreferences;
  setNotificationPreference: (key: keyof AppNotificationPreferences, enabled: boolean) => void;

  packetConsoleOpen: boolean;
  packetFeedPaused: boolean;
  packetEvents: PacketTraceEvent[];
  packetStatus: PacketTraceServiceStatus | null;
  setPacketConsoleOpen: (open: boolean) => void;
  setPacketFeedPaused: (paused: boolean) => void;
  setPacketEvents: (events: PacketTraceEvent[]) => void;
  addPacketEvent: (event: PacketTraceEvent) => void;
  addPacketEvents: (events: PacketTraceEvent[]) => void;
  setPacketStatus: (status: PacketTraceServiceStatus | null) => void;
  clearPacketEvents: () => void;

  // --- browse ---
  expanded: Record<string, boolean>;
  childrenCache: Record<string, BrowseTreeNode[]>;
  moduleFocus: ModuleView | null;
  selected: MibNodeDetail | null;
  search: string;
  hits: MibSearchHit[];
  searchPhase: BrowseSearchPhase;
  searchError: string | null;
  browserConsoleOpen: boolean;
  browserImportOpen: boolean;
  liveMibScopeOid: string | null;
  setExpanded: (oid: string, open: boolean) => void;
  setChildren: (oid: string, children: BrowseTreeNode[]) => void;
  setModuleFocus: (focus: ModuleView | null) => void;
  clearChildrenCache: () => void;
  setSelected: (node: MibNodeDetail | null) => void;
  setSearch: (q: string) => void;
  setHits: (hits: MibSearchHit[]) => void;
  setSearchPhase: (phase: BrowseSearchPhase) => void;
  setSearchError: (error: string | null) => void;
  setBrowserConsoleOpen: (open: boolean) => void;
  setBrowserImportOpen: (open: boolean) => void;
  setLiveMibScopeOid: (oid: string | null) => void;

  // --- query ---
  agent: AgentForm;
  agentProfiles: AgentProfile[];
  agentGroups: AgentGroup[];
  selectedAgentId: string | null;
  selectedAgentGroupId: string | null;
  queryGroupMode: boolean;
  agentOperationStatuses: Record<string, { state: string; message?: string; count?: number }>;
  operationPduLog: unknown[];
  rawPduOpen: boolean;
  tableView: TableViewState | null;
  oid: string;
  oidName: string | null;
  results: DecodedVarbind[];
  running: string | null; // walk handleId
  walkStart: number;
  stats: WalkStats;
  queryError: string | null;
  queryOperation: QueryOperation;
  queryPane: QueryPane;
  setDraft: SnmpVarbindInput;
  setStaging: SnmpVarbindInput[];
  setPreviousValues: DecodedVarbind[];
  setReview: boolean;
  queryTabs: QueryResultTab[];
  activeQueryTabId: string | null;
  setAgent: (patch: Partial<AgentForm>) => void;
  setV3: (patch: Partial<AgentForm['v3']>) => void;
  setAgentProfiles: (profiles: AgentProfile[]) => void;
  setAgentGroups: (groups: AgentGroup[]) => void;
  selectAgentProfile: (profile: AgentProfile | null) => void;
  selectAgentGroup: (groupId: string | null) => void;
  setQueryGroupMode: (enabled: boolean) => void;
  setAgentOperationStatus: (
    agentId: string,
    status: { state: string; message?: string; count?: number },
  ) => void;
  clearAgentOperationStatuses: () => void;
  appendOperationPdu: (entry: unknown) => void;
  appendOperationPdus: (entries: unknown[]) => void;
  clearOperationPduLog: () => void;
  setRawPduOpen: (open: boolean) => void;
  setTableView: (view: TableViewState | null) => void;
  setTableViewColumns: (oids: string[]) => void;
  setTableViewRotate: (rotate: boolean) => void;
  setTableViewPollMs: (ms: number) => void;
  setOid: (oid: string) => void;
  setOidName: (name: string | null) => void;
  setResults: (results: DecodedVarbind[]) => void;
  appendResults: (batch: DecodedVarbind[]) => void;
  /** Set when the retained rows are not the complete answer. */
  resultsGap: QueryResultGap | null;
  setResultsGap: (gap: QueryResultGap | null) => void;
  /** Rows a walk may return and the app keeps; configurable in Settings. */
  queryResultLimit: number;
  setQueryResultLimit: (limit: number) => void;
  setRunning: (handleId: string | null, start?: number) => void;
  setStats: (stats: WalkStats) => void;
  setQueryError: (msg: string | null) => void;
  setQueryOperation: (operation: QueryOperation) => void;
  setQueryPane: (pane: QueryPane) => void;
  updateSetDraft: (patch: Partial<SnmpVarbindInput>) => void;
  addSetDraftToStaging: () => void;
  updateStagedVarbind: (index: number, patch: Partial<SnmpVarbindInput>) => void;
  removeStagedVarbind: (index: number) => void;
  clearSetStaging: () => void;
  setSetPreviousValues: (values: DecodedVarbind[]) => void;
  setSetReview: (review: boolean) => void;
  saveQueryResultTab: (title: string) => void;
  selectQueryResultTab: (id: string) => void;
  closeQueryResultTab: (id: string) => void;
  toggleQueryResultTabPin: (id: string) => void;

  // --- traps ---
  receiver: {
    running: boolean;
    port?: number;
    count?: number;
    drops?: number;
    transports?: ('udp4' | 'udp6')[];
    degraded?: boolean;
  };
  records: TrapRecord[];
  /** The filter behind `records`, applied to traps that arrive live. */
  trapQuery: TrapQuery;
  /** Whether older stored traps match the filter but are not loaded. */
  trapHasMore: boolean;
  unreadTrapCount: number;
  setReceiver: (r: AppState['receiver']) => void;
  setTrapRecords: (records: TrapRecord[], page?: { query?: TrapQuery; hasMore?: boolean }) => void;
  addTrap: (rec: TrapRecord) => void;
  markTrapRead: (id: string, read?: boolean) => void;
  removeTrap: (id: string) => void;
  clearTraps: () => void;
  trapMode: TrapMode;
  trapComposerOpen: boolean;
  notification: NotificationForm;
  notificationAgentId: string | null;
  /** Destination UDP port used with a saved agent; never the profile's SNMP port. */
  notificationAgentPort: string;
  setNotificationAgentPort: (port: string) => void;
  sendBusy: boolean;
  sendError: string | null;
  sendHistory: NotificationHistoryItem[];
  setTrapMode: (mode: TrapMode) => void;
  setTrapComposerOpen: (open: boolean) => void;
  updateNotification: (patch: Partial<NotificationForm>) => void;
  setNotificationAgentId: (id: string | null) => void;
  setNotificationVarbinds: (varbinds: SnmpVarbindInput[]) => void;
  setSendBusy: (busy: boolean) => void;
  setSendError: (error: string | null) => void;
  addSendHistory: (item: NotificationHistoryItem) => void;

  // --- mibs ---
  modules: ModuleInfo[];
  importBusy: boolean;
  lastImport: ImportResult | null;
  importHandle: string | null;
  importStatus: ResolverOperationStatus | null;
  importProgress: ResolverProgressItem[];
  importCompleted: number;
  importTotal: number;
  fileImportDraft: FileImportDraft | null;
  setModules: (modules: ModuleInfo[]) => void;
  setImportBusy: (busy: boolean) => void;
  setLastImport: (result: ImportResult | null) => void;
  beginImport: (handleId: string) => void;
  setImportStatus: (status: ResolverOperationStatus | null) => void;
  addImportProgress: (item: ResolverProgressItem) => void;
  setImportCounts: (completed: number, total: number) => void;
  finishImport: (status: ResolverOperationStatus, result: ImportResult | null) => void;
  setFileImportDraft: (draft: FileImportDraft | null) => void;
  updateFileImportDraft: (patch: Partial<FileImportDraft>) => void;
  acceptFileImportDraft: (handleId: string) => void;
  settleFileImportDraft: (handleId: string, state: ResolverOperationState) => void;

  // --- resolver / settings ---
  resolverSettings: ResolverSettings | null;
  resolverSources: SourceConfig[];
  resolverCache: ResolverCacheStats | null;
  resolverHistory: ResolverHistoryEntry[];
  resolverError: string | null;
  consent: ResolverConsentPrompt | null;
  consentQueue: ResolverConsentPrompt[];
  sourceTestHandles: Record<string, string>;
  sourceTestResults: Record<string, SourceTestState>;
  sourcePreviewHandle: string | null;
  sourcePreview: SourcePreviewState | null;
  lookupHandles: Record<string, string>;
  oidLookups: Record<string, OidLookupState>;
  vendorMibBrowseHandles: Record<string, string>;
  vendorMibBrowses: Record<string, VendorMibBrowseState>;
  setResolverSettings: (settings: ResolverSettings | null) => void;
  setResolverSources: (sources: SourceConfig[]) => void;
  setResolverCache: (cache: ResolverCacheStats | null) => void;
  setResolverHistory: (history: ResolverHistoryEntry[]) => void;
  setResolverError: (error: string | null) => void;
  enqueueConsent: (consent: ResolverConsentPrompt) => void;
  dismissConsent: (handleId: string) => void;
  setSourceTestHandle: (sourceId: string, handleId: string) => void;
  finishSourceTest: (sourceId: string, state: SourceTestState) => void;
  beginSourcePreview: (handleId: string) => void;
  finishSourcePreview: (state: SourcePreviewState) => void;
  clearSourcePreview: () => void;
  beginOidLookup: (oid: string, handleId: string) => void;
  finishOidLookup: (oid: string, state: OidLookupState) => void;
  // --- toasts ---
  toasts: ToastItem[];
  /** Queue a transient toast; returns its id. Dedupes identical tone+message. */
  pushToast: (input: ToastInput) => string;
  dismissToast: (id: string) => void;
  beginVendorMibBrowse: (oid: string, handleId: string) => void;
  finishVendorMibBrowse: (oid: string, state: VendorMibBrowseState) => void;
  resetEngineSessionTransientState: () => void;
}

export interface ResolverProgressItem {
  id: string;
  kind: string;
  module?: string;
  sourceId?: string;
  location?: string;
  message?: string;
  at: number;
}

export interface ResolverConsentPrompt {
  handleId: string;
  missingModules: string[];
  sourceHosts: string[];
  expiresAt?: number;
}

export interface SourceTestState {
  state: ResolverOperationState;
  ok?: boolean;
  message?: string;
  location?: string;
  stage?: string;
  responseExcerpt?: string;
  httpStatus?: number;
}

export interface OidLookupState {
  state: ResolverOperationState;
  result?: OidLookupResult;
  error?: string;
}

export interface VendorMibBrowseState {
  state: ResolverOperationState;
  result?: VendorMibBrowseResult;
  error?: string;
}

export interface SourcePreviewState {
  state: ResolverOperationState;
  result?: ResolverSourcePreviewResult;
  error?: string;
}

const defaultAgent: AgentForm = {
  host: '',
  port: '161',
  transport: 'udp4',
  version: 'v2c',
  timeoutMs: '5000',
  retries: '1',
  getBulkNonRepeaters: '0',
  getBulkMaxRepetitions: '20',
  community: 'public',
  v3: {
    user: '',
    level: 'authPriv',
    authProtocol: 'sha256',
    authKey: '',
    privProtocol: 'aes',
    privKey: '',
    context: '',
    contextEngineId: '',
  },
};

const defaultNotification: NotificationForm = {
  kind: 'trap',
  target: { ...defaultAgent, port: '162', v3: { ...defaultAgent.v3 } },
  trapOid: '1.3.6.1.6.3.1.1.5.1',
  upTime: '',
  agentAddress: '',
  v1Enterprise: '1.3.6.1.4.1',
  v1Generic: '6',
  v1Specific: '0',
  varbinds: [],
};

function readUiPreference<T extends string>(key: string, values: readonly T[], fallback: T): T {
  const value = readStoredPreference(key) as T | null;
  return value && values.includes(value) ? value : fallback;
}

function readMonitoringExportPreferences(raw: string | null): MonitoringExportPreferences {
  if (!raw) return { ...DEFAULT_MONITORING_EXPORT_PREFERENCES };
  try {
    const value = JSON.parse(raw) as Partial<MonitoringExportPreferences>;
    const defaultFormat = value.defaultFormat === 'zabbix' ? 'zabbix' : 'prometheus';
    const interval = Number(value.defaultIntervalSeconds);
    const defaultIntervalSeconds = Number.isFinite(interval)
      ? Math.min(86_400, Math.max(5, Math.trunc(interval)))
      : DEFAULT_MONITORING_EXPORT_PREFERENCES.defaultIntervalSeconds;
    const namingPrefix =
      typeof value.namingPrefix === 'string' && value.namingPrefix.trim()
        ? value.namingPrefix.trim().slice(0, 120)
        : DEFAULT_MONITORING_EXPORT_PREFERENCES.namingPrefix;
    return {
      defaultFormat,
      defaultIntervalSeconds,
      namingPrefix,
      includeDescriptions: value.includeDescriptions === true,
    };
  } catch {
    return { ...DEFAULT_MONITORING_EXPORT_PREFERENCES };
  }
}

export function readSwitchMapPreferences(raw: string | null): SwitchMapPreferences {
  if (!raw) return { ...DEFAULT_SWITCH_MAP_PREFERENCES };
  try {
    const value = JSON.parse(raw) as Partial<SwitchMapPreferences>;
    const numberValue = (input: unknown, fallback: number, min: number, max: number) => {
      const parsed = Number(input);
      return Number.isFinite(parsed) ? Math.min(max, Math.max(min, Math.trunc(parsed))) : fallback;
    };
    return {
      maxRows: numberValue(value.maxRows, DEFAULT_SWITCH_MAP_PREFERENCES.maxRows, 1_000, 100_000),
      staleEvidenceThresholdMs: numberValue(
        value.staleEvidenceThresholdMs,
        DEFAULT_SWITCH_MAP_PREFERENCES.staleEvidenceThresholdMs,
        0,
        86_400_000,
      ),
      snapshotRetention: numberValue(
        value.snapshotRetention,
        DEFAULT_SWITCH_MAP_PREFERENCES.snapshotRetention,
        1,
        100,
      ),
      includeLowConfidence: value.includeLowConfidence !== false,
    };
  } catch {
    return { ...DEFAULT_SWITCH_MAP_PREFERENCES };
  }
}

export function readCiscoSnapshotPreferences(raw: string | null): CiscoSnapshotPreferences {
  if (!raw)
    return {
      ...DEFAULT_CISCO_SNAPSHOT_PREFERENCES,
      enabledSections: [...DEFAULT_CISCO_SNAPSHOT_PREFERENCES.enabledSections],
    };
  try {
    const value = JSON.parse(raw) as Partial<CiscoSnapshotPreferences>;
    const numberValue = (input: unknown, fallback: number, min: number, max: number) => {
      const parsed = Number(input);
      return Number.isFinite(parsed) ? Math.min(max, Math.max(min, Math.trunc(parsed))) : fallback;
    };
    const validSections = new Set<CiscoSnapshotCollectorSection>(
      DEFAULT_CISCO_SNAPSHOT_PREFERENCES.enabledSections,
    );
    const enabledSections = Array.isArray(value.enabledSections)
      ? [
          ...new Set(
            value.enabledSections.filter((section): section is CiscoSnapshotCollectorSection =>
              validSections.has(section),
            ),
          ),
        ]
      : [...DEFAULT_CISCO_SNAPSHOT_PREFERENCES.enabledSections];
    return {
      enabledSections,
      maxRows: numberValue(value.maxRows, DEFAULT_CISCO_SNAPSHOT_PREFERENCES.maxRows, 100, 100_000),
      sectionTimeoutMs: numberValue(
        value.sectionTimeoutMs,
        DEFAULT_CISCO_SNAPSHOT_PREFERENCES.sectionTimeoutMs,
        1_000,
        120_000,
      ),
      snapshotRetention: numberValue(
        value.snapshotRetention,
        DEFAULT_CISCO_SNAPSHOT_PREFERENCES.snapshotRetention,
        1,
        100,
      ),
      includeRawOids: value.includeRawOids !== false,
      volatileDiffThreshold: numberValue(
        value.volatileDiffThreshold,
        DEFAULT_CISCO_SNAPSHOT_PREFERENCES.volatileDiffThreshold,
        0,
        100,
      ),
    };
  } catch {
    return {
      ...DEFAULT_CISCO_SNAPSHOT_PREFERENCES,
      enabledSections: [...DEFAULT_CISCO_SNAPSHOT_PREFERENCES.enabledSections],
    };
  }
}

export function readMibWorkspacePreferences(raw: string | null): MibWorkspacePreferences {
  if (!raw) return { ...DEFAULT_MIB_WORKSPACE_PREFERENCES };
  try {
    const value = JSON.parse(raw) as Partial<MibWorkspacePreferences>;
    const numberValue = (input: unknown, fallback: number, min: number, max: number) => {
      const parsed = Number(input);
      return Number.isFinite(parsed) ? Math.min(max, Math.max(min, Math.trunc(parsed))) : fallback;
    };
    return {
      autosaveDelayMs: numberValue(
        value.autosaveDelayMs,
        DEFAULT_MIB_WORKSPACE_PREFERENCES.autosaveDelayMs,
        0,
        5_000,
      ),
      revisionRetention: numberValue(
        value.revisionRetention,
        DEFAULT_MIB_WORKSPACE_PREFERENCES.revisionRetention,
        5,
        30,
      ),
      nativeEditorLimitBytes: numberValue(
        value.nativeEditorLimitBytes,
        DEFAULT_MIB_WORKSPACE_PREFERENCES.nativeEditorLimitBytes,
        16 * 1024,
        256 * 1024,
      ),
      includeDescriptions: value.includeDescriptions === true,
      lineWrapping: value.lineWrapping === true,
      tabIndents: value.tabIndents === true,
    };
  } catch {
    return { ...DEFAULT_MIB_WORKSPACE_PREFERENCES };
  }
}

let configuredThemeStorage = browserThemeStorage();
let themePreferenceRevision = 0;
let packetConsolePlacementRevision = 0;
let mibWorkspacePreferenceRevision = 0;
let switchMapPreferenceRevision = 0;
let ciscoSnapshotPreferenceRevision = 0;
let motionPreferenceRevision = 0;
let motionStorageGeneration = 0;

/**
 * Screenshot tooling sets `__MIBBEACON_MOTION_MODE__` before the bundle runs so that
 * captures and visual-regression runs always render without motion.
 */
function readHarnessMotion(): { capture: boolean; visualRegression: boolean } {
  const mode = (globalThis as { __MIBBEACON_MOTION_MODE__?: unknown }).__MIBBEACON_MOTION_MODE__;
  return { capture: mode === 'capture', visualRegression: mode === 'visual-regression' };
}

function motionEnvironmentFromState(
  state: Pick<
    AppState,
    'motionSystemReducedMotion' | 'motionCaptureMode' | 'motionVisualRegressionMode'
  >,
): MotionEnvironment {
  return {
    systemReducedMotion: state.motionSystemReducedMotion,
    capture: state.motionCaptureMode,
    visualRegression: state.motionVisualRegressionMode,
  };
}

function readStoredPreference(key: string): string | null {
  try {
    const value = configuredThemeStorage?.getItem(key);
    return typeof value === 'string' ? value : null;
  } catch {
    return null;
  }
}

function writeUiPreference(key: string, value: string): void {
  // The value stays applied for this session; a failed write is shown, not hidden.
  const report = (cause: unknown) =>
    queueMicrotask(() =>
      useAppStore.setState({
        preferenceSaveError:
          cause === null ? null : cause instanceof Error ? cause.message : String(cause),
      }),
    );
  try {
    const result = configuredThemeStorage?.setItem(key, value);
    if (result && 'then' in result) void result.then(() => report(null), report);
    else report(null);
  } catch (cause) {
    report(cause);
  }
}

function persistInstalledThemes(themes: ThemeDescriptor[]): void {
  writeUiPreference(THEME_STORAGE_KEYS.installed, JSON.stringify(themes));
}

async function storedValue(storage: ThemeStorageAdapter | undefined, key: string) {
  try {
    return (await storage?.getItem(key)) ?? null;
  } catch {
    return null;
  }
}

export async function configureThemeStorage(storage?: ThemeStorageAdapter): Promise<void> {
  configuredThemeStorage = storage ?? browserThemeStorage();
  const motionReadGeneration = ++motionStorageGeneration;
  const revision = themePreferenceRevision;
  const placementRevision = packetConsolePlacementRevision;
  const mibWorkspaceRevision = mibWorkspacePreferenceRevision;
  const switchMapRevision = switchMapPreferenceRevision;
  const ciscoSnapshotRevision = ciscoSnapshotPreferenceRevision;
  const motionRevision = motionPreferenceRevision;
  const [
    mode,
    light,
    dark,
    density,
    installed,
    openVsxEnabled,
    locale,
    notifyTraps,
    notifyWatches,
    monitoringExports,
    switchMap,
    ciscoSnapshot,
    mibWorkspace,
    motion,
    resultLimit,
    consolePlacement,
  ] = await Promise.all([
    storedValue(configuredThemeStorage, THEME_STORAGE_KEYS.mode),
    storedValue(configuredThemeStorage, THEME_STORAGE_KEYS.light),
    storedValue(configuredThemeStorage, THEME_STORAGE_KEYS.dark),
    storedValue(configuredThemeStorage, THEME_STORAGE_KEYS.density),
    storedValue(configuredThemeStorage, THEME_STORAGE_KEYS.installed),
    storedValue(configuredThemeStorage, THEME_STORAGE_KEYS.openVsxEnabled),
    storedValue(configuredThemeStorage, LOCALE_STORAGE_KEY),
    storedValue(configuredThemeStorage, 'mibbeacon:notifications:trap-rules'),
    storedValue(configuredThemeStorage, 'mibbeacon:notifications:watch-alerts'),
    storedValue(configuredThemeStorage, 'mibbeacon:monitoring-exports:v1'),
    storedValue(configuredThemeStorage, 'mibbeacon:switch-map:v1'),
    storedValue(configuredThemeStorage, 'mibbeacon:cisco-snapshot:v1'),
    storedValue(configuredThemeStorage, 'mibbeacon:mib-workspace:v1'),
    storedValue(configuredThemeStorage, MOTION_STORAGE_KEY),
    storedValue(configuredThemeStorage, QUERY_RESULT_LIMIT_KEY),
    storedValue(configuredThemeStorage, PACKET_CONSOLE_PLACEMENT_KEY),
  ]);
  const themes = parseStoredThemes(installed);
  const placement = PACKET_CONSOLE_PLACEMENTS.find((value) => value === consolePlacement);
  const installedIds = new Set(themes.map(({ id }) => id));
  const validLight =
    getCodeOssDefaultTheme(light ?? '')?.scheme === 'light' ||
    (light != null && installedIds.has(light));
  const validDark =
    getCodeOssDefaultTheme(dark ?? '')?.scheme === 'dark' ||
    (dark != null && installedIds.has(dark));
  const currentState = useAppStore.getState();
  const persistedMotionPreference = parseMotionPreference(motion);
  const shouldApplyMotion = motionReadGeneration === motionStorageGeneration;
  const shouldApplyPersistedMotion =
    shouldApplyMotion && motionRevision === motionPreferenceRevision;
  useAppStore.setState({
    installedThemes: themes,
    themesHydrated: true,
    ...(placement && placementRevision === packetConsolePlacementRevision
      ? { packetConsolePlacement: placement }
      : {}),
    ...(resultLimit ? { queryResultLimit: parseQueryResultLimit(resultLimit) } : {}),
    ...(shouldApplyMotion
      ? {
          motionHydrated: true,
          ...(shouldApplyPersistedMotion
            ? {
                motionPreference: persistedMotionPreference,
                motionResolution: resolveMotion(
                  persistedMotionPreference,
                  motionEnvironmentFromState(currentState),
                ),
              }
            : {}),
        }
      : {}),
    ...(revision === themePreferenceRevision
      ? {
          themeMode: mode === 'system' || mode === 'light' || mode === 'dark' ? mode : 'system',
          densityMode:
            density === 'auto' || density === 'compact' || density === 'comfortable'
              ? density
              : 'auto',
          lightThemeId: validLight ? light! : DEFAULT_LIGHT_THEME_ID,
          darkThemeId: validDark ? dark! : DEFAULT_DARK_THEME_ID,
          openVsxThemeCatalogEnabled: isOpenVsxCatalogEnabled(openVsxEnabled),
          localePreference: parseLocalePreference(locale),
          localeHydrated: true,
          notificationPreferences: {
            trapRules: notifyTraps === 'true',
            watchAlerts: notifyWatches === 'true',
          },
          monitoringExportPreferences: readMonitoringExportPreferences(monitoringExports),
          ...(switchMapRevision === switchMapPreferenceRevision
            ? { switchMapPreferences: readSwitchMapPreferences(switchMap) }
            : {}),
          ...(ciscoSnapshotRevision === ciscoSnapshotPreferenceRevision
            ? { ciscoSnapshotPreferences: readCiscoSnapshotPreferences(ciscoSnapshot) }
            : {}),
          ...(mibWorkspaceRevision === mibWorkspacePreferenceRevision
            ? { mibWorkspacePreferences: readMibWorkspacePreferences(mibWorkspace) }
            : {}),
        }
      : {}),
  });
}

const toastTimers = new Map<string, ReturnType<typeof setTimeout>>();
let toastSeq = 0;
function clearToastTimer(id: string): void {
  const handle = toastTimers.get(id);
  if (handle != null) {
    clearTimeout(handle);
    toastTimers.delete(id);
  }
}

function fileImportReopenMessage(
  state: Pick<AppState, 'importStatus' | 'lastImport'>,
  terminal: ResolverOperationState,
): string {
  const failure = state.importStatus?.failures[0];
  const detail = failure
    ? `${failure.module ? `${failure.module}: ` : ''}${failure.message}`
    : state.lastImport?.errors[0]?.message;
  return detail
    ? `Import ${terminal} — ${detail}. Review your original selection and try again.`
    : `Import ${terminal}. Review your original selection and try again.`;
}

const initialMotionPreference = parseMotionPreference(readStoredPreference(MOTION_STORAGE_KEY));
const initialMotionSystemReducedMotion = readSystemReducedMotion();
const harnessMotion = readHarnessMotion();

export const useAppStore = create<AppState>((set) => ({
  tab: 'browse',
  setTab: (tab) => set({ tab }),
  preferenceSaveError: null,
  themeMode: readUiPreference('mibbeacon:theme', ['system', 'light', 'dark'], 'system'),
  lightThemeId: readStoredPreference(THEME_STORAGE_KEYS.light)?.trim() || DEFAULT_LIGHT_THEME_ID,
  darkThemeId: readStoredPreference(THEME_STORAGE_KEYS.dark)?.trim() || DEFAULT_DARK_THEME_ID,
  installedThemes: parseStoredThemes(readStoredPreference(THEME_STORAGE_KEYS.installed)),
  themesHydrated: Boolean(configuredThemeStorage),
  openVsxThemeCatalogEnabled: isOpenVsxCatalogEnabled(
    readStoredPreference(THEME_STORAGE_KEYS.openVsxEnabled),
  ),
  packetConsolePlacement: readUiPreference(
    PACKET_CONSOLE_PLACEMENT_KEY,
    PACKET_CONSOLE_PLACEMENTS,
    'auto',
  ),
  densityMode: readUiPreference('mibbeacon:density', ['auto', 'compact', 'comfortable'], 'auto'),
  motionPreference: initialMotionPreference,
  motionSystemReducedMotion: initialMotionSystemReducedMotion,
  motionResolution: resolveMotion(initialMotionPreference, {
    systemReducedMotion: initialMotionSystemReducedMotion,
    ...harnessMotion,
  }),
  motionCaptureMode: harnessMotion.capture,
  motionVisualRegressionMode: harnessMotion.visualRegression,
  motionHydrated: Boolean(configuredThemeStorage),
  localePreference: parseLocalePreference(readStoredPreference(LOCALE_STORAGE_KEY)),
  localeHydrated: Boolean(configuredThemeStorage),
  queryResultLimit: parseQueryResultLimit(readStoredPreference(QUERY_RESULT_LIMIT_KEY)),
  patternTraceColor: normalizePatternTraceColor(
    readStoredPreference('mibbeacon:pattern-trace-color'),
  ),
  graphRange: parseGraphRange(readStoredPreference('mibbeacon:graph-range')),
  notificationPreferences: {
    trapRules: readStoredPreference('mibbeacon:notifications:trap-rules') === 'true',
    watchAlerts: readStoredPreference('mibbeacon:notifications:watch-alerts') === 'true',
  },
  monitoringExportPreferences: readMonitoringExportPreferences(
    readStoredPreference('mibbeacon:monitoring-exports:v1'),
  ),
  switchMapPreferences: readSwitchMapPreferences(readStoredPreference('mibbeacon:switch-map:v1')),
  ciscoSnapshotPreferences: readCiscoSnapshotPreferences(
    readStoredPreference('mibbeacon:cisco-snapshot:v1'),
  ),
  mibWorkspacePreferences: readMibWorkspacePreferences(
    readStoredPreference('mibbeacon:mib-workspace:v1'),
  ),
  mibWorkspaceOpen: false,
  setThemeMode: (themeMode) => {
    themePreferenceRevision += 1;
    writeUiPreference('mibbeacon:theme', themeMode);
    set({ themeMode });
  },
  setThemeForScheme: (scheme, themeId) => {
    themePreferenceRevision += 1;
    writeUiPreference(`mibbeacon:theme-${scheme}`, themeId);
    set(scheme === 'dark' ? { darkThemeId: themeId } : { lightThemeId: themeId });
  },
  installThemes: (themes) => {
    themePreferenceRevision += 1;
    return set((state) => {
      const byId = new Map(state.installedThemes.map((theme) => [theme.id, theme]));
      for (const theme of themes) if (theme.source === 'imported') byId.set(theme.id, theme);
      const installedThemes = [...byId.values()].slice(-50);
      persistInstalledThemes(installedThemes);
      return { installedThemes };
    });
  },
  removeTheme: (themeId) => {
    themePreferenceRevision += 1;
    return set((state) => {
      const installedThemes = state.installedThemes.filter(({ id }) => id !== themeId);
      persistInstalledThemes(installedThemes);
      const patch: Partial<AppState> = { installedThemes };
      if (state.lightThemeId === themeId) {
        patch.lightThemeId = DEFAULT_LIGHT_THEME_ID;
        writeUiPreference(THEME_STORAGE_KEYS.light, DEFAULT_LIGHT_THEME_ID);
      }
      if (state.darkThemeId === themeId) {
        patch.darkThemeId = DEFAULT_DARK_THEME_ID;
        writeUiPreference(THEME_STORAGE_KEYS.dark, DEFAULT_DARK_THEME_ID);
      }
      return patch;
    });
  },
  setOpenVsxThemeCatalogEnabled: (openVsxThemeCatalogEnabled) => {
    themePreferenceRevision += 1;
    writeUiPreference(THEME_STORAGE_KEYS.openVsxEnabled, String(openVsxThemeCatalogEnabled));
    set({ openVsxThemeCatalogEnabled });
  },
  setPacketConsolePlacement: (packetConsolePlacement) => {
    packetConsolePlacementRevision += 1;
    writeUiPreference(PACKET_CONSOLE_PLACEMENT_KEY, packetConsolePlacement);
    set({ packetConsolePlacement });
  },
  setDensityMode: (densityMode) => {
    themePreferenceRevision += 1;
    writeUiPreference('mibbeacon:density', densityMode);
    set({ densityMode });
  },
  setMotionPreference: (motionPreference) => {
    motionPreferenceRevision += 1;
    writeUiPreference(MOTION_STORAGE_KEY, serializeMotionPreference(motionPreference));
    set((state) => ({
      motionPreference,
      motionResolution: resolveMotion(motionPreference, motionEnvironmentFromState(state)),
    }));
  },
  setMotionSystemReducedMotion: (motionSystemReducedMotion) =>
    set((state) => ({
      motionSystemReducedMotion,
      motionResolution: resolveMotion(
        state.motionPreference,
        motionEnvironmentFromState({ ...state, motionSystemReducedMotion }),
      ),
    })),
  setMotionCaptureMode: (motionCaptureMode) =>
    set((state) => ({
      motionCaptureMode,
      motionResolution: resolveMotion(
        state.motionPreference,
        motionEnvironmentFromState({ ...state, motionCaptureMode }),
      ),
    })),
  setMotionVisualRegressionMode: (motionVisualRegressionMode) =>
    set((state) => ({
      motionVisualRegressionMode,
      motionResolution: resolveMotion(
        state.motionPreference,
        motionEnvironmentFromState({ ...state, motionVisualRegressionMode }),
      ),
    })),
  setMonitoringExportPreferences: (patch) => {
    set((state) => {
      const next = readMonitoringExportPreferences(
        JSON.stringify({ ...state.monitoringExportPreferences, ...patch }),
      );
      writeUiPreference('mibbeacon:monitoring-exports:v1', JSON.stringify(next));
      return { monitoringExportPreferences: next };
    });
  },
  setSwitchMapPreferences: (patch) => {
    switchMapPreferenceRevision += 1;
    set((state) => {
      const next = readSwitchMapPreferences(
        JSON.stringify({ ...state.switchMapPreferences, ...patch }),
      );
      writeUiPreference('mibbeacon:switch-map:v1', JSON.stringify(next));
      return { switchMapPreferences: next };
    });
  },
  setCiscoSnapshotPreferences: (patch) => {
    ciscoSnapshotPreferenceRevision += 1;
    set((state) => {
      const next = readCiscoSnapshotPreferences(
        JSON.stringify({ ...state.ciscoSnapshotPreferences, ...patch }),
      );
      writeUiPreference('mibbeacon:cisco-snapshot:v1', JSON.stringify(next));
      return { ciscoSnapshotPreferences: next };
    });
  },
  setMibWorkspacePreferences: (patch) => {
    mibWorkspacePreferenceRevision += 1;
    set((state) => {
      const next = readMibWorkspacePreferences(
        JSON.stringify({ ...state.mibWorkspacePreferences, ...patch }),
      );
      writeUiPreference('mibbeacon:mib-workspace:v1', JSON.stringify(next));
      return { mibWorkspacePreferences: next };
    });
  },
  setMibWorkspaceOpen: (mibWorkspaceOpen) => set({ mibWorkspaceOpen }),
  setLocalePreference: (localePreference) => {
    themePreferenceRevision += 1;
    writeUiPreference(LOCALE_STORAGE_KEY, serializeLocalePreference(localePreference));
    set({ localePreference });
  },
  setPatternTraceColor: (color) => {
    const normalized = normalizePatternTraceColor(color);
    writeUiPreference('mibbeacon:pattern-trace-color', normalized);
    set({ patternTraceColor: normalized });
  },
  setGraphRange: (graphRange) => {
    writeUiPreference('mibbeacon:graph-range', graphRange);
    set({ graphRange });
  },
  setNotificationPreference: (key, enabled) => {
    writeUiPreference(
      `mibbeacon:notifications:${key === 'trapRules' ? 'trap-rules' : 'watch-alerts'}`,
      String(enabled),
    );
    set((state) => ({
      notificationPreferences: { ...state.notificationPreferences, [key]: enabled },
    }));
  },
  packetConsoleOpen: false,
  packetFeedPaused: false,
  packetEvents: [],
  packetStatus: null,
  setPacketConsoleOpen: (packetConsoleOpen) => set({ packetConsoleOpen }),
  setPacketFeedPaused: (packetFeedPaused) => set({ packetFeedPaused }),
  setPacketEvents: (packetEvents) => set({ packetEvents: packetEvents.slice(-500) }),
  addPacketEvent: (event) =>
    set((state) =>
      state.packetFeedPaused ? {} : { packetEvents: upsertPacketTrace(state.packetEvents, event) },
    ),
  addPacketEvents: (events) =>
    set((state) =>
      state.packetFeedPaused
        ? {}
        : { packetEvents: events.reduce(upsertPacketTrace, state.packetEvents) },
    ),
  setPacketStatus: (packetStatus) => set({ packetStatus }),
  clearPacketEvents: () => set({ packetEvents: [] }),

  expanded: {},
  childrenCache: {},
  moduleFocus: null,
  selected: null,
  search: '',
  hits: [],
  searchPhase: 'idle',
  searchError: null,
  browserConsoleOpen: false,
  browserImportOpen: false,
  liveMibScopeOid: null,
  setExpanded: (oid, open) => set((s) => ({ expanded: { ...s.expanded, [oid]: open } })),
  setChildren: (oid, children) =>
    set((s) => ({ childrenCache: { ...s.childrenCache, [oid]: children } })),
  setModuleFocus: (moduleFocus) => set({ moduleFocus }),
  clearChildrenCache: () => set({ childrenCache: {}, expanded: {} }),
  setSelected: (selected) => set({ selected }),
  setSearch: (search) => set({ search }),
  setHits: (hits) => set({ hits }),
  setSearchPhase: (searchPhase) => set({ searchPhase }),
  setSearchError: (searchError) => set({ searchError }),
  setBrowserConsoleOpen: (browserConsoleOpen) => set({ browserConsoleOpen }),
  setBrowserImportOpen: (browserImportOpen) => set({ browserImportOpen }),
  setLiveMibScopeOid: (liveMibScopeOid) => set({ liveMibScopeOid }),

  agent: defaultAgent,
  agentProfiles: [],
  agentGroups: [],
  selectedAgentId: null,
  selectedAgentGroupId: null,
  queryGroupMode: false,
  agentOperationStatuses: {},
  operationPduLog: [],
  rawPduOpen: false,
  tableView: null,
  oid: '1.3.6.1.2.1',
  oidName: null,
  results: [],
  running: null,
  walkStart: 0,
  stats: { count: 0, batches: 0, ms: 0 },
  resultsGap: null,
  queryError: null,
  queryOperation: 'get',
  queryPane: 'setup',
  setDraft: { oid: '1.3.6.1.2.1.1.5.0', type: 'OctetString', value: '' },
  setStaging: [],
  setPreviousValues: [],
  setReview: false,
  queryTabs: [],
  activeQueryTabId: null,
  setAgent: (patch) => set((s) => ({ agent: { ...s.agent, ...patch }, selectedAgentId: null })),
  setV3: (patch) =>
    set((s) => ({
      agent: { ...s.agent, v3: { ...s.agent.v3, ...patch } },
      selectedAgentId: null,
    })),
  setAgentProfiles: (agentProfiles) => set({ agentProfiles }),
  setAgentGroups: (agentGroups) => set({ agentGroups }),
  selectAgentProfile: (profile) =>
    set((s) =>
      profile
        ? {
            selectedAgentId: profile.id,
            agent: {
              host: profile.host,
              port: String(profile.port),
              transport: profile.transport,
              version: profile.version,
              timeoutMs: String(profile.timeoutMs),
              retries: String(profile.retries),
              getBulkNonRepeaters: String(profile.getBulkNonRepeaters),
              getBulkMaxRepetitions: String(profile.getBulkMaxRepetitions),
              community: '',
              v3: {
                user: profile.v3?.user ?? '',
                level: profile.v3?.level ?? 'authPriv',
                authProtocol: profile.v3?.authProtocol ?? 'sha256',
                authKey: '',
                privProtocol: profile.v3?.privProtocol ?? 'aes',
                privKey: '',
                context: profile.v3?.context ?? '',
                contextEngineId: profile.v3?.contextEngineId ?? '',
              },
            },
          }
        : { selectedAgentId: null, agent: { ...s.agent } },
    ),
  selectAgentGroup: (selectedAgentGroupId) => set({ selectedAgentGroupId }),
  setQueryGroupMode: (queryGroupMode) => set({ queryGroupMode }),
  setAgentOperationStatus: (agentId, status) =>
    set((state) => ({
      agentOperationStatuses: { ...state.agentOperationStatuses, [agentId]: status },
    })),
  clearAgentOperationStatuses: () => set({ agentOperationStatuses: {} }),
  appendOperationPdu: (entry) =>
    set((state) => ({ operationPduLog: [...state.operationPduLog, entry].slice(-200) })),
  appendOperationPdus: (entries) =>
    set((state) => ({ operationPduLog: state.operationPduLog.concat(entries).slice(-200) })),
  clearOperationPduLog: () => set({ operationPduLog: [] }),
  setRawPduOpen: (rawPduOpen) => set({ rawPduOpen }),
  setTableView: (tableView) => set({ tableView }),
  setTableViewColumns: (selectedColumnOids) =>
    set((state) => ({
      tableView: state.tableView ? { ...state.tableView, selectedColumnOids } : null,
    })),
  setTableViewRotate: (rotate) =>
    set((state) => ({ tableView: state.tableView ? { ...state.tableView, rotate } : null })),
  setTableViewPollMs: (pollMs) =>
    set((state) => ({ tableView: state.tableView ? { ...state.tableView, pollMs } : null })),
  setOid: (oid) => set({ oid }),
  setOidName: (oidName) => set({ oidName }),
  setResults: (results) => set({ results, resultsGap: null }),
  appendResults: (batch) =>
    set((s) => {
      const { results, dropped } = retainResults(s.results, batch, s.queryResultLimit);
      return { results, ...(dropped ? { resultsGap: 'limit' as const } : {}) };
    }),
  setResultsGap: (resultsGap) => set({ resultsGap }),
  setQueryResultLimit: (value) => {
    const queryResultLimit = parseQueryResultLimit(value);
    set({ queryResultLimit });
    writeUiPreference(QUERY_RESULT_LIMIT_KEY, String(queryResultLimit));
  },
  setRunning: (running, start = 0) => set({ running, walkStart: start }),
  setStats: (stats) => set({ stats }),
  setQueryError: (queryError) => set({ queryError }),
  setQueryOperation: (queryOperation) => set({ queryOperation, setReview: false }),
  setQueryPane: (queryPane) => set({ queryPane }),
  updateSetDraft: (patch) =>
    set((s) => ({ setDraft: { ...s.setDraft, ...patch }, setReview: false })),
  addSetDraftToStaging: () =>
    set((state) => ({
      setStaging: [...state.setStaging, { ...state.setDraft }],
      setReview: false,
      setPreviousValues: [],
    })),
  updateStagedVarbind: (index, patch) =>
    set((state) => ({
      setStaging: state.setStaging.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...patch } : item,
      ),
      setReview: false,
      setPreviousValues: [],
    })),
  removeStagedVarbind: (index) =>
    set((state) => ({
      setStaging: state.setStaging.filter((_, itemIndex) => itemIndex !== index),
      setReview: false,
      setPreviousValues: [],
    })),
  clearSetStaging: () => set({ setStaging: [], setPreviousValues: [], setReview: false }),
  setSetPreviousValues: (setPreviousValues) => set({ setPreviousValues }),
  setSetReview: (setReview) => set({ setReview }),
  saveQueryResultTab: (title) =>
    set((state) => {
      const id = `result-${Date.now()}-${state.queryTabs.length}`;
      const tab: QueryResultTab = {
        id,
        title,
        results: [...state.results],
        stats: { ...state.stats },
        gap: state.resultsGap,
        pinned: false,
        createdAt: Date.now(),
      };
      return { queryTabs: [...state.queryTabs, tab].slice(-20), activeQueryTabId: id };
    }),
  selectQueryResultTab: (id) =>
    set((state) => {
      const tab = state.queryTabs.find((item) => item.id === id);
      return tab
        ? {
            activeQueryTabId: id,
            results: [...tab.results],
            stats: { ...tab.stats },
            resultsGap: tab.gap ?? null,
          }
        : {};
    }),
  closeQueryResultTab: (id) =>
    set((state) => {
      const queryTabs = state.queryTabs.filter((tab) => tab.id !== id || tab.pinned);
      const active =
        state.activeQueryTabId === id
          ? (queryTabs[queryTabs.length - 1] ?? null)
          : (queryTabs.find((tab) => tab.id === state.activeQueryTabId) ?? null);
      return {
        queryTabs,
        activeQueryTabId: active?.id ?? null,
        ...(active
          ? {
              results: [...active.results],
              stats: { ...active.stats },
              resultsGap: active.gap ?? null,
            }
          : {}),
      };
    }),
  toggleQueryResultTabPin: (id) =>
    set((state) => ({
      queryTabs: state.queryTabs.map((tab) =>
        tab.id === id ? { ...tab, pinned: !tab.pinned } : tab,
      ),
    })),

  receiver: { running: false },
  records: [],
  trapQuery: {},
  trapHasMore: false,
  unreadTrapCount: 0,
  setReceiver: (receiver) => set({ receiver }),
  setTrapRecords: (records, page) =>
    set({
      records,
      trapQuery: page?.query ?? {},
      trapHasMore: page?.hasMore ?? false,
      unreadTrapCount: records.filter((item) => !item.readAt).length,
    }),
  addTrap: (rec) =>
    set((s) => {
      const unreadTrapCount = s.unreadTrapCount + (rec.readAt ? 0 : 1);
      if (!matchesTrapQuery(rec, s.trapQuery)) return { unreadTrapCount };
      const next = [rec, ...s.records];
      const window = Math.max(TRAP_LIVE_WINDOW, s.records.length);
      return next.length > window
        ? { records: next.slice(0, window), trapHasMore: true, unreadTrapCount }
        : { records: next, unreadTrapCount };
    }),
  markTrapRead: (id, read = true) =>
    set((state) => {
      const record = state.records.find((item) => item.id === id);
      if (!record || Boolean(record.readAt) === read) return {};
      return {
        records: state.records.map((item) =>
          item.id === id
            ? { ...item, ...(read ? { readAt: Date.now() } : { readAt: undefined }) }
            : item,
        ),
        unreadTrapCount: Math.max(0, state.unreadTrapCount + (read ? -1 : 1)),
      };
    }),
  removeTrap: (id) =>
    set((state) => {
      const record = state.records.find((item) => item.id === id);
      return {
        records: state.records.filter((item) => item.id !== id),
        unreadTrapCount: Math.max(0, state.unreadTrapCount - (record && !record.readAt ? 1 : 0)),
      };
    }),
  clearTraps: () => set({ records: [], unreadTrapCount: 0 }),
  trapMode: 'receive',
  trapComposerOpen: false,
  notification: defaultNotification,
  notificationAgentId: null,
  notificationAgentPort: '162',
  sendBusy: false,
  sendError: null,
  sendHistory: [],
  setTrapMode: (trapMode) => set({ trapMode }),
  setTrapComposerOpen: (trapComposerOpen) => set({ trapComposerOpen }),
  updateNotification: (patch) => set((s) => ({ notification: { ...s.notification, ...patch } })),
  setNotificationAgentId: (notificationAgentId) => set({ notificationAgentId }),
  setNotificationAgentPort: (notificationAgentPort) => set({ notificationAgentPort }),
  setNotificationVarbinds: (varbinds) =>
    set((s) => ({ notification: { ...s.notification, varbinds } })),
  setSendBusy: (sendBusy) => set({ sendBusy }),
  setSendError: (sendError) => set({ sendError }),
  addSendHistory: (item) => set((s) => ({ sendHistory: [item, ...s.sendHistory].slice(0, 20) })),

  modules: [],
  importBusy: false,
  lastImport: null,
  importHandle: null,
  importStatus: null,
  importProgress: [],
  importCompleted: 0,
  importTotal: 0,
  fileImportDraft: null,
  setModules: (modules) => set({ modules }),
  setImportBusy: (importBusy) => set({ importBusy }),
  setLastImport: (lastImport) => set({ lastImport }),
  beginImport: (importHandle) =>
    set({
      importHandle,
      importBusy: true,
      importStatus: null,
      importProgress: [],
      importCompleted: 0,
      importTotal: 0,
      lastImport: null,
    }),
  setImportStatus: (importStatus) => set({ importStatus }),
  addImportProgress: (item) =>
    set((s) => ({ importProgress: [...s.importProgress, item].slice(-80) })),
  setImportCounts: (importCompleted, importTotal) => set({ importCompleted, importTotal }),
  finishImport: (importStatus, lastImport) => {
    set({ importStatus, lastImport, importBusy: false, importHandle: null });
    const loaded = lastImport?.loaded.length ?? 0;
    const failed = lastImport?.errors.length ?? 0;
    const toast = useAppStore.getState().pushToast;
    switch (importStatus.state) {
      case 'done':
        toast({ tone: 'success', message: translateNow('shellUi.import.done', { count: loaded }) });
        break;
      case 'partial':
        toast({
          tone: 'warn',
          message: translateNow('shellUi.import.partial', { count: loaded, failed }),
        });
        break;
      case 'incomplete':
        toast({
          tone: 'warn',
          message: translateNow('shellUi.import.incomplete'),
        });
        break;
      case 'expired':
        toast({ tone: 'warn', message: translateNow('shellUi.import.expired') });
        break;
      case 'error':
        toast({
          tone: 'error',
          message: lastImport?.errors[0]?.message ?? translateNow('shellUi.import.failed'),
        });
        break;
      // 'cancelled' is user-initiated; stay quiet.
    }
  },
  setFileImportDraft: (fileImportDraft) =>
    set({
      fileImportDraft,
      ...(fileImportDraft?.visible ? { browserImportOpen: false } : {}),
    }),
  updateFileImportDraft: (patch) =>
    set((state) => ({
      fileImportDraft: state.fileImportDraft ? { ...state.fileImportDraft, ...patch } : null,
    })),
  acceptFileImportDraft: (handleId) =>
    set((state) => {
      const draft = state.fileImportDraft;
      if (!draft) return {};
      const terminal = state.importStatus?.handleId === handleId ? state.importStatus.state : null;
      if (terminal === 'done') return { fileImportDraft: null };
      if (
        terminal &&
        ['partial', 'incomplete', 'error', 'cancelled', 'expired'].includes(terminal)
      ) {
        return {
          fileImportDraft: {
            ...draft,
            handleId: null,
            visible: true,
            reopenMessage: fileImportReopenMessage(state, terminal),
          },
        };
      }
      return { fileImportDraft: { ...draft, handleId, visible: false, reopenMessage: undefined } };
    }),
  settleFileImportDraft: (handleId, terminal) =>
    set((state) => {
      const draft = state.fileImportDraft;
      if (!draft || draft.handleId !== handleId) return {};
      if (terminal === 'done') return { fileImportDraft: null };
      if (['partial', 'incomplete', 'error', 'cancelled', 'expired'].includes(terminal)) {
        return {
          fileImportDraft: {
            ...draft,
            handleId: null,
            visible: true,
            reopenMessage: fileImportReopenMessage(state, terminal),
          },
        };
      }
      return {};
    }),

  resolverSettings: null,
  resolverSources: [],
  resolverCache: null,
  resolverHistory: [],
  resolverError: null,
  consent: null,
  consentQueue: [],
  sourceTestHandles: {},
  sourceTestResults: {},
  sourcePreviewHandle: null,
  sourcePreview: null,
  lookupHandles: {},
  oidLookups: {},
  vendorMibBrowseHandles: {},
  vendorMibBrowses: {},
  resetEngineSessionTransientState: () =>
    set((state) => ({
      running: null,
      walkStart: 0,
      moduleFocus: null,
      selected: null,
      expanded: {},
      hits: [],
      childrenCache: {},
      searchPhase: 'idle',
      searchError: null,
      agentOperationStatuses: {},
      operationPduLog: [],
      // Saved result tabs hold rows of the previous session: keeping them would show
      // empty tabs and carry data across tenants.
      queryTabs: [],
      activeQueryTabId: null,
      results: [],
      resultsGap: null,
      stats: { count: 0, batches: 0, ms: 0 },
      queryError: null,
      sendBusy: false,
      sendError: null,
      sendHistory: [],
      oidName: null,
      setPreviousValues: [],
      setReview: false,
      tableView: null,
      importBusy: false,
      lastImport: null,
      importHandle: null,
      importStatus: null,
      importProgress: [],
      importCompleted: 0,
      importTotal: 0,
      fileImportDraft: state.fileImportDraft
        ? { ...state.fileImportDraft, handleId: null, visible: true }
        : null,
      consent: null,
      consentQueue: [],
      sourceTestHandles: {},
      sourceTestResults: {},
      sourcePreviewHandle: null,
      sourcePreview: null,
      lookupHandles: {},
      oidLookups: {},
      vendorMibBrowseHandles: {},
      vendorMibBrowses: {},
    })),
  setResolverSettings: (resolverSettings) => set({ resolverSettings }),
  setResolverSources: (resolverSources) => set({ resolverSources }),
  setResolverCache: (resolverCache) => set({ resolverCache }),
  setResolverHistory: (resolverHistory) => set({ resolverHistory }),
  setResolverError: (resolverError) => set({ resolverError }),
  enqueueConsent: (prompt) =>
    set((s) => {
      if (s.consent?.handleId === prompt.handleId) return { consent: prompt };
      if (s.consentQueue.some((item) => item.handleId === prompt.handleId)) return {};
      return s.consent ? { consentQueue: [...s.consentQueue, prompt] } : { consent: prompt };
    }),
  dismissConsent: (handleId) =>
    set((s) => {
      const remaining = s.consentQueue.filter((item) => item.handleId !== handleId);
      if (s.consent?.handleId !== handleId) return { consentQueue: remaining };
      return { consent: remaining[0] ?? null, consentQueue: remaining.slice(1) };
    }),
  setSourceTestHandle: (sourceId, handleId) =>
    set((s) => ({
      sourceTestHandles: { ...s.sourceTestHandles, [sourceId]: handleId },
      sourceTestResults: {
        ...s.sourceTestResults,
        [sourceId]: { state: 'started' },
      },
    })),
  finishSourceTest: (sourceId, state) =>
    set((s) => {
      const handles = { ...s.sourceTestHandles };
      delete handles[sourceId];
      return {
        sourceTestHandles: handles,
        sourceTestResults: { ...s.sourceTestResults, [sourceId]: state },
      };
    }),
  beginSourcePreview: (sourcePreviewHandle) =>
    set({ sourcePreviewHandle, sourcePreview: { state: 'started' } }),
  finishSourcePreview: (sourcePreview) => set({ sourcePreview, sourcePreviewHandle: null }),
  clearSourcePreview: () => set({ sourcePreview: null, sourcePreviewHandle: null }),
  beginOidLookup: (oid, handleId) =>
    set((s) => ({
      lookupHandles: { ...s.lookupHandles, [oid]: handleId },
      oidLookups: { ...s.oidLookups, [oid]: { state: 'started' } },
    })),
  finishOidLookup: (oid, state) =>
    set((s) => {
      const handles = { ...s.lookupHandles };
      delete handles[oid];
      return { lookupHandles: handles, oidLookups: { ...s.oidLookups, [oid]: state } };
    }),
  toasts: [],
  pushToast: (input) => {
    const id = `toast-${++toastSeq}`;
    const durationMs = toastDuration(input);
    const item: ToastItem = {
      id,
      tone: input.tone,
      message: input.message,
      actionLabel: input.actionLabel,
      onAction: input.onAction,
      durationMs,
    };
    set((s) => {
      const next = enqueueToast(s.toasts, item);
      const kept = new Set(next.map((t) => t.id));
      // Clear timers for toasts dropped by dedupe or the queue cap.
      for (const t of s.toasts) if (!kept.has(t.id)) clearToastTimer(t.id);
      return { toasts: next };
    });
    if (durationMs > 0) {
      toastTimers.set(
        id,
        setTimeout(() => useAppStore.getState().dismissToast(id), durationMs),
      );
    }
    return id;
  },
  dismissToast: (id) => {
    clearToastTimer(id);
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
  beginVendorMibBrowse: (oid, handleId) =>
    set((s) => ({
      vendorMibBrowseHandles: { ...s.vendorMibBrowseHandles, [oid]: handleId },
      vendorMibBrowses: { ...s.vendorMibBrowses, [oid]: { state: 'started' } },
    })),
  finishVendorMibBrowse: (oid, state) =>
    set((s) => {
      const handles = { ...s.vendorMibBrowseHandles };
      delete handles[oid];
      return {
        vendorMibBrowseHandles: handles,
        vendorMibBrowses: { ...s.vendorMibBrowses, [oid]: state },
      };
    }),
}));
