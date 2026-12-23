/**
 * Platform abstraction interfaces (see docs/plans/01-architecture.md).
 *
 * These are the ONLY seam that differs between the Electron (Node) host and the
 * React Native host. Everything above transport is platform-agnostic.
 *
 * NOTE: node-net-snmp manages its own UDP sockets and crypto internally; on RN
 * those `require('dgram')` / `require('crypto')` calls are redirected by Metro
 * aliases (see apps/mobile/metro.config). The socket/crypto factories here exist
 * for OUR code (resolver FTP, future needs), not to feed node-net-snmp.
 */

// ---------------------------------------------------------------------------
// UDP
// ---------------------------------------------------------------------------

export type UdpFamily = 'udp4' | 'udp6';

export interface UdpMessage {
  data: Uint8Array;
  address: string;
  port: number;
}

export interface UdpSocket {
  bind(port?: number, address?: string): Promise<void>;
  send(data: Uint8Array, port: number, address: string): Promise<void>;
  onMessage(listener: (msg: UdpMessage) => void): () => void;
  onError(listener: (err: Error) => void): () => void;
  address(): { address: string; port: number } | null;
  close(): Promise<void>;
}

export interface UdpSocketFactory {
  create(family: UdpFamily): UdpSocket;
}

// ---------------------------------------------------------------------------
// TCP (used by the resolver's FTP source, plan 07)
// ---------------------------------------------------------------------------

export interface TcpTlsOptions {
  /** TLS server identity/SNI name. Defaults to the host passed to connect. */
  serverName?: string;
  /** Defaults to true. Disable only for explicitly trusted test/private endpoints. */
  rejectUnauthorized?: boolean;
}

export interface TcpSocket {
  connect(port: number, host: string, opts?: { tls?: boolean }): Promise<void>;
  /** Upgrade an established plaintext connection in place (for protocols such as explicit FTPS). */
  startTls(options?: TcpTlsOptions): Promise<void>;
  write(data: Uint8Array): Promise<void>;
  onData(listener: (data: Uint8Array) => void): () => void;
  onError(listener: (err: Error) => void): () => void;
  onClose(listener: () => void): () => void;
  end(): Promise<void>;
}

export interface TcpSocketFactory {
  create(): TcpSocket;
}

// ---------------------------------------------------------------------------
// Crypto (generic primitives; SNMP USM crypto is internal to node-net-snmp)
// ---------------------------------------------------------------------------

export interface CryptoProvider {
  randomBytes(n: number): Uint8Array;
  /** Lists available cipher names (used by the spike to probe DES availability). */
  availableCiphers(): string[];
  hasCipher(name: string): boolean;
  sha256(data: Uint8Array): Uint8Array;
  /**
   * Verifies a detached Ed25519 signature with a raw 32-byte public key. Only hosts
   * whose runtime lacks WebCrypto Ed25519 implement it.
   */
  verifyEd25519?(publicKey: Uint8Array, signature: Uint8Array, data: Uint8Array): boolean;
}

// ---------------------------------------------------------------------------
// Filesystem (content-addressed MIB cache, snapshots)
// ---------------------------------------------------------------------------

export interface FileStore {
  readText(path: string): Promise<string>;
  writeText(path: string, content: string): Promise<void>;
  appendText(path: string, content: string): Promise<void>;
  readBytes(path: string): Promise<Uint8Array>;
  writeBytes(path: string, data: Uint8Array): Promise<void>;
  exists(path: string): Promise<boolean>;
  remove(path: string): Promise<void>;
  ensureDir(path: string): Promise<void>;
  /** Absolute path to the app's private data directory. */
  dataDir(): string;
  join(...segments: string[]): string;
}

// ---------------------------------------------------------------------------
// SQLite storage
// ---------------------------------------------------------------------------

export type SqlValue = string | number | null | Uint8Array;

export interface StorageAdapter {
  exec(sql: string): void;
  run(sql: string, params?: SqlValue[]): { changes: number; lastInsertRowid: number };
  get<T = Record<string, SqlValue>>(sql: string, params?: SqlValue[]): T | undefined;
  all<T = Record<string, SqlValue>>(sql: string, params?: SqlValue[]): T[];
  transaction<T>(fn: () => T): T;
  close(): void;
}

export interface StorageFactory {
  open(filePath: string): StorageAdapter;
}

// ---------------------------------------------------------------------------
// Secret store (SNMP credentials — never plaintext SQLite)
// ---------------------------------------------------------------------------

export interface SecretStore {
  set(key: string, value: string): Promise<void>;
  get(key: string): Promise<string | null>;
  delete(key: string): Promise<void>;
  /** True if the backing store actually encrypts at rest. */
  isEncrypted(): boolean;
}

// ---------------------------------------------------------------------------
// HTTP (resolver online sources)
// ---------------------------------------------------------------------------

export interface HttpRequest {
  url: string;
  method?: 'GET' | 'POST' | 'HEAD' | 'PROPFIND';
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Cap on downloaded bytes; reject beyond it (guards against soft-200 giants). */
  maxBytes?: number;
  /**
   * Called with the request URL and with every redirect target before it is
   * contacted. Throw to refuse the hop.
   */
  checkUrl?: (url: URL) => void;
  /** Refuse hosts that resolve to loopback, private, or link-local addresses. */
  denyPrivateAddresses?: (url: URL) => boolean;
}

export interface HttpResponse {
  status: number;
  ok: boolean;
  headers: Record<string, string>;
  text: string;
  bytes: number;
}

export interface HttpClient {
  fetch(req: HttpRequest): Promise<HttpResponse>;
}

export interface CommandResult {
  exitCode: number | null;
  signal?: string;
  stdout?: string;
  stderr?: string;
  truncated?: boolean;
  /** The time limit passed; the command was stopped and its outcome is not known. */
  timedOut?: boolean;
}

export type CommandKind = 'direct' | 'shell';

export interface CommandRunOptions {
  signal?: AbortSignal;
  onLine?: (line: string, stream: 'stdout' | 'stderr') => void;
  kind?: CommandKind;
  cwd?: string;
  env?: Record<string, string>;
  timeoutMs?: number;
  maxOutputBytes?: number;
}

export interface CommandRunner {
  run(command: string, args: string[], options?: CommandRunOptions): Promise<CommandResult>;
}

export interface NotificationSink {
  notify(input: { title: string; body: string }): Promise<void>;
}

export interface SoundPlayer {
  play(soundId: string, repeat: 1 | 2 | 3): Promise<void>;
}

export interface EmailRequest {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password: string;
  to: string[];
  subject: string;
  text: string;
  /** Optional CA material is supplied by reference-resolved host policy. */
  ca?: string;
}

export type EmailDeliveryPhase = 'connect' | 'tls' | 'auth' | 'accepted' | 'unknown';

export interface EmailResult {
  accepted: string[];
  rejected: string[];
}

export interface SmtpDeliveryError extends Error {
  phase: 'configuration' | 'connect' | 'tls' | 'auth' | 'rejected' | 'data';
  /** True when the server certainly did not accept the message. */
  notAccepted: boolean;
  /** True for a transient failure that is safe to retry. */
  retryable: boolean;
}

export interface EmailClient {
  send(request: EmailRequest): Promise<EmailResult>;
}

// ---------------------------------------------------------------------------
// Pinned SSH file transport (Node hosts only)
// ---------------------------------------------------------------------------

export type SshCredentialKind = 'password' | 'private-key';

export interface SshConnectionOptions {
  host: string;
  port?: number;
  username: string;
  credentialRef: string;
  credentialKind: SshCredentialKind;
  passphraseRef?: string;
  /** OpenSSH public-key SHA-256 fingerprint; the sha256: prefix and padding are optional. */
  hostKeySha256?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface SshPathOptions extends SshConnectionOptions {
  path: string;
  root?: string;
  maxBytes?: number;
}

export interface SshBrowseOptions extends SshConnectionOptions {
  root: string;
  path?: string;
  maxEntries?: number;
  /** Applied to file names before the entry limit. */
  filter?: (name: string) => boolean;
}

export interface SshHostKeyProbe {
  fingerprintSha256: string;
  status: 'match' | 'requires-confirmation';
}

export interface SshFileEntry {
  name: string;
  path: string;
  kind: 'directory' | 'file';
  size?: number;
  modifiedAt?: number;
}

export interface SshBrowseResult {
  entries: SshFileEntry[];
  truncated: boolean;
}

export interface SshFileClient {
  probeHostKey(options: Omit<SshConnectionOptions, 'hostKeySha256'> & { hostKeySha256?: string }): Promise<SshHostKeyProbe>;
  listSftp(options: SshBrowseOptions): Promise<SshBrowseResult>;
  readSftp(options: SshPathOptions): Promise<Uint8Array>;
  readScp(options: SshPathOptions): Promise<Uint8Array>;
}

/** Runtime that owns a transport instance. Used for capability negotiation. */
export type RuntimeTransportHost =
  | 'desktop-embedded'
  | 'desktop-daemon'
  | 'android'
  | 'ios'
  | 'appliance'
  | 'cli-local'
  | 'cli-remote';

// ---------------------------------------------------------------------------
// The complete platform surface handed to the engine.
// ---------------------------------------------------------------------------

/** Which private networks an appliance may connect to; public ones are always reachable. */
export interface DestinationPolicy {
  privateNetworks: 'allow' | 'restrict';
  /** IP addresses and CIDR blocks reachable under `restrict`. */
  allowed: string[];
}

export interface Transport {
  /** Present on appliance hosts, which refuse loopback, link-local, and metadata addresses. */
  destinations?: { setPolicy(policy: DestinationPolicy): void };
  udp: UdpSocketFactory;
  tcp: TcpSocketFactory;
  crypto: CryptoProvider;
  files: FileStore;
  storage: StorageFactory;
  secrets: SecretStore;
  http: HttpClient;
  /** Present only on hosts allowed to spawn a fixed system command. */
  commands?: CommandRunner;
  notifications?: NotificationSink;
  sounds?: SoundPlayer;
  email?: EmailClient;
  ssh?: SshFileClient;
  /** Which platform backend is active (for diagnostics/logging only). */
  readonly platform: 'node' | 'react-native';
  /** Runtime host that owns this transport. */
  readonly host: RuntimeTransportHost;
  /** Host OS used only for fixed platform command argument selection. */
  readonly hostOs?: string;
}

export const USER_AGENT = 'MIBBeacon/0.0.0 (+https://github.com/LibreStatic/mib-beacon)';
