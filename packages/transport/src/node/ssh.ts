import { Client, type ConnectConfig, type SFTPWrapper, type Stats } from 'ssh2';
import { createHash } from 'node:crypto';
import { posix } from 'node:path';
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

export interface NodeSshFileClientOptions {
  secrets: SecretStore;
}

export function createNodeSshFileClient({ secrets }: NodeSshFileClientOptions): SshFileClient {
  return {
    probeHostKey: (o) => connect(secrets, o),
    listSftp: async (o) => {
      validateBrowseOptions(o);
      return await withSftp(secrets, o, (sftp) => list(sftp, o));
    },
    readSftp: async (o) => {
      validateSshPathOptions(o);
      return await withSftp(secrets, o, (sftp) => readSftp(sftp, o));
    },
    readScp: async (o) => {
      validateSshPathOptions(o);
      // ssh2 exposes SFTP as the typed, non-shell file primitive; use it for
      // SCP-shaped retrieval so the path is still fetched without remote commands.
      return await withSftp(secrets, o, (sftp) => readSftp(sftp, o));
    },
  };
}

async function connect<T>(
  secrets: SecretStore,
  options: SshConnectionOptions,
  operation?: (client: Client) => Promise<T> | undefined,
): Promise<T | SshHostKeyProbe> {
  if (!secrets.isEncrypted()) throw new Error('Encrypted SSH credential storage is unavailable');
  const credential = await secrets.get(options.credentialRef);
  if (!credential) throw new Error('SSH credential reference is unavailable');
  const passphrase = options.passphraseRef
    ? ((await secrets.get(options.passphraseRef)) ?? undefined)
    : undefined;
  const expected = fingerprint(options.hostKeySha256);
  const client = new Client();
  let observed: string | undefined;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT;
  const abort = () => client.end();
  if (options.signal?.aborted) throw new Error('SSH operation aborted');
  options.signal?.addEventListener('abort', abort, { once: true });
  try {
    await new Promise<void>((resolve, reject) => {
      const onReady = () => {
        client.off('error', reject);
        resolve();
      };
      client.once('ready', onReady);
      client.once('error', reject);
      const config: ConnectConfig = {
        host: options.host,
        port: options.port ?? 22,
        username: options.username,
        ...(options.credentialKind === 'password'
          ? { password: credential }
          : { privateKey: credential, passphrase }),
        readyTimeout: timeoutMs,
        tryKeyboard: false,
        agent: undefined,
        hostVerifier: (key: Buffer) => {
          observed = createHash('sha256').update(key).digest('base64');
          return expected === undefined || observed === expected;
        },
      };
      client.connect(config);
    });
    if (!observed) throw new Error('SSH host key was not observed');
    if (expected === undefined)
      return { fingerprintSha256: observed, status: 'requires-confirmation' };
    if (observed !== expected) throw new Error('SSH host key mismatch');
    return operation
      ? ((await operation(client)) as T)
      : { fingerprintSha256: observed, status: 'match' };
  } catch (error) {
    throw redact(error);
  } finally {
    options.signal?.removeEventListener('abort', abort);
    client.end();
  }
}

async function withSftp<T>(
  secrets: SecretStore,
  options: SshConnectionOptions,
  operation: (sftp: SFTPWrapper) => Promise<T>,
): Promise<T> {
  return (await connect(
    secrets,
    options,
    (client) =>
      new Promise<T>((resolve, reject) =>
        client.sftp((error, sftp) =>
          error ? reject(error) : operation(sftp).then(resolve, reject),
        ),
      ) as Promise<T>,
  )) as T;
}

async function list(sftp: SFTPWrapper, options: SshBrowseOptions): Promise<SshBrowseResult> {
  const root = safePath(options.root);
  const rootReal = await realpath(sftp, root);
  const directory = await confined(sftp, posix.join(root, safePath(options.path ?? '.')), rootReal);
  const entries = await readdir(sftp, directory);
  const max = Math.min(options.maxEntries ?? DEFAULT_MAX_ENTRIES, DEFAULT_MAX_ENTRIES);
  const result: SshBrowseResult['entries'] = [];
  for (const entry of entries.slice(0, max)) {
    const path = posix.join(directory, entry.filename);
    const stats = await lstat(sftp, path);
    const resolved = await realpath(sftp, path);
    if (!isWithin(resolved, rootReal)) throw new Error('SSH path escapes configured root');
    if (stats.isDirectory() || stats.isFile())
      result.push({
        name: entry.filename,
        path: posix.relative(rootReal, resolved) || '.',
        kind: stats.isDirectory() ? 'directory' : 'file',
        size: stats.size,
        modifiedAt: stats.mtime,
      });
  }
  return { entries: result, truncated: entries.length > max };
}

async function readSftp(sftp: SFTPWrapper, options: SshPathOptions): Promise<Uint8Array> {
  const root = safePath(options.root ?? '/');
  const rootReal = await realpath(sftp, root);
  const target = await confined(sftp, posix.join(root, safePath(options.path)), rootReal);
  return streamBytes(
    sftp.createReadStream(target),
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
  return value?.replace(/^sha256:/i, '').trim() || undefined;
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
