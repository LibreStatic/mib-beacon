import { Client, type ConnectConfig, type SFTPWrapper, type Stats } from 'ssh2';
import { createHash } from 'node:crypto';
import { posix } from 'node:path';
import { TransportError, type TransportErrorStage } from '../errors';
import type {
  SecretStore,
  SshBrowseOptions,
  SshBrowseResult,
  SshConnectionOptions,
  SshFileClient,
  SshHostKeyProbe,
  SshPathOptions,
} from '../types';

const DEFAULT_TIMEOUT = 15_000;
const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;
const DEFAULT_MAX_ENTRIES = 1_000;
// POSIX file type bits of the SFTP mode field.
const S_IFMT = 0o170000;
const S_IFDIR = 0o040000;
const S_IFREG = 0o100000;
const S_IFLNK = 0o120000;

export interface NodeSshFileClientOptions {
  secrets: SecretStore;
  /** Checks a destination and returns the address to connect to. */
  resolveHost?: (host: string) => Promise<string>;
}

export function createNodeSshFileClient({
  secrets,
  resolveHost = async (host) => host,
}: NodeSshFileClientOptions): SshFileClient {
  /** The pinned host key, not the name, identifies the server. */
  const reach = async <T extends { host: string }>(o: T): Promise<T> => ({
    ...o,
    host: await resolveHost(o.host),
  });
  return {
    probeHostKey: async (o) => probeHostKey(await reach(o)),
    listSftp: async (o) => {
      validateBrowseOptions(o);
      return await withSftp(secrets, await reach(o), (sftp, progress) => list(sftp, o, progress));
    },
    readSftp: async (o) => {
      validateSshPathOptions(o);
      return await withSftp(secrets, await reach(o), (sftp, progress) => readSftp(sftp, o, progress));
    },
    readScp: async (o) => {
      validateSshPathOptions(o);
      // ssh2 exposes SFTP as the typed, non-shell file primitive; use it for
      // SCP-shaped retrieval so the path is still fetched without remote commands.
      return await withSftp(secrets, await reach(o), (sftp, progress) => readSftp(sftp, o, progress));
    },
  };
}

/**
 * Read the server's host key without authenticating. The verifier always rejects,
 * so no username-bound credential ever leaves this process before the user has
 * confirmed the fingerprint.
 */
async function probeHostKey(
  options: Omit<SshConnectionOptions, 'hostKeySha256'> & { hostKeySha256?: string },
): Promise<SshHostKeyProbe> {
  const expected = fingerprint(options.hostKeySha256);
  const client = new Client();
  let observed: string | undefined;
  try {
    await guarded(client, options, () =>
      new Promise<void>((_resolve, reject) => {
        client.once('ready', () => reject(new Error('SSH host key was not checked')));
        client.once('error', reject);
        client.connect({
          host: options.host,
          port: options.port ?? 22,
          username: options.username || 'probe',
          readyTimeout: options.timeoutMs ?? DEFAULT_TIMEOUT,
          agent: undefined,
          hostVerifier: (key: Buffer) => {
            observed = hostKeyFingerprint(key);
            return false;
          },
        });
      }),
    );
  } catch (error) {
    if (!observed) throw classify(error);
  }
  if (!observed) throw new TransportError('SSH host key was not observed', 'tls-host-key');
  if (expected === undefined)
    return { fingerprintSha256: observed, status: 'requires-confirmation' };
  if (observed !== expected) throw new TransportError('SSH host key mismatch', 'tls-host-key');
  return { fingerprintSha256: observed, status: 'match' };
}

/**
 * Run one SSH operation with an inactivity deadline that covers the handshake and
 * every later step: `progress` restarts it, so a long listing or download that
 * keeps advancing is not cut off. Socket errors, early closes and aborts reject
 * the pending work instead of leaving it unresolved or crashing the process.
 */
async function guarded<T>(
  client: Client,
  options: { timeoutMs?: number; signal?: AbortSignal },
  work: (progress: () => void) => Promise<T>,
): Promise<T> {
  if (options.signal?.aborted) throw new Error('SSH operation aborted');
  let fail!: (error: Error) => void;
  const failure = new Promise<never>((_resolve, reject) => {
    fail = reject;
  });
  // Stays attached for the whole life of the client: an 'error' event without a
  // listener is an uncaught exception.
  client.on('error', (error) => fail(error));
  client.on('close', () => fail(new TransportError('SSH connection closed', 'connect')));
  const abort = () => fail(new Error('SSH operation aborted'));
  options.signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(
    () => fail(new TransportError('SSH operation timed out', 'timeout')),
    options.timeoutMs ?? DEFAULT_TIMEOUT,
  );
  try {
    return await Promise.race([work(() => timer.refresh()), failure]);
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', abort);
    failure.catch(() => undefined);
    client.end();
    client.destroy();
  }
}

async function withSftp<T>(
  secrets: SecretStore,
  options: SshConnectionOptions,
  operation: (sftp: SFTPWrapper, progress: () => void) => Promise<T>,
): Promise<T> {
  if (!secrets.isEncrypted())
    throw new TransportError('Encrypted SSH credential storage is unavailable', 'configuration');
  const expected = fingerprint(options.hostKeySha256);
  if (!expected) throw new TransportError('SSH host key is not pinned', 'tls-host-key');
  const credential = await secrets.get(options.credentialRef);
  if (!credential)
    throw new TransportError('SSH credential reference is unavailable', 'configuration');
  const passphrase = options.passphraseRef
    ? ((await secrets.get(options.passphraseRef)) ?? undefined)
    : undefined;
  const client = new Client();
  let rejectedHostKey = false;
  try {
    return await guarded(client, options, async (progress) => {
      await new Promise<void>((resolve, reject) => {
        client.once('ready', () => resolve());
        client.once('error', reject);
        const config: ConnectConfig = {
          host: options.host,
          port: options.port ?? 22,
          username: options.username,
          ...(options.credentialKind === 'password'
            ? { password: credential }
            : { privateKey: credential, passphrase }),
          readyTimeout: options.timeoutMs ?? DEFAULT_TIMEOUT,
          tryKeyboard: false,
          agent: undefined,
          hostVerifier: (key: Buffer) => {
            rejectedHostKey = hostKeyFingerprint(key) !== expected;
            return !rejectedHostKey;
          },
        };
        client.connect(config);
      });
      const sftp = await new Promise<SFTPWrapper>((resolve, reject) =>
        client.sftp((error, value) => (error ? reject(error) : resolve(value))),
      );
      sftp.on('error', () => undefined);
      progress();
      return await operation(sftp, progress);
    });
  } catch (error) {
    if (rejectedHostKey)
      throw new TransportError('SSH host key mismatch: host verification failed', 'tls-host-key');
    throw classify(error);
  }
}

/** OpenSSH prints SHA-256 fingerprints as unpadded base64. */
function hostKeyFingerprint(key: Buffer): string {
  return createHash('sha256').update(key).digest('base64').replace(/=+$/, '');
}

function classify(error: unknown): Error {
  if (error instanceof TransportError) return error;
  const { message } = redact(error);
  const level = (error as { level?: string } | undefined)?.level;
  const code = (error as { code?: unknown } | undefined)?.code;
  let stage: TransportErrorStage | undefined;
  if (level === 'client-authentication' || /authentication methods failed|privateKey/i.test(message))
    stage = 'authentication';
  else if (level === 'client-timeout' || /timed out/i.test(message)) stage = 'timeout';
  else if (level === 'client-socket' || (typeof code === 'string' && /^E[A-Z]+/.test(code)))
    stage = 'connect';
  else if (typeof code === 'number') stage = 'index-list';
  else if (level === 'handshake' || level === 'client-ssh') stage = 'connect';
  return stage ? new TransportError(message, stage) : new Error(message);
}

async function list(
  sftp: SFTPWrapper,
  options: SshBrowseOptions,
  progress: () => void,
): Promise<SshBrowseResult> {
  const root = safePath(options.root);
  const rootReal = await realpath(sftp, root);
  const directory = await confined(sftp, posix.join(root, safePath(options.path ?? '.')), rootReal);
  const entries = await readdir(sftp, directory);
  const max = Math.min(options.maxEntries ?? DEFAULT_MAX_ENTRIES, DEFAULT_MAX_ENTRIES);
  const matching = options.filter
    ? entries.filter((entry) => options.filter!(entry.filename))
    : entries;
  const result: SshBrowseResult['entries'] = [];
  for (const entry of matching.slice(0, max)) {
    const path = posix.join(directory, entry.filename);
    // The listing already carries the attributes; only a link needs two more
    // round trips. A link that dangles or leaves the root is omitted; it must
    // not hide the rest of the directory.
    let stats = entry.attrs?.mode ? entry.attrs : await lstat(sftp, path);
    let resolved = path;
    if ((stats.mode & S_IFMT) === S_IFLNK) {
      const target = await realpath(sftp, path).catch(() => undefined);
      if (target === undefined || !isWithin(target, rootReal)) continue;
      const targetStats = await lstat(sftp, target).catch(() => undefined);
      if (!targetStats) continue;
      resolved = target;
      stats = targetStats;
    }
    progress();
    const type = stats.mode & S_IFMT;
    if (type === S_IFDIR || type === S_IFREG)
      result.push({
        name: entry.filename,
        path: posix.relative(rootReal, resolved) || '.',
        kind: type === S_IFDIR ? 'directory' : 'file',
        size: stats.size,
        modifiedAt: stats.mtime,
      });
  }
  return { entries: result, truncated: matching.length > max };
}

async function readSftp(
  sftp: SFTPWrapper,
  options: SshPathOptions,
  progress: () => void,
): Promise<Uint8Array> {
  const root = safePath(options.root ?? '/');
  const rootReal = await realpath(sftp, root);
  const target = await confined(sftp, posix.join(root, safePath(options.path)), rootReal);
  const stream = sftp.createReadStream(target);
  stream.on('data', progress);
  return streamBytes(
    stream,
    options.maxBytes ?? DEFAULT_MAX_BYTES,
    options.signal,
  );
}

export function validateSshPathOptions(options: SshPathOptions): void {
  const root = safePath(options.root ?? '/');
  const path = safePath(options.path);
  const target = options.path.startsWith('/') ? path : posix.join(root, path);
  if (!isWithin(target, root))
    throw new Error('SSH path escapes configured root');
}

function validateBrowseOptions(options: SshBrowseOptions): void {
  const root = safePath(options.root);
  const path = safePath(options.path ?? '.');
  if (!isWithin(posix.join(root, path), root)) throw new Error('SSH path escapes configured root');
  if (
    options.maxEntries !== undefined &&
    (!Number.isInteger(options.maxEntries) || options.maxEntries < 0)
  )
    throw new Error('SSH entry limit is invalid');
}

function safePath(input: string): string {
  if (input.includes('\0')) throw new Error('Invalid SSH path');
  let value = input;
  for (let i = 0; i < 3; i++) {
    const decoded = decodeURIComponent(value);
    if (decoded === value) break;
    value = decoded;
  }
  if (value.includes('\0') || value.split('/').includes('..')) throw new Error('Invalid SSH path');
  return posix.normalize(value.startsWith('/') ? value : `/${value}`);
}
function fingerprint(value?: string): string | undefined {
  return (
    value
      ?.trim()
      .replace(/^sha256:/i, '')
      .trim()
      .replace(/=+$/, '') || undefined
  );
}
function isWithin(child: string, root: string): boolean {
  return child === root || child.startsWith(`${root.replace(/\/$/, '')}/`);
}
async function confined(sftp: SFTPWrapper, path: string, root: string): Promise<string> {
  const value = await realpath(sftp, path);
  if (!isWithin(value, root)) throw new Error('SSH path escapes configured root');
  return value;
}
function redact(error: unknown): Error {
  const message = error instanceof Error ? error.message : 'SSH operation failed';
  return new Error(
    message.replace(/(password|passphrase|private key|credential)[:=]?[^\s]*/gi, '$1 redacted'),
  );
}
function realpath(sftp: SFTPWrapper, path: string): Promise<string> {
  return new Promise((resolve, reject) =>
    sftp.realpath(path, (e, p) => (e ? reject(e) : resolve(p))),
  );
}
function readdir(
  sftp: SFTPWrapper,
  path: string,
): Promise<Array<{ filename: string; attrs: Stats }>> {
  return new Promise((resolve, reject) =>
    sftp.readdir(path, (e, list) => (e ? reject(e) : resolve(list))),
  );
}
function lstat(sftp: SFTPWrapper, path: string): Promise<Stats> {
  return new Promise((resolve, reject) =>
    sftp.lstat(path, (e, stats) => (e ? reject(e) : resolve(stats))),
  );
}
function streamBytes(
  stream: NodeJS.ReadableStream & { destroy?: () => void },
  maxBytes: number,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    const abort = () => {
      stream.destroy?.();
      reject(new Error('SSH operation aborted'));
    };
    if (signal?.aborted) return abort();
    signal?.addEventListener('abort', abort, { once: true });
    stream.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        stream.destroy?.();
        reject(new Error('SSH download exceeds configured limit'));
      } else chunks.push(chunk);
    });
    stream.once('error', reject);
    stream.once('end', () => {
      signal?.removeEventListener('abort', abort);
      resolve(new Uint8Array(Buffer.concat(chunks)));
    });
  });
}
