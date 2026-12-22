import type { EngineEventChannel, EngineEventListener, Unsubscribe } from '../events';
import type {
  AuthProtocol,
  AgentSpec,
  DecodedVarbind,
  NotificationSendRequest,
  NotificationSendResult,
  NotificationPayload,
  SnmpVarbindInput,
  PrivProtocol,
  SecurityLevel,
  SnmpVersion,
} from '../snmp/types';
import type { RowStatusCreateResult } from '../ops/row-status';
import type { TrapReceiverConfig, TrapRecord } from '../snmp/receiver';
import type {
  PacketTraceEvent,
  PacketTraceServiceStatus,
  PacketTraceSettings,
} from '../packet-trace';
import type {
  ImportResult,
  MibFilesInspection,
  MibTextFile,
  MibNodeDetail,
  MibNodeSummary,
  MibSearchHit,
  ModuleInfo,
  ModuleTreeNode,
  ModuleView,
  ResolvedName,
  OidTranslation,
} from '@mibbeacon/smi';
import type {
  IanaEnterpriseRecord,
  OidBaseRecord,
  OidRefRecord,
  SourceBrowseEntry,
  SourceConfig,
} from '@mibbeacon/resolver';
import type { RuntimeTransportHost, Transport } from '@mibbeacon/transport';
import type {
  AutomationEvent,
  AutomationProfile,
  AutomationProfileDraft,
  AutomationProfileTestResult,
  AutomationRun,
  AutomationRunInput,
  AutomationRunState,
  AutomationTrigger,
} from '../automation/types';
import type { DiagnosticSectionId } from '../diagnostics/collectors';
import type { RedactionOptions } from '../diagnostics/redaction';
import type {
  MibWorkspaceCloneInput,
  MibWorkspaceCreateInput,
  MibWorkspaceDocument,
  MibWorkspaceDraftInput,
  MibWorkspaceRevision,
} from '../db/mib-workspace-store';
import type { MibWorkspaceExport, MibWorkspacePreviewResult } from '../mib-workspace-service';
import type {
  ResolverSourceHealthRecord,
  SourceHealthStage,
  SourceHealthState,
} from '../resolver-health';
import type {
  SwitchMapCollectionResult,
  SwitchMapProbeResult,
} from '../tools/switch-map/service';
import type { SwitchMapDiffRow } from '../tools/switch-map/diff';
import type {
  SwitchMapSnapshot,
  SwitchMapSnapshotSummary,
} from '../db/switch-map-store';
import type {
  CiscoSnapshotCollected,
  CiscoSnapshotCollectedSection,
  CiscoSnapshotCollectorSection,
} from '../tools/cisco-snapshot/collectors';
import type { CiscoSnapshotProbeResult } from '../tools/cisco-snapshot/types';
import type {
  CiscoSnapshot,
  CiscoSnapshotSummary,
} from '../db/cisco-snapshot-store';
import type { CiscoSnapshotDiff } from '../tools/cisco-snapshot/diff';
export type { ResolverSourceHealthRecord } from '../resolver-health';
export type {
  MibWorkspaceCloneInput,
  MibWorkspaceCreateInput,
  MibWorkspaceDocument,
  MibWorkspaceDraftInput,
  MibWorkspaceMetadata,
  MibWorkspaceRecovery,
  MibWorkspaceRevision,
  MibWorkspaceRevisionOperation,
  MibWorkspaceSource,
} from '../db/mib-workspace-store';
export type { MibWorkspaceExport, MibWorkspacePreviewResult } from '../mib-workspace-service';
import type {
  MonitoringExportDraft,
  MonitoringExportFormat,
  MonitoringExportValidation,
} from '../exports/monitoring-model';
export type {
  AutomationEvent,
  AutomationProfile,
  AutomationProfileDraft,
  AutomationProfileTestResult,
  AutomationRun,
  AutomationRunInput,
  AutomationRunState,
  AutomationTrigger,
};
/**
 * The single seam between UI and engine (docs/plans/01). Everything is async
 * and structured-clone-safe so it proxies over Electron IPC / WebSocket
 * unchanged. Domains still pending their phase are stubbed.
 */

export interface EngineInfo {
  platform: 'node' | 'react-native';
  host: RuntimeTransportHost;
  engineVersion: string;
  netSnmpVersion: string;
  /** Cipher availability probe (spike S2: is DES usable on this build?). */
  ciphers: { des: boolean; aes128: boolean; aes256: boolean };
  capabilities: EngineCapabilities;
}

export type RuntimeHost = RuntimeTransportHost;

export type CapabilityAvailability =
  | { state: 'available' }
  | { state: 'requires-configuration'; reason: string; settingsTarget: string }
  | { state: 'unavailable'; reason: string; alternative?: string };

export interface EngineCapabilities {
  host: RuntimeHost;
  trapReceive: CapabilityAvailability;
  backgroundRuntime: CapabilityAvailability;
  commandDirect: CapabilityAvailability;
  commandShell: CapabilityAvailability;
  smtp: CapabilityAvailability;
  trapForward: CapabilityAvailability;
  resolverSsh: CapabilityAvailability;
  resolverWebDav: CapabilityAvailability;
  localFileWorkspace: CapabilityAvailability;
  applianceApi: CapabilityAvailability;
  diagnosticsExport: CapabilityAvailability;
}

export interface EngineCapabilitiesConfiguration {
  shellActionsEnabled?: boolean;
  remoteCapabilities?: Omit<EngineCapabilities, 'host'>;
}

const available = (): CapabilityAvailability => ({ state: 'available' });
const unavailable = (reason: string, alternative?: string): CapabilityAvailability => ({
  state: 'unavailable',
  reason,
  ...(alternative ? { alternative } : {}),
});
const requiresConfiguration = (reason: string, settingsTarget: string): CapabilityAvailability => ({
  state: 'requires-configuration',
  reason,
  settingsTarget,
});

/**
 * Derives user-visible runtime capability states from the transport seam.
 * Keep this pure so every host can test the same capability contract without
 * booting SQLite, SNMP, or a platform runtime.
 */
export function buildEngineCapabilities(
  transport: Pick<Transport, 'host' | 'commands'>,
  config: EngineCapabilitiesConfiguration = {},
): EngineCapabilities {
  const { host } = transport;
  if (host === 'cli-remote') {
    return {
      host,
      ...(config.remoteCapabilities ?? {
        trapReceive: unavailable('Waiting for appliance capability registry.'),
        backgroundRuntime: unavailable('Waiting for appliance capability registry.'),
        commandDirect: unavailable('Waiting for appliance capability registry.'),
        commandShell: unavailable('Waiting for appliance capability registry.'),
        smtp: unavailable('Waiting for appliance capability registry.'),
        trapForward: unavailable('Waiting for appliance capability registry.'),
        resolverSsh: unavailable('Waiting for appliance capability registry.'),
        resolverWebDav: unavailable('Waiting for appliance capability registry.'),
        localFileWorkspace: unavailable('Waiting for appliance capability registry.'),
        applianceApi: unavailable('Waiting for appliance capability registry.'),
        diagnosticsExport: unavailable('Waiting for appliance capability registry.'),
      }),
    };
  }

  const localCommand = host === 'desktop-embedded' || host === 'cli-local';
  const appliance = host === 'appliance';
  const daemon = host === 'desktop-daemon';
  const mobile = host === 'android' || host === 'ios';

  return {
    host,
    trapReceive: mobile
      ? unavailable(
          'Background UDP reception is unavailable on mobile.',
          'Use foreground monitoring.',
        )
      : available(),
    backgroundRuntime:
      daemon || appliance
        ? available()
        : host === 'android'
          ? requiresConfiguration(
              'Enable Android background notifications to keep monitoring active.',
              'notifications',
            )
          : host === 'ios'
            ? unavailable('iOS background monitoring is unavailable.', 'Use foreground monitoring.')
            : requiresConfiguration(
                'Configure a background runtime before scheduling monitoring.',
                'runtime',
              ),
    commandDirect: mobile
      ? unavailable('Direct system commands are unavailable on mobile.')
      : available(),
    commandShell:
      config.shellActionsEnabled || (appliance && transport.commands)
        ? available()
        : requiresConfiguration('Shell actions are disabled until explicitly enabled.', 'security'),
    smtp: appliance
      ? available()
      : unavailable('SMTP delivery is available from an appliance runtime.'),
    trapForward: appliance
      ? available()
      : unavailable('Trap forwarding is available from an appliance runtime.'),
    resolverSsh:
      appliance || daemon
        ? available()
        : unavailable('SSH resolver sources require a daemon or appliance runtime.'),
    resolverWebDav: mobile
      ? unavailable('WebDAV resolver sources are unavailable on mobile.')
      : available(),
    localFileWorkspace: appliance
      ? unavailable('Appliance runtimes do not expose a local file workspace.')
      : available(),
    applianceApi: appliance
      ? available()
      : unavailable('The appliance API is only available on an appliance runtime.'),
    diagnosticsExport:
      localCommand || daemon || appliance || mobile
        ? available()
        : unavailable('Diagnostics are unavailable.'),
  };
}

export interface AgentProfileInput {
  name: string;
  host: string;
  port?: number;
  transport?: 'udp4' | 'udp6';
  version: SnmpVersion;
  timeoutMs?: number;
  retries?: number;
  getBulkNonRepeaters?: number;
  getBulkMaxRepetitions?: number;
}

export interface AgentV3Input {
  user: string;
  level: SecurityLevel;
  authProtocol?: AuthProtocol;
  privProtocol?: PrivProtocol;
  context?: string;
  contextEngineId?: string;
}

export interface AgentSecretsInput {
  community?: string;
  authKey?: string;
  privKey?: string;
}

export interface AgentProfile extends Required<AgentProfileInput> {
  id: string;
  v3?: AgentV3Input;
  hasCommunity: boolean;
  hasAuthKey: boolean;
  hasPrivKey: boolean;
  createdAt: number;
  updatedAt: number;
  lastUsedAt?: number;
}

export interface AgentCreateDraft {
  profile: AgentProfileInput;
  v3?: AgentV3Input;
  secrets?: AgentSecretsInput;
}

export interface AgentUpdateDraft {
  profile?: Partial<AgentProfileInput>;
  v3?: AgentV3Input | null;
  secrets?: AgentSecretsInput;
  clearSecrets?: (keyof AgentSecretsInput)[];
}

export interface AgentGroup {
  id: string;
  name: string;
  agentIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface AgentTestResult {
  latencyMs: number;
  varbinds: DecodedVarbind[];
}

export interface AgentsAPI {
  list(): Promise<AgentProfile[]>;
  get(id: string): Promise<AgentProfile | null>;
  create(draft: AgentCreateDraft): Promise<AgentProfile>;
  update(id: string, draft: AgentUpdateDraft): Promise<AgentProfile>;
  delete(id: string): Promise<void>;
  markUsed(id: string): Promise<void>;
  test(id: string): Promise<AgentTestResult>;
  groups: {
    list(): Promise<AgentGroup[]>;
    get(id: string): Promise<AgentGroup | null>;
    create(input: { name: string; agentIds: string[] }): Promise<AgentGroup>;
    update(id: string, input: { name?: string; agentIds?: string[] }): Promise<AgentGroup>;
    delete(id: string): Promise<void>;
  };
}

export type AgentTarget =
  { agent: AgentSpec; agentId?: never } | { agentId: string; agent?: never };

export type OperationTarget =
  AgentTarget | { groupId: string; concurrency?: number; agent?: never; agentId?: never };

export type GetRequest = AgentTarget & {
  oids: string[];
};

export type WalkRequest = AgentTarget & {
  baseOid: string;
  maxRepetitions?: number;
};

export type SetRequest = AgentTarget & {
  varbinds: SnmpVarbindInput[];
};

export type OperationStartRequest = OperationTarget &
  (
    | { kind: 'get' | 'getNext'; oids: string[] }
    | {
        kind: 'getBulk';
        oids: string[];
        nonRepeaters?: number;
        maxRepetitions?: number;
      }
    | { kind: 'set'; varbinds: SnmpVarbindInput[] }
    | {
        kind: 'walk' | 'subtree-fetch' | 'table-fetch';
        baseOid: string;
        columnOids?: string[];
        maxRepetitions?: number;
        maxVarbinds?: number;
      }
  );

export interface OperationStats {
  count: number;
  durationMs: number;
  pduCount: number;
}

export type BookmarkOperation = 'get' | 'getNext' | 'getBulk' | 'set' | 'walk';

export interface OperationBookmarkInput {
  name: string;
  agentId: string;
  oid: string;
  operation: BookmarkOperation;
}

export interface OperationBookmark extends OperationBookmarkInput {
  id: string;
  createdAt: number;
  updatedAt: number;
}

export interface WalkSnapshotInput {
  name: string;
  agentName: string;
  baseOid: string;
  results: DecodedVarbind[];
}

export interface WalkSnapshotSummary {
  id: string;
  name: string;
  agentName: string;
  baseOid: string;
  resultCount: number;
  createdAt: number;
}

export interface WalkSnapshot extends WalkSnapshotSummary {
  results: DecodedVarbind[];
}

export type TableRowCreateRequest = AgentTarget & {
  rowStatusOid: string;
  requiredColumns: SnmpVarbindInput[];
};

export type TableRowDeleteRequest = AgentTarget & { rowStatusOid: string };

export interface OperationHandle {
  handleId: string;
}

export type MibStartImportRequest =
  | {
      files: MibTextFile[];
      url?: never;
      batchLabel?: string;
      replaceModules?: string[];
    }
  | { url: string; files?: never };

export type ResolverOperationState =
  | 'started'
  | 'resolving-cache'
  | 'awaiting-consent'
  | 'resolving'
  | 'done'
  | 'partial'
  | 'error'
  | 'cancelled'
  | 'expired';

export interface ResolverOperationStatus {
  handleId: string;
  state: ResolverOperationState;
  startedAt: number;
  updatedAt: number;
  expiresAt?: number;
  missingModules: string[];
  sourceHosts: string[];
  loadedModules: string[];
  failures: { module?: string; message: string }[];
  result?: ResolverOperationResult;
}

export interface ResolverConsentResponse {
  allow: boolean;
  /** Checked means grant this operation only; unchecked remembers consent. */
  askAgain: boolean;
}

export interface ResolverSettings {
  enabled: boolean;
  autoResolveImports: boolean;
  externalConsentRemembered: boolean;
}

export interface ResolverHealthSchedule {
  enabled: boolean;
  intervalMs: number;
  concurrency: number;
}

export interface ResolverHealthSchedulePatch {
  sourceId?: string;
  enabled?: boolean;
  intervalMs?: number;
  concurrency?: number;
}

export interface ResolverSourceHealthSummary {
  sourceId: string;
  state: SourceHealthState;
  stage?: SourceHealthStage;
  latencyMs?: number;
  checkedAt?: number;
  nextDueAt?: number;
  remediation?: string;
  confirmed?: ResolverSourceHealthRecord;
  current?: ResolverSourceHealthRecord;
  schedule: ResolverHealthSchedule;
}

export interface ResolverSourceSecrets {
  password?: string;
  token?: string;
  headers?: Record<string, string>;
  privateKey?: string;
  passphrase?: string;
}

export interface ResolverSourceDraft {
  config: SourceConfig;
  secrets?: ResolverSourceSecrets;
  clearSecrets?: ('password' | 'token' | 'headers')[];
}

export interface ResolverSourceTestResult {
  ok: boolean;
  module: string;
  sourceId: string;
  location?: string;
  message?: string;
  code?: 'SOURCE_AUTH_FAILED' | 'MODULE_NOT_FOUND' | 'SOURCE_UNREACHABLE';
  stage?:
    | 'configuration'
    | 'connect'
    | 'auth'
    | 'index'
    | 'fetch'
    | 'validation'
    | 'not-found'
    | 'retrieve';
  httpStatus?: number;
  responseExcerpt?: string;
}

export interface ResolverSourcePreviewResult {
  kind: 'source-preview';
  sourceId: string;
  entries: { name: string; url: string }[];
  rawSnippet?: string;
}

export interface ResolverSourceBrowseResult {
  kind: 'source-browse';
  sourceId: string;
  path: string;
  entries: SourceBrowseEntry[];
  truncated: boolean;
}

export interface ResolverCacheStats {
  entries: number;
  bytes: number;
}

export interface OidLookupRequest {
  oid: string;
  network?: boolean;
}

export interface VendorMibBrowseRequest {
  oid: string;
  vendor: string;
  network?: boolean;
}

export interface VendorMibCandidate {
  module: string;
  sourceId: string;
  sourceName: string;
  location?: string;
  availableOffline: boolean;
  verified: boolean;
  matchName?: string;
  matchOid?: string;
  reason?: string;
}

export interface VendorMibBrowseResult {
  oid: string;
  vendor: string;
  candidates: VendorMibCandidate[];
  fromCache: boolean;
}

export interface ResolverResolveOptions {
  preferredSourceId?: string;
}

export interface OidLookupResult {
  oid: string;
  loaded: ResolvedName | null;
  /** Best local match found only in the resolver cache, without mutating the catalog. */
  cached: ResolvedName | null;
  enterprise: IanaEnterpriseRecord | null;
  oidBase: OidBaseRecord | null;
  oidRef: OidRefRecord | null;
  fromCache: boolean;
  candidates: { module: string; sourceId: string; location?: string }[];
}

export type ResolverOperationResult =
  | ResolverSourcePreviewResult
  | ResolverSourceTestResult
  | OidLookupResult
  | VendorMibBrowseResult
  | ResolverSourceBrowseResult
  | { kind: 'source-health'; sourceId: string; record: ResolverSourceHealthRecord }
  | ImportResult
  | {
      resolution?: unknown;
      retry?: ImportResult;
      message?: string;
      reason?: string;
      code?: string;
    };

export interface ResolverHistoryEntry {
  handleId: string;
  status: ResolverOperationState;
  requested: unknown;
  result: unknown;
  startedAt: number;
  finishedAt: number;
}

export type ResolverPackState =
  | 'idle'
  | 'queued'
  | 'awaiting-consent'
  | 'running'
  | 'done'
  | 'error'
  | 'cancelled'
  | 'uncertain'
  | 'unavailable';

export interface ResolverPackPublisher {
  publisher: string;
  keyFingerprint: string;
  state: 'trusted' | 'revoked' | 'unavailable';
  diagnostic?: string;
}

export interface ResolverPackSummary {
  publisher: string;
  packId: string;
  version?: string;
  state: ResolverPackState;
  updateAvailable?: boolean;
  diagnostic?: string;
}

export interface ResolverPackConsentPreview {
  publisher: string;
  packId: string;
  version?: string;
  state: Extract<ResolverPackState, 'awaiting-consent' | 'unavailable'>;
  diagnostic: string;
}

export interface ResolverPackOperationHandle extends OperationHandle {
  generation: number;
}

export interface ResolverPackOperationStatus {
  handleId: string;
  generation: number;
  packId?: string;
  state: ResolverPackState;
  progress?: { completed: number; total?: number };
  diagnostic?: string;
}

export interface ResolverPackEventPayload {
  generation: number;
  packId?: string;
  state: ResolverPackState;
  progress?: { completed: number; total?: number };
  diagnostic?: string;
}

export interface ResolverPacksAPI {
  publishers(): Promise<ResolverPackPublisher[]>;
  list(): Promise<ResolverPackSummary[]>;
  refresh(): Promise<ResolverPackOperationHandle>;
  previewConsent(packId: string): Promise<ResolverPackConsentPreview>;
  install(packId: string, generation?: number): Promise<ResolverPackOperationHandle>;
  update(packId: string, generation?: number): Promise<ResolverPackOperationHandle>;
  remove(packId: string, generation?: number): Promise<ResolverPackOperationHandle>;
  status(handleId: string, generation?: number): Promise<ResolverPackOperationStatus | null>;
  cancel(handleId: string, generation?: number): Promise<void>;
}

export interface ResolverAPI {
  respondConsent(handleId: string, response: ResolverConsentResponse): Promise<void>;
  cancel(handleId: string): Promise<void>;
  status(handleId: string): Promise<ResolverOperationStatus | null>;
  settings: {
    get(): Promise<ResolverSettings>;
    update(patch: Partial<ResolverSettings>): Promise<ResolverSettings>;
  };
  sources: {
    list(): Promise<SourceConfig[]>;
    create(draft: ResolverSourceDraft): Promise<SourceConfig>;
    update(sourceId: string, draft: ResolverSourceDraft): Promise<SourceConfig>;
    remove(sourceId: string): Promise<void>;
    reorder(sourceIds: string[]): Promise<SourceConfig[]>;
    test(sourceId: string, module: string): Promise<OperationHandle>;
    browse(sourceIdOrDraft: string | ResolverSourceDraft, path?: string): Promise<OperationHandle>;
    preview(draft: ResolverSourceDraft): Promise<OperationHandle>;
    exportCustom(): Promise<string>;
    importCustom(serialized: string): Promise<SourceConfig[]>;
  };
  health: {
    schedule(): Promise<ResolverHealthSchedule>;
    summary(): Promise<ResolverSourceHealthSummary[]>;
    history(sourceId: string, limit?: number): Promise<ResolverSourceHealthRecord[]>;
    check(sourceId: string): Promise<OperationHandle>;
    cancel(handleId: string): Promise<void>;
    updateSchedule(patch: ResolverHealthSchedulePatch): Promise<ResolverHealthSchedule>;
  };
  cache: {
    stats(): Promise<ResolverCacheStats>;
    clear(): Promise<void>;
  };
  history: { list(limit?: number): Promise<ResolverHistoryEntry[]> };
  resolveModules(modules: string[], options?: ResolverResolveOptions): Promise<OperationHandle>;
  /** Load a dependency closure exclusively from the local resolver cache. */
  loadCachedModules(modules: string[]): Promise<OperationHandle>;
  lookupOid(request: OidLookupRequest): Promise<OperationHandle>;
  browseVendorMibs(request: VendorMibBrowseRequest): Promise<OperationHandle>;
  packs: ResolverPacksAPI;
}

export interface TrapReceiverStatus {
  running: boolean;
  port?: number;
  count: number;
  drops: number;
  transports?: ('udp4' | 'udp6')[];
}

export interface TrapQuery {
  from?: number;
  to?: number;
  source?: string;
  trap?: string;
  version?: number;
  text?: string;
  unread?: boolean;
  limit?: number;
  offset?: number;
}

export interface TrapSavedFilter {
  id: string;
  name: string;
  query: TrapQuery;
  createdAt: number;
  updatedAt: number;
}

export interface TrapV3UserProfile {
  name: string;
  level: SecurityLevel;
  authProtocol?: AuthProtocol;
  privProtocol?: PrivProtocol;
  hasAuthKey: boolean;
  hasPrivKey: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface TrapV3UserDraft {
  name: string;
  level: SecurityLevel;
  authProtocol?: AuthProtocol;
  authKey?: string;
  privProtocol?: PrivProtocol;
  privKey?: string;
  clearAuthKey?: boolean;
  clearPrivKey?: boolean;
}

export interface TrapSendPreset {
  id: string;
  name: string;
  agentId: string;
  payload: NotificationPayload;
  createdAt: number;
  updatedAt: number;
}

export interface TrapRuleCondition {
  trapOidGlob?: string;
  sourcePrefixes?: string[];
  varbindSubstrings?: string[];
}

export interface TrapRuleActions {
  severity?: 'info' | 'warning' | 'critical';
  color?: string;
  notify?: boolean;
  /** Version 2 ordered automation actions. IDs remain stable across edits/reorder. */
  version?: 2;
  actions?: AutomationAction[];
}

export type AutomationAction = {
  id: string;
  enabled?: boolean;
  importRequired?: boolean;
} & (
  | { kind: 'notify'; titleTemplate: string; bodyTemplate: string }
  | { kind: 'sound'; soundId: string; repeat: 1 | 2 | 3 }
  | {
      kind: 'email';
      profileId: string;
      to: string[];
      subjectTemplate: string;
      bodyTemplate: string;
    }
  | { kind: 'forward-trap'; agentId: string; mode: 'trap' | 'inform' }
  | { kind: 'command'; templateId: string; arguments: Record<string, string> }
  | { kind: 'shell'; scriptId: string; arguments: Record<string, string> }
);

export interface AutomationPreviewRequest {
  template: string;
  context: Record<string, unknown>;
}

export interface AutomationPreviewResult {
  rendered: string;
  fields: string[];
}

export interface AutomationAPI {
  profiles: {
    list(): Promise<AutomationProfile[]>;
    save(input: AutomationProfileDraft): Promise<AutomationProfile>;
    remove(id: string): Promise<void>;
    test(id: string): Promise<AutomationProfileTestResult>;
  };
  runs: {
    list(limit?: number): Promise<AutomationRun[]>;
    get(id: string): Promise<AutomationRun | null>;
    events(id: string): Promise<AutomationEvent[]>;
    retry(id: string): Promise<AutomationRun>;
    cancel(id: string): Promise<AutomationRun>;
    export(id?: string): Promise<string>;
  };
  preview(request: AutomationPreviewRequest): Promise<AutomationPreviewResult>;
}

export interface DiagnosticsPreviewRequest {
  redaction?: RedactionOptions;
  timeoutMs?: number;
}

export interface DiagnosticsPreview {
  revision: string;
  sections: {
    id: DiagnosticSectionId;
    byteLength: number;
    redactionCounts: Record<string, number>;
    error?: string;
    truncated: boolean;
  }[];
  warnings: string[];
}

export interface DiagnosticsCreateRequest {
  previewRevision: string;
  include: DiagnosticSectionId[];
  userNote?: string;
}

export interface DiagnosticsManifest {
  schemaVersion: 1;
  generatedAt: number;
  previewRevision: string;
  files: { name: string; byteLength: number; sha256: string }[];
  redactionCounts: Record<string, number>;
}

export interface DiagnosticsArtifact {
  id: string;
  fileName: string;
  byteLength: number;
  manifest: DiagnosticsManifest;
  files: { name: string; byteLength: number }[];
}

export interface DiagnosticsAPI {
  preview(request?: DiagnosticsPreviewRequest): Promise<DiagnosticsPreview>;
  create(request: DiagnosticsCreateRequest): Promise<DiagnosticsArtifact>;
  readChunk(
    id: string,
    offset: number,
    limit?: number,
  ): Promise<{ base64: string; nextOffset: number; done: boolean }>;
  dispose(id: string): Promise<void>;
}

export interface MonitoringExportRecord {
  id: string;
  name: string;
  revision: number;
  format: MonitoringExportFormat;
  version: MonitoringExportDraft['version'];
  draft: MonitoringExportDraft;
  validation: MonitoringExportValidation;
  createdAt: number;
  updatedAt: number;
}

export interface MonitoringExportSaveInput {
  id?: string;
  draft: MonitoringExportDraft;
  expectedRevision?: number;
}

export interface MonitoringExportRenderRequest {
  id: string;
  revision: number;
  acknowledgeWarnings: boolean;
}

export interface MonitoringExportArtifact {
  id: string;
  fileName: string;
  byteLength: number;
  revision: number;
  files: { name: string; byteLength: number }[];
}

export interface MonitoringExportsAPI {
  list(): Promise<MonitoringExportRecord[]>;
  get(id: string): Promise<MonitoringExportRecord | null>;
  save(input: MonitoringExportSaveInput): Promise<MonitoringExportRecord>;
  remove(id: string): Promise<void>;
  validate(draft: MonitoringExportDraft): Promise<MonitoringExportValidation>;
  render(request: MonitoringExportRenderRequest): Promise<MonitoringExportArtifact>;
  readChunk(
    id: string,
    offset: number,
    limit?: number,
  ): Promise<{ base64: string; nextOffset: number; done: boolean }>;
  dispose(id: string): Promise<void>;
}

export interface TrapRule {
  id: string;
  name: string;
  enabled: boolean;
  priority: number;
  condition: TrapRuleCondition;
  actions: TrapRuleActions;
  createdAt: number;
  updatedAt: number;
}

export type TrapRuleDraft = Omit<TrapRule, 'id' | 'createdAt' | 'updatedAt'>;
export type NotificationAgentSendRequest = NotificationPayload & { agentId: string };

export type PollMode = 'raw' | 'delta' | 'rate-per-sec';
export interface PollSeries {
  id: string;
  name: string;
  agentId: string;
  oid: string;
  intervalMs: number;
  mode: PollMode;
  counterBits: 32 | 64;
  retention: number;
  paused: boolean;
  errorCount: number;
  nextDueAt: number;
  lastError?: string;
  createdAt: number;
  updatedAt: number;
}
export type PollSeriesDraft = Pick<PollSeries, 'name' | 'agentId' | 'oid' | 'intervalMs' | 'mode'> &
  Partial<Pick<PollSeries, 'counterBits' | 'retention' | 'paused'>>;
export interface PollSample {
  id: number;
  seriesId: string;
  sampledAt: number;
  rawValue: string;
  value: number | null;
  typeName?: string;
}
export interface PollWatch {
  id: string;
  seriesId: string;
  name: string;
  operator?: '>' | '<' | '==' | '!=';
  threshold?: number;
  thresholdMode: 'value' | 'raw';
  onEnterActions?: AutomationAction[];
  onClearActions?: AutomationAction[];
  breaching: boolean;
  current?: PollSample;
  stats?: { min: number; max: number; avg: number };
  lastChangeAt?: number;
}
export interface PollChart {
  id: string;
  name: string;
  seriesIds: string[];
  hiddenSeriesIds: string[];
  hiddenPatternSessionIds: string[];
  createdAt: number;
  updatedAt: number;
}
export type PatternTraceMode = 'active' | 'passive';
export type PatternTraceSessionStatus = 'running' | 'completed' | 'cancelled' | 'failed';
export type PatternTraceEventStatus = 'success' | 'error' | 'skipped' | 'annotated';
export interface PatternTraceSession {
  id: string;
  requestId?: string;
  operationHandleId?: string;
  name: string;
  mode: PatternTraceMode;
  seriesIds: string[];
  chartId?: string;
  cadenceMs: number;
  startAt: number;
  endAt: number;
  color: string;
  status: PatternTraceSessionStatus;
  hitCount: number;
  successCount: number;
  errorCount: number;
  createdAt: number;
  updatedAt: number;
}
export interface PatternTraceEvent {
  id: number;
  sessionId: string;
  seriesId: string;
  hitIndex: number;
  hitAt: number;
  elapsedMs: number;
  latencyMs?: number;
  status: PatternTraceEventStatus;
  errorMessage?: string;
}
export interface PatternTraceStartResult extends OperationHandle {
  sessionId: string;
}
export interface DiscoveryCredential {
  agentId?: string;
  community?: string;
  label: string;
}
export interface DiscoveryResult {
  ip: string;
  credentialLabel: string;
  credentialAgentId?: string;
  version: SnmpVersion;
  latencyMs: number;
  sysName?: string;
  sysDescr?: string;
  sysObjectId?: string;
  sysUpTime?: string;
}
export interface WalkDiffRow {
  oid: string;
  name?: string;
  valueA?: string;
  valueB?: string;
  status: 'equal' | 'different' | 'only-a' | 'only-b';
}
export interface PortViewRow {
  index: string;
  name: string;
  alias?: string;
  adminStatus?: number;
  operStatus?: number;
  speedBitsPerSecond?: number;
  inOctets?: string;
  outOctets?: string;
  inErrors?: string;
  outErrors?: string;
  highCapacity: boolean;
  inBitsPerSecond?: number;
  outBitsPerSecond?: number;
  inUtilizationPercent?: number;
  outUtilizationPercent?: number;
  inErrorRate?: number;
  outErrorRate?: number;
}

export interface SwitchMapOperationStatus {
  handleId: string;
  agentId: string;
  state: 'queued' | 'running' | 'completed' | 'cancelled' | 'failed' | 'uncertain';
  rowsCollected: number;
  truncated: boolean;
  startedAt: number;
  finishedAt?: number;
  error?: string;
  result?: SwitchMapCollectionResult;
}

export interface SwitchMapStartInput {
  agentId: string;
  saveSnapshot?: boolean;
  maxRows?: number;
  staleEvidenceThresholdMs?: number;
  snapshotRetention?: number;
}

export interface SwitchMapAPI {
  probe(input: { agentId: string }): Promise<SwitchMapProbeResult>;
  start(input: SwitchMapStartInput): Promise<OperationHandle>;
  status(handleId: string): Promise<SwitchMapOperationStatus | null>;
  cancel(handleId: string): Promise<void>;
  snapshots: {
    list(agentId?: string): Promise<SwitchMapSnapshotSummary[]>;
    get(id: string): Promise<SwitchMapSnapshot | null>;
  };
  diff(beforeId: string, afterId: string): Promise<SwitchMapDiffRow[]>;
  export(snapshotId: string, format: 'json' | 'csv'): Promise<string>;
}

export interface CiscoSnapshotOperationStatus {
  handleId: string;
  agentId: string;
  state: 'queued' | 'running' | 'completed' | 'cancelled' | 'failed' | 'uncertain';
  startedAt: number;
  finishedAt?: number;
  section?: CiscoSnapshotCollectedSection['section'];
  error?: string;
  probe?: CiscoSnapshotProbeResult;
  result?: CiscoSnapshotCollected;
}

export interface CiscoSnapshotStartInput {
  agentId: string;
  saveSnapshot?: boolean;
  maxRows?: number;
  sectionTimeoutMs?: number;
  snapshotRetention?: number;
  enabledSections?: CiscoSnapshotCollectorSection[];
}

export interface CiscoSnapshotAPI {
  probe(input: { agentId: string }): Promise<CiscoSnapshotProbeResult>;
  start(input: CiscoSnapshotStartInput): Promise<OperationHandle>;
  status(handleId: string): Promise<CiscoSnapshotOperationStatus | null>;
  cancel(handleId: string): Promise<void>;
  snapshots: {
    list(agentId?: string): Promise<CiscoSnapshotSummary[]>;
    get(id: string): Promise<CiscoSnapshot | null>;
  };
  diff(beforeId: string, afterId: string): Promise<CiscoSnapshotDiff>;
  export(snapshotId: string, format: 'json' | 'csv' | 'markdown'): Promise<string>;
}

export interface ToolsAPI {
  polls: {
    list(): Promise<PollSeries[]>;
    create(draft: PollSeriesDraft): Promise<PollSeries>;
    update(id: string, patch: Partial<PollSeriesDraft>): Promise<PollSeries>;
    remove(id: string): Promise<void>;
    samples(id: string, limit?: number): Promise<PollSample[]>;
    sampleNow(ids?: string[]): Promise<void>;
    exportCsv(id: string): Promise<string>;
  };
  watches: {
    list(): Promise<PollWatch[]>;
    save(
      input: Omit<PollWatch, 'id' | 'breaching' | 'current' | 'stats' | 'lastChangeAt'> & {
        id?: string;
      },
    ): Promise<PollWatch>;
    remove(id: string): Promise<void>;
  };
  charts: {
    list(): Promise<PollChart[]>;
    save(input: {
      id?: string;
      name: string;
      seriesIds: string[];
      hiddenSeriesIds?: string[];
      hiddenPatternSessionIds?: string[];
    }): Promise<PollChart>;
    remove(id: string): Promise<void>;
  };
  patterns: {
    list(input?: { seriesIds?: string[] }): Promise<PatternTraceSession[]>;
    events(sessionId: string): Promise<PatternTraceEvent[]>;
    start(input: {
      requestId?: string;
      name?: string;
      seriesIds: string[];
      cadenceMs: number;
      durationMs: number;
      color: string;
      chartId?: string;
    }): Promise<PatternTraceStartResult>;
    annotate(input: {
      requestId?: string;
      name?: string;
      seriesIds: string[];
      cadenceMs: number;
      startAt: number;
      endAt: number;
      color: string;
      chartId?: string;
    }): Promise<PatternTraceSession>;
    cancel(handleId: string): Promise<void>;
    remove(sessionId: string): Promise<void>;
  };
  discovery: {
    start(input: {
      target: string;
      credentials: DiscoveryCredential[];
      concurrency?: number;
      allowLargeMobileRange?: boolean;
      prePing?: boolean;
    }): Promise<OperationHandle>;
    cancel(handleId: string): Promise<void>;
    saveAgent(input: {
      ip: string;
      name?: string;
      credentialAgentId?: string;
      community?: string;
    }): Promise<AgentProfile>;
  };
  compare: {
    live(input: { agentAId: string; agentBId: string; baseOid: string }): Promise<WalkDiffRow[]>;
    start(input: { agentAId: string; agentBId: string; baseOid: string }): Promise<OperationHandle>;
    cancel(handleId: string): Promise<void>;
    text(a: string, b: string): Promise<WalkDiffRow[]>;
    snapshots(aId: string, bId: string): Promise<WalkDiffRow[]>;
  };
  ports: {
    inspect(agentId: string): Promise<PortViewRow[]>;
    start(agentId: string): Promise<OperationHandle>;
    cancel(handleId: string): Promise<void>;
    monitor(
      agentId: string,
      index: string,
      highCapacity: boolean,
      intervalMs?: number,
    ): Promise<PollSeries[]>;
  };
  reachability: {
    start(input: {
      kind: 'ping' | 'traceroute';
      target: string;
      count?: number;
      intervalMs?: number;
    }): Promise<OperationHandle>;
    cancel(handleId: string): Promise<void>;
  };
  switchMap: SwitchMapAPI;
  cisco: CiscoSnapshotAPI;
}

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  id: string;
  timestamp: number;
  level: LogLevel;
  message: string;
}

export interface LogQuery {
  level?: LogLevel;
  minLevel?: LogLevel;
  since?: number;
  until?: number;
  search?: string;
  /** Returns the latest matching entries while preserving chronological order. */
  limit?: number;
}

export interface LogsAPI {
  query(filter?: LogQuery): Promise<LogEntry[]>;
  setLevel(level: LogLevel): Promise<void>;
  export(path?: string): Promise<{ path: string; count: number }>;
}

export interface MibsAPI {
  /** Parse MIB files given as raw text (works on every platform). */
  importTexts(files: { name: string; content: string }[]): Promise<ImportResult>;
  /** Analyze selected files without changing the loaded catalog. */
  inspectFiles(files: MibTextFile[]): Promise<MibFilesInspection>;
  /** User modules that must be replaced atomically with this module. */
  replacementGroup(moduleName: string): Promise<string[] | null>;
  /** Fetch a MIB from a user-supplied URL and import it (user-initiated only). */
  importUrl(url: string): Promise<ImportResult>;
  startImport(request: MibStartImportRequest): Promise<OperationHandle>;
  list(): Promise<ModuleInfo[]>;
  module(moduleName: string): Promise<ModuleView | null>;
  /** Raw source retained for a loaded user module, or null for bundled modules. */
  source(moduleName: string): Promise<string | null>;
  moduleTree(moduleName: string, oid?: string): Promise<ModuleTreeNode[]>;
  unload(moduleName: string): Promise<void>;
  /** Children of an OID; omit for the tree roots. */
  tree(oid?: string): Promise<MibNodeSummary[]>;
  /** Detail for a numeric OID or symbol name. */
  node(oidOrName: string, moduleName?: string): Promise<MibNodeDetail | null>;
  search(query: string, limit?: number): Promise<MibSearchHit[]>;
  moduleSearch(moduleName: string, query: string, limit?: number): Promise<MibSearchHit[]>;
  /** Longest-prefix name resolution for (instance) OIDs. */
  resolve(oid: string): Promise<ResolvedName | null>;
  /** Translate numeric OIDs or symbolic names, preserving instance suffixes. */
  translate(oidOrName: string): Promise<OidTranslation | null>;
  workspace: MibWorkspaceAPI;
}

export interface MibWorkspaceGetResult {
  document: MibWorkspaceDocument;
  draft: MibWorkspaceRevision | null;
}

export interface MibWorkspaceAPI {
  list(): Promise<MibWorkspaceDocument[]>;
  create(input: MibWorkspaceCreateInput): Promise<MibWorkspaceDocument>;
  clone(input: MibWorkspaceCloneInput): Promise<MibWorkspaceDocument>;
  get(id: string): Promise<MibWorkspaceGetResult | null>;
  saveDraft(id: string, input: MibWorkspaceDraftInput): Promise<MibWorkspaceDocument>;
  preview(id: string, beforeText?: string): Promise<MibWorkspacePreviewResult>;
  diff(id: string, beforeText: string): Promise<MibWorkspacePreviewResult>;
  activate(
    id: string,
    expectedDraftRevision: number,
    confirmationToken: string,
  ): Promise<MibWorkspaceDocument>;
  history(id: string): Promise<MibWorkspaceRevision[]>;
  restore(
    id: string,
    revision: number,
    expectedDraftRevision: number,
  ): Promise<MibWorkspaceDocument>;
  export(id: string, revision?: number): Promise<MibWorkspaceExport>;
  remove(id: string): Promise<void>;
}

export type LiveMibRefreshMode = 'adaptive' | 'fixed' | 'manual';
export type LiveMibWriteMode = 'confirm' | 'blur' | 'change';

export interface LiveMibSettings {
  refreshMode: LiveMibRefreshMode;
  refreshIntervalMs: number;
  staleAfterMs: number;
  pauseWhenHidden: boolean;
  scanConcurrency: number;
  maxInstances: number;
  showReadOnly: boolean;
  writeMode: LiveMibWriteMode;
  writeDebounceMs: number;
  verifyWrites: boolean;
  booleanEditor: 'auto' | 'switch' | 'select';
  preferFormattedValues: boolean;
  documentAutoCollapseThreshold: number;
  managedTransfersEnabled: boolean;
  maximumUploadBytes: number;
}

export interface LiveMibUpload {
  id: string;
  name: string;
  byteLength: number;
  receivedBytes: number;
  state: 'receiving' | 'ready';
}

export interface LiveMibWorkflowCandidate {
  id: 'direct-binary' | 'timed-block-stream' | 'cisco-transfer-control';
  name: string;
  requiresManagedTransfer: boolean;
  description: string;
}

export interface LiveMibWorkflowDetection {
  syntax?: string;
  textualConventionChain?: string[];
  module?: string;
  name: string;
}

export type LiveMibScanRequest = AgentTarget & {
  scopeOid: string;
  concurrency?: number;
  includeReadOnly?: boolean;
  maxInstances?: number;
  /** Instance OIDs that adaptive refresh should schedule before the rest of the scope. */
  preferredOids?: string[];
};

export type LiveMibScanState = 'started' | 'running' | 'done' | 'partial' | 'error' | 'cancelled';

export interface LiveMibScanStatus {
  handleId: string;
  state: LiveMibScanState;
  scopeOid: string;
  taskCount: number;
  completedTasks: number;
  count: number;
  startedAt: number;
  updatedAt: number;
  errors: { oid: string; message: string }[];
}

export type LiveMibWriteRequest = AgentTarget & {
  varbind: SnmpVarbindInput;
  verify?: boolean;
};

export interface LiveMibWriteResult {
  value: DecodedVarbind;
  verified: boolean;
}

export type LiveMibWorkflowRequest = AgentTarget & {
  adapterId: LiveMibWorkflowCandidate['id'];
  uploadId: string;
  direct?: { oid: string; type: 'OctetString' | 'Opaque' };
  block?: {
    blockOid: string;
    chunkSize: number;
    type?: 'OctetString' | 'Opaque';
    credentialVarbinds?: SnmpVarbindInput[];
    startVarbinds?: SnmpVarbindInput[];
    finishVarbinds?: SnmpVarbindInput[];
    eof?: 'none' | 'nul' | 'empty';
  };
  controlVarbinds?: SnmpVarbindInput[];
  managedTransfer?: {
    bindAddress?: string;
    port?: number;
    timeoutMs?: number;
  };
  verifyOid?: string;
};

export interface LiveMibWorkflowStatus {
  handleId: string;
  adapterId: LiveMibWorkflowCandidate['id'];
  state:
    | 'preparing'
    | 'authenticating'
    | 'transferring'
    | 'processing'
    | 'verifying'
    | 'done'
    | 'error'
    | 'cancelled';
  uploadName: string;
  totalBytes: number;
  sentBytes: number;
  startedAt: number;
  updatedAt: number;
  message?: string;
}

export interface LiveMibsAPI {
  settings: {
    get(): Promise<LiveMibSettings>;
    update(patch: Partial<LiveMibSettings>): Promise<LiveMibSettings>;
  };
  agentOverrides: {
    get(agentId: string): Promise<Partial<LiveMibSettings> | null>;
    update(agentId: string, patch: Partial<LiveMibSettings>): Promise<Partial<LiveMibSettings>>;
    reset(agentId: string): Promise<void>;
  };
  scan: {
    start(request: LiveMibScanRequest): Promise<OperationHandle>;
    status(handleId: string): Promise<LiveMibScanStatus | null>;
    cancel(handleId: string): Promise<void>;
  };
  writeCell(request: LiveMibWriteRequest): Promise<LiveMibWriteResult>;
  uploads: {
    create(input: { name: string; byteLength: number; agentId?: string }): Promise<LiveMibUpload>;
    append(id: string, offset: number, base64: string): Promise<LiveMibUpload>;
    complete(id: string): Promise<LiveMibUpload>;
    status(id: string): Promise<LiveMibUpload | null>;
    dispose(id: string): Promise<void>;
  };
  workflows: {
    detect(input: LiveMibWorkflowDetection): Promise<LiveMibWorkflowCandidate[]>;
    start(request: LiveMibWorkflowRequest): Promise<OperationHandle>;
    status(handleId: string): Promise<LiveMibWorkflowStatus | null>;
    cancel(handleId: string): Promise<void>;
  };
}

export interface EngineAPI {
  system: {
    info(): Promise<EngineInfo>;
    /** Host lifecycle hook; stops owned schedulers, receivers, and active sessions. */
    shutdown(): Promise<void>;
  };
  packets: {
    history(): Promise<PacketTraceEvent[]>;
    status(): Promise<PacketTraceServiceStatus>;
    updateSettings(patch: Partial<PacketTraceSettings>): Promise<PacketTraceServiceStatus>;
    retryPersistence(): Promise<PacketTraceServiceStatus>;
    clear(): Promise<void>;
    export: {
      create(): Promise<{ id: string; fileName: string; byteLength: number }>;
      readChunk(
        id: string,
        offset: number,
        limit?: number,
      ): Promise<{ base64: string; nextOffset: number; done: boolean }>;
      dispose(id: string): Promise<void>;
    };
  };
  mibs: MibsAPI;
  liveMibs: LiveMibsAPI;
  ops: {
    get(req: GetRequest): Promise<DecodedVarbind[]>;
    getNext(req: GetRequest): Promise<DecodedVarbind[]>;
    getBulk(
      req: GetRequest & { nonRepeaters?: number; maxRepetitions?: number },
    ): Promise<DecodedVarbind[]>;
    set(req: SetRequest): Promise<DecodedVarbind[]>;
    /** Starts any operation and streams batch/done/error events on the ops channel. */
    start(req: OperationStartRequest): Promise<OperationHandle>;
    /** Streams `ops` events ({kind: 'batch'|'done'|'error', handleId}). */
    startWalk(req: WalkRequest): Promise<OperationHandle>;
    cancel(handleId: string): Promise<void>;
    bookmarks: {
      list(): Promise<OperationBookmark[]>;
      create(input: OperationBookmarkInput): Promise<OperationBookmark>;
      delete(id: string): Promise<void>;
    };
    snapshots: {
      list(): Promise<WalkSnapshotSummary[]>;
      create(input: WalkSnapshotInput): Promise<WalkSnapshotSummary>;
      get(id: string): Promise<WalkSnapshot | null>;
      delete(id: string): Promise<void>;
    };
    createTableRow(req: TableRowCreateRequest): Promise<RowStatusCreateResult>;
    deleteTableRow(req: TableRowDeleteRequest): Promise<DecodedVarbind[]>;
  };
  traps: {
    startReceiver(cfg: TrapReceiverConfig): Promise<TrapReceiverStatus>;
    stopReceiver(): Promise<void>;
    status(): Promise<TrapReceiverStatus>;
    list(): Promise<TrapRecord[]>;
    query(query: TrapQuery): Promise<TrapRecord[]>;
    markRead(ids: string[], read?: boolean): Promise<void>;
    delete(ids: string[]): Promise<void>;
    unreadCount(): Promise<number>;
    clear(): Promise<void>;
    v3Users: {
      list(): Promise<TrapV3UserProfile[]>;
      upsert(draft: TrapV3UserDraft): Promise<TrapV3UserProfile>;
      remove(name: string): Promise<void>;
    };
    savedFilters: {
      list(): Promise<TrapSavedFilter[]>;
      save(name: string, query: TrapQuery): Promise<TrapSavedFilter>;
      remove(id: string): Promise<void>;
    };
    presets: {
      list(): Promise<TrapSendPreset[]>;
      save(name: string, agentId: string, payload: NotificationPayload): Promise<TrapSendPreset>;
      remove(id: string): Promise<void>;
    };
    rules: {
      list(): Promise<TrapRule[]>;
      create(draft: TrapRuleDraft): Promise<TrapRule>;
      update(id: string, draft: Partial<TrapRuleDraft>): Promise<TrapRule>;
      remove(id: string): Promise<void>;
    };
    send(
      req: NotificationSendRequest | NotificationAgentSendRequest,
    ): Promise<NotificationSendResult>;
  };
  events: {
    subscribe(channel: EngineEventChannel, listener: EngineEventListener): Unsubscribe;
  };
  // --- stubbed domains (implemented in their phase) ---
  agents: AgentsAPI;
  resolver: ResolverAPI;
  tools: ToolsAPI;
  logs: LogsAPI;
  automation: AutomationAPI;
  diagnostics: DiagnosticsAPI;
  exports: {
    monitoring: MonitoringExportsAPI;
  };
}
