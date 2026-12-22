import type { HttpClient, SshFileClient } from '@mibbeacon/transport';

export type SourceKind =
  | 'cache'
  | 'http-template'
  | 'github-tree'
  | 'json-catalog'
  | 'ftp'
  | 'sftp'
  | 'scp'
  | 'webdav';
export type HttpAuthKind = 'none' | 'basic';

export interface SourceConfigBase {
  id: string;
  kind: SourceKind;
  name: string;
  enabled: boolean;
  priority: number;
  builtIn?: boolean;
  testModule?: string;
  /** Set only when a persisted source was disabled because its configuration is invalid. */
  validationError?: string;
  /** Runtime usage counters kept separately from editable source configuration. */
  stats?: { lastUsedAt?: number; lastResult?: string; cacheHits: number };
}

export interface CacheSourceConfig extends SourceConfigBase {
  kind: 'cache';
}

export interface HttpAuthConfig {
  authKind: HttpAuthKind;
  username?: string;
  passwordRef?: string;
  headers?: Record<string, string>;
  /** Header name to SecretStore reference. Values are resolved only at request time. */
  secretHeaders?: Record<string, string>;
}

export interface HttpTemplateSourceConfig extends SourceConfigBase, HttpAuthConfig {
  kind: 'http-template';
  urlTemplate: string;
  fixedExtension?: string;
  /** Optional case-insensitive regular expression used by specialized sources. */
  modulePattern?: string;
}

export interface GitHubTreeSourceConfig extends SourceConfigBase {
  kind: 'github-tree';
  owner: string;
  repo: string;
  branch: string;
  pathPrefix?: string;
  tokenRef?: string;
  refreshDays?: number;
}

export interface FtpSourceConfig extends SourceConfigBase {
  kind: 'ftp';
  host: string;
  port?: number;
  secure: 'none' | 'ftps-explicit';
  anonymous: boolean;
  username?: string;
  passwordRef?: string;
  pathTemplate: string;
  fixedExtension?: string;
}

export interface JsonCatalogSourceConfig extends SourceConfigBase, HttpAuthConfig {
  kind: 'json-catalog';
  catalogUrl: string;
  urlQuery: string;
  nameQuery?: string;
  refreshDays?: number;
  /** Extra `host[:port]` values the catalog may point downloads at. */
  additionalHosts?: string[];
  /** Server hosts only: let those extra hosts resolve to private addresses. */
  allowPrivateNetwork?: boolean;
}

export interface WebDavSourceConfig extends SourceConfigBase {
  kind: 'webdav';
  baseUrl: string;
  root: string;
  auth: HttpAuthConfig;
}

export interface SshSourceConfigBase extends SourceConfigBase {
  host: string;
  port?: number;
  root: string;
  username: string;
  credentialRef?: string;
  /** Public/export marker; the credential value and reference are never exported. */
  credentialRequired?: boolean;
  credentialKind: 'password' | 'private-key';
  passphraseRef?: string;
  /** Exact accepted host key fingerprint, without the optional sha256: prefix. */
  hostKeySha256: string;
}

export interface SftpSourceConfig extends SshSourceConfigBase {
  kind: 'sftp';
}

export interface ScpSourceConfig extends SshSourceConfigBase {
  kind: 'scp';
  pathTemplate: string;
}

export type SourceConfig =
  | CacheSourceConfig
  | HttpTemplateSourceConfig
  | GitHubTreeSourceConfig
  | JsonCatalogSourceConfig
  | FtpSourceConfig
  | WebDavSourceConfig
  | SftpSourceConfig
  | ScpSourceConfig;

export interface SourceFetchFound {
  status: 'found';
  /** The module name requested from the source. */
  module: string;
  content: string;
  sourceId: string;
  location: string;
  /** The module name declared by the returned MIB. */
  moduleName?: string;
  warnings?: string[];
}

export interface SourceFetchNotFound {
  status: 'not-found';
  module: string;
  sourceId: string;
  httpStatus?: number;
  retryAfterMs?: number;
  reason?: string;
  stage?: 'configuration' | 'connect' | 'auth' | 'index' | 'fetch' | 'validation' | 'not-found' | 'retrieve';
  responseExcerpt?: string;
}

export type SourceFetchResult = SourceFetchFound | SourceFetchNotFound;

export interface SourceFetchContext {
  signal?: AbortSignal;
}

export interface SourceCandidate {
  module: string;
  sourceId: string;
  location?: string;
}

export interface SourceBrowseEntry {
  name: string;
  path: string;
  kind: 'directory' | 'file';
  size?: number;
  modifiedAt?: number;
}

export interface SourceBrowseResult {
  entries: SourceBrowseEntry[];
  truncated: boolean;
}

export interface MibSource {
  readonly id: string;
  readonly kind: SourceKind;
  readonly name: string;
  readonly enabled: boolean;
  readonly priority: number;
  readonly hosts: string[];
  fetch(module: string, context?: SourceFetchContext): Promise<SourceFetchResult>;
  browse?(path?: string, context?: SourceFetchContext): Promise<SourceBrowseResult | SourceBrowseEntry[]>;
  discover?(evidence: string[], context?: SourceFetchContext): Promise<SourceCandidate[]>;
  readFile?(path: string, context?: SourceFetchContext): Promise<Uint8Array>;
}

export type SecretResolver = (reference: string) => Promise<string | null>;

export interface SourceFactoryContext {
  http: HttpClient;
  ssh?: SshFileClient;
  resolveSecret?: SecretResolver;
}

export interface SourceIndexSnapshot {
  entries: Record<string, string>;
  etag?: string;
  refreshedAt: number;
}

export interface SourceIndexStore {
  load(): Promise<SourceIndexSnapshot | null>;
  save(snapshot: SourceIndexSnapshot): Promise<void>;
}
