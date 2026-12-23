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
  AutomationSettings,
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
  AutomationSettings,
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
  notify: CapabilityAvailability;
  sound: CapabilityAvailability;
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
  commandActionsEnabled?: boolean;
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
  transport: Pick<Transport, 'host' | 'commands' | 'email' | 'ssh' | 'sounds'>,
  config: EngineCapabilitiesConfiguration = {},
): EngineCapabilities {
  const { host } = transport;
  if (host === 'cli-remote') {
    return {
      host,
      ...(config.remoteCapabilities ?? {
        trapReceive: unavailable('Waiting for appliance capability registry.'),
        notify: unavailable('Waiting for appliance capability registry.'),
        sound: unavailable('Waiting for appliance capability registry.'),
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
  const commandSwitch = (enabled: boolean | undefined, reason: string) =>
    enabled ? available() : requiresConfiguration(reason, 'privacy');

  return {
    host,
    // Reception while the app is in the foreground; see backgroundRuntime for the rest.
    trapReceive: available(),
    // Hosts without their own notification sink deliver to connected clients.
    notify: available(),
    sound: transport.sounds ? available() : unavailable('Sound playback is unavailable on this host.'),
    backgroundRuntime:
      daemon || appliance
        ? available()
        : mobile
          ? unavailable(
              'Background monitoring is not implemented on mobile yet.',
              'Keep the app in the foreground, or monitor from a MIB Beacon server.',
            )
          : unavailable(
              'This app cannot monitor after its window closes yet.',
              'Keep the app open, or monitor from a MIB Beacon server.',
            ),
    commandDirect: mobile
      ? unavailable('Direct system commands are unavailable on mobile.')
      : !transport.commands
        ? unavailable('This host has no command runner.')
        : commandSwitch(
            config.commandActionsEnabled,
            'Command actions are disabled until explicitly enabled.',
          ),
    commandShell:
      !appliance || !transport.commands
        ? unavailable('Shell scripts require an appliance runtime.')
        : commandSwitch(
            config.shellActionsEnabled,
            'Shell actions are disabled until explicitly enabled.',
          ),
    smtp: transport.email ? available() : unavailable('This host cannot send email.'),
    trapForward: available(),
    resolverSsh: transport.ssh ? available() : unavailable('This host has no SSH client.'),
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
  maxVarbinds?: number;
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
  /** Some of the submitted modules were committed to the catalog; others failed. */
  | 'partial'
  /** Dependency closure stayed incomplete: downloads are cached, the catalog is unchanged. */
  | 'incomplete'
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
    | 'retrieve'
    | 'tls-host-key'
    | 'rate-limit'
    | 'timeout';
  httpStatus?: number;
  responseExcerpt?: string;
}

export interface ResolverSourcePreviewResult {
  kind: 'source-preview';
  sourceId: string;
  entries: { name: string; url: string }[];
  rawSnippet?: string;
  /** Hosts the catalog lists for downloads that the source does not allow yet. */
  unapprovedHosts?: string[];
}

export interface ResolverSourceHostKeyResult {
  kind: 'source-host-key';
  sourceId: string;
  /** OpenSSH-style SHA-256 fingerprint, to be confirmed by the user. */
  fingerprintSha256: string;
}

export interface ResolverSourceFileResult {
  kind: 'source-file';
  sourceId: string;
  name: string;
  fileText: string;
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
  /** Online sources that could not be reached; the answer is partial and not cached. */
  failedSources?: string[];
  candidates: { module: string; sourceId: string; location?: string }[];
}

export type ResolverOperationResult =
  | ResolverSourcePreviewResult
  | ResolverSourceTestResult
  | OidLookupResult
  | VendorMibBrowseResult
  | ResolverSourceBrowseResult
  | ResolverSourceHostKeyResult
  | ResolverSourceFileResult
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
  keyId: string;
  keyFingerprint: string;
  manifestUrl?: string;
  origin: 'release' | 'custom';
  state: 'trusted' | 'revoked' | 'unavailable';
  lastCheckedAt?: number;
  diagnostic?: string;
}

/** A publisher the user trusts explicitly, by manifest URL and public key. */
export interface ResolverPackPublisherDraft {
  publisher: string;
  keyId: string;
  manifestUrl: string;
  /** Raw Ed25519 public key, base64 or hexadecimal. */
  publicKey: string;
  /** The fingerprint the user confirmed in the trust dialog. */
  keyFingerprint: string;
  /** Further HTTPS origins that may serve this publisher's files and licenses. */
  allowedOrigins?: string[];
}

export interface ResolverPackSummary {
  /** `publisher/pack`, the identifier accepted by the pack operations. */
  id: string;
  publisher: string;
  packId: string;
  displayName: string;
  version?: string;
  installedVersion?: string;
  state: 'available' | 'installed' | 'removed' | 'uncertain';
  updateAvailable?: boolean;
  fileCount: number;
  modules: string[];
  downloadBytes: number;
  installedBytes: number;
  license?: { name: string; url: string; redistributable: boolean };
  keyFingerprint?: string;
  verifiedAt?: number;
  expired?: boolean;
  diagnostic?: string;
}

export interface ResolverPackConsentPreview {
  id: string;
  publisher: string;
  packId: string;
  version: string;
  keyFingerprint: string;
  license: { name: string; url: string; hash: string; redistributable: boolean };
  downloadBytes: number;
  installedBytes: number;
  fileCount: number;
  modules: string[];
  /** Every host that will be contacted to download the pack. */
  hosts: string[];
  installedVersion?: string;
  downgrade: boolean;
}

export interface ResolverPackConsent {
  confirmed: true;
  version: string;
  licenseName: string;
  licenseUrl: string;
  licenseHash: string;
  downloadBytes: number;
  installedBytes: number;
  confirmDowngrade?: boolean;
}

export interface ResolverPackSettings {
  /** Contact trusted publishers once a day to look for new versions. */
  updateCheck: boolean;
  /** Upper bound for the installed size of all packs. */
  quotaMb: number;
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
  /** Hosts awaiting the user's consent before a publisher check can run. */
  hosts?: string[];
  diagnostic?: string;
}

export type ResolverPackEventPayload = Omit<ResolverPackOperationStatus, 'handleId'>;

export interface ResolverPacksAPI {
  publishers(): Promise<ResolverPackPublisher[]>;
  fingerprint(publicKey: string): Promise<string>;
  addPublisher(draft: ResolverPackPublisherDraft): Promise<ResolverPackPublisher>;
  revokePublisher(publisher: string, keyId: string): Promise<void>;
  removePublisher(publisher: string, keyId: string): Promise<void>;
  list(): Promise<ResolverPackSummary[]>;
  refresh(options?: { allowExternal?: boolean }): Promise<ResolverPackOperationHandle>;
  previewConsent(id: string): Promise<ResolverPackConsentPreview>;
  install(id: string, consent: ResolverPackConsent): Promise<ResolverPackOperationHandle>;
  update(id: string, consent: ResolverPackConsent): Promise<ResolverPackOperationHandle>;
  remove(id: string): Promise<ResolverPackOperationHandle>;
  status(handleId: string, generation?: number): Promise<ResolverPackOperationStatus | null>;
  cancel(handleId: string, generation?: number): Promise<void>;
  settings(): Promise<ResolverPackSettings>;
  updateSettings(patch: Partial<ResolverPackSettings>): Promise<ResolverPackSettings>;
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
    /** Read an SSH server's host key without sending any credential. */
    probeHostKey(draft: ResolverSourceDraft): Promise<OperationHandle>;
    /** Retrieve one file of a saved source so it can be reviewed and imported. */
    readFile(sourceId: string, path: string): Promise<OperationHandle>;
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
  /** Dual stack was requested but only IPv4 could be bound. */
  degraded?: boolean;
}

export interface TrapQuery {
  from?: number;
  to?: number;
  source?: string;
  trap?: string;
  version?: number;
  text?: string;
  /** Matches the trap OID or name, the source address, or any varbind. */
  search?: string;
  /** Keep `text` and `search` from matching the community a proxy forwarded in a varbind. */
  hideTrapCommunity?: boolean;
  severity?: 'info' | 'warning' | 'critical';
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
  settings: {
    get(): Promise<AutomationSettings>;
    update(patch: Partial<AutomationSettings>): Promise<AutomationSettings>;
  };
  /** Queues one action against a synthetic trigger; it really runs. */
  test(action: AutomationAction, trigger: 'trap' | 'watch'): Promise<AutomationRun>;
}

export interface DiagnosticsPreviewRequest {
  redaction?: RedactionOptions;
  timeoutMs?: number;
  /** Optional note; the preview returns it redacted and create() exports that copy. */
  userNote?: string;
  /** UI preferences of the calling app; only allowlisted keys are exported. */
  appSettings?: Record<string, unknown>;
}

export interface DiagnosticsPreview {
  revision: string;
  sections: {
    id: DiagnosticSectionId;
    fileName: string;
    byteLength: number;
    /** The exact redacted text that create() will put in this file. */
    content: string;
    redactionCounts: Record<string, number>;
    error?: string;
    truncated: boolean;
  }[];
  warnings: string[];
  userNote?: string;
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
  /** Digest of the ZIP itself, quoted in the issue template. */
  sha256: string;
  /** When the engine deletes its copy if the artifact is not disposed earlier. */
  expiresAt: number;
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

export interface MonitoringExportPreview {
  validation: MonitoringExportValidation;
  files: { name: string; content: string }[];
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
  /** Renders an unsaved draft so its files can be inspected; nothing is written. */
  preview(draft: MonitoringExportDraft): Promise<MonitoringExportPreview>;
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
  /** Set when stored data was unreadable; the rule is then disabled until saved again. */
  diagnostic?: string;
  name: string;
  enabled: boolean;
  priority: number;
  condition: TrapRuleCondition;
  actions: TrapRuleActions;
  createdAt: number;
  updatedAt: number;
}

export type TrapRuleDraft = Omit<TrapRule, 'id' | 'createdAt' | 'updatedAt' | 'diagnostic'>;
export type NotificationAgentSendRequest = NotificationPayload & {
  agentId: string;
  /** Destination UDP port; the profile's SNMP port is never used. Default 162. */
  port?: number;
};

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
  /** UDP port that answered. */
  port?: number;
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
    /**
     * Like `text`, plus the lines that were not understood. `keyColumnOid` (for
     * example ifDescr) aligns table indexes by that column's values.
     */
    textReport(
      a: string,
      b: string,
      options?: { keyColumnOid?: string },
    ): Promise<{ rows: WalkDiffRow[]; unrecognizedA: number; unrecognizedB: number }>;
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
  /** Loaded user modules that import, directly or transitively, from this module. */
  dependents(moduleName: string): Promise<string[]>;
  unload(moduleName: string, options?: { withDependents?: boolean }): Promise<void>;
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
  /** The instance cap was reached and more values exist on the device. */
  truncated?: boolean;
}

export type LiveMibWriteRequest = AgentTarget & {
  varbind: SnmpVarbindInput;
  verify?: boolean;
};

export interface LiveMibWriteResult {
  value: DecodedVarbind;
  /** The verification read differs from the requested value; `value` is what the device holds. */
  mismatch?: boolean;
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
    /**
     * Appliance only, set by its control plane and never by a tenant: the private networks
     * that outbound connections may reach. Kept for the next start.
     */
    setDestinationPolicy(policy: {
      privateNetworks: 'allow' | 'restrict';
      allowed: string[];
    }): Promise<void>;
  };
  packets: {
    history(): Promise<PacketTraceEvent[]>;
    status(): Promise<PacketTraceServiceStatus>;
    updateSettings(patch: Partial<PacketTraceSettings>): Promise<PacketTraceServiceStatus>;
    retryPersistence(): Promise<PacketTraceServiceStatus>;
    clear(): Promise<void>;
    export: {
      /** A masked file carries no v1/v2c community; its id says so. */
      create(options?: {
        maskCommunities?: boolean;
      }): Promise<{ id: string; fileName: string; byteLength: number }>;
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
