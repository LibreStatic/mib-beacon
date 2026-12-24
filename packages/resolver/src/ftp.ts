import { TransportError, type TcpSocket, type TcpSocketFactory } from '@mibbeacon/transport';
import { getMibFilenameVariants } from './sources/variants';
import type {
  FtpSourceConfig,
  MibSource,
  SecretResolver,
  SourceBrowseEntry,
  SourceBrowseResult,
  SourceFetchResult,
} from './sources/types';
import { validateMibContent } from './sources/validator';

export type FtpSecurity = 'none' | 'ftps-explicit';

export interface FtpRetrieveRequest {
  host: string;
  port?: number;
  secure: FtpSecurity;
  username?: string;
  password?: string;
  path: string;
  timeoutMs?: number;
  maxBytes?: number;
  signal?: AbortSignal;
}

export interface FtpClient {
  retrieve(request: FtpRetrieveRequest): Promise<Uint8Array>;
  list?(request: FtpListRequest): Promise<SourceBrowseResult>;
}

export interface FtpListRequest extends Omit<FtpRetrieveRequest, 'path' | 'maxBytes'> {
  path: string;
  maxEntries?: number;
}

export function renderFtpPath(template: string, moduleVariant: string): string {
  return template.includes('@mib@')
    ? template.replaceAll('@mib@', moduleVariant)
    : `${template}${moduleVariant}`;
}

export function buildFtpPathCandidates(
  pathTemplate: string,
  moduleName: string,
  fixedExtension?: string,
): string[] {
  return getMibFilenameVariants(moduleName, fixedExtension).map((filename) =>
    renderFtpPath(pathTemplate, filename),
  );
}

interface FtpReply {
  code: number;
  message: string;
}

class FtpProtocolError extends TransportError {
  constructor(
    readonly code: number,
    readonly step: string,
    message: string,
  ) {
    super(
      `FTP ${step} failed (${code}): ${message}`,
      code === 530 || code === 332 || step === 'login'
        ? 'authentication'
        : /TLS|protection/.test(step)
          ? 'tls-host-key'
          : step === 'welcome'
            ? 'connect'
            : 'index-list',
    );
    this.name = 'FtpProtocolError';
  }
}

class ControlReplies {
  private readonly pending: Array<(reply: FtpReply) => void> = [];
  private readonly replies: FtpReply[] = [];
  private buffer = '';
  private multilineCode: string | null = null;
  private multiline = '';

  constructor(socket: TcpSocket) {
    const decoder = new TextDecoder();
    socket.onData((data) => this.feed(decoder.decode(data, { stream: true })));
  }

  next(timeoutMs: number, signal?: AbortSignal): Promise<FtpReply> {
    const reply = this.replies.shift();
    if (reply) return Promise.resolve(reply);
    return withTimeout(new Promise<FtpReply>((resolve) => this.pending.push(resolve)), timeoutMs, 'FTP response timed out', signal);
  }

  private feed(text: string): void {
    this.buffer += text;
    let newline = this.buffer.indexOf('\n');
    while (newline >= 0) {
      const line = this.buffer.slice(0, newline).replace(/\r$/, '');
      this.buffer = this.buffer.slice(newline + 1);
      this.consumeLine(line);
      newline = this.buffer.indexOf('\n');
    }
  }

  private consumeLine(line: string): void {
    const match = /^(\d{3})([ -])(.*)$/.exec(line);
    if (!match) {
      if (this.multilineCode) this.multiline += `${line}\n`;
      return;
    }
    const [, code, separator, message] = match;
    if (!code || separator === undefined || message === undefined) return;
    if (!this.multilineCode && separator === '-') {
      this.multilineCode = code;
      this.multiline = `${message}\n`;
      return;
    }
    if (this.multilineCode) {
      this.multiline += message;
      if (code === this.multilineCode && separator === ' ') {
        this.deliver({ code: Number(code), message: this.multiline });
        this.multilineCode = null;
        this.multiline = '';
      }
      return;
    }
    this.deliver({ code: Number(code), message });
  }

  private deliver(reply: FtpReply): void {
    const waiter = this.pending.shift();
    if (waiter) waiter(reply);
    else this.replies.push(reply);
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (callback: () => void): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      callback();
    };
    const onAbort = () => finish(() => reject(new Error('operation aborted')));
    const timer = setTimeout(() => finish(() => reject(new Error(message))), timeoutMs);
    if (signal?.aborted) onAbort();
    else signal?.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => finish(() => resolve(value)),
      (error: unknown) => finish(() => reject(error)),
    );
  });
}

function expectCode(reply: FtpReply, accepted: readonly number[], stage: string): void {
  if (!accepted.includes(reply.code)) {
    throw new FtpProtocolError(reply.code, stage, reply.message);
  }
}

function isFileUnavailable(error: unknown): boolean {
  return error instanceof FtpProtocolError
    && error.step === 'retrieve'
    && (error.code === 450 || error.code === 550);
}

function parsePassivePort(message: string): number {
  const match = /\((\d+),(\d+),(\d+),(\d+),(\d+),(\d+)\)/.exec(message);
  if (!match) throw new Error(`FTP PASV returned an invalid address: ${message}`);
  const high = Number(match[5]);
  const low = Number(match[6]);
  return high * 256 + low;
}

async function command(socket: TcpSocket, replies: ControlReplies, text: string, timeoutMs: number, signal?: AbortSignal): Promise<FtpReply> {
  await withTimeout(socket.write(new TextEncoder().encode(`${text}\r\n`)), timeoutMs, 'FTP write timed out', signal);
  return replies.next(timeoutMs, signal);
}

export class PassiveFtpClient implements FtpClient {
  constructor(private readonly sockets: TcpSocketFactory) {}

  async retrieve(request: FtpRetrieveRequest): Promise<Uint8Array> {
    if (/[\r\n]/.test(request.path)) throw new Error('invalid FTP path: newlines are not allowed');
    if (/[\r\n]/.test(request.username ?? '') || /[\r\n]/.test(request.password ?? '')) {
      throw new Error('invalid FTP credentials: newlines are not allowed');
    }
    const timeoutMs = request.timeoutMs ?? 15_000;
    const maxBytes = request.maxBytes ?? 5 * 1024 * 1024;
    const control = this.sockets.create();
    let data: TcpSocket | undefined;
    try {
      await withTimeout(control.connect(request.port ?? 21, request.host), timeoutMs, 'FTP connection timed out', request.signal);
      const replies = new ControlReplies(control);
      expectCode(await replies.next(timeoutMs, request.signal), [220], 'welcome');
      if (request.secure === 'ftps-explicit') {
        expectCode(await command(control, replies, 'AUTH TLS', timeoutMs, request.signal), [234], 'TLS authorization');
        await withTimeout(
          control.startTls({ serverName: request.host }),
          timeoutMs,
          'FTP TLS negotiation timed out',
          request.signal,
        );
        expectCode(await command(control, replies, 'PBSZ 0', timeoutMs, request.signal), [200], 'protection buffer size');
        expectCode(await command(control, replies, 'PROT P', timeoutMs, request.signal), [200], 'data protection');
      }
      const username = request.username ?? 'anonymous';
      const userReply = await command(control, replies, `USER ${username}`, timeoutMs, request.signal);
      if (userReply.code === 331) {
        const password = request.password ?? 'mibbeacon@';
        expectCode(await command(control, replies, `PASS ${password}`, timeoutMs, request.signal), [230], 'login');
      } else {
        expectCode(userReply, [230], 'login');
      }
      expectCode(await command(control, replies, 'TYPE I', timeoutMs, request.signal), [200], 'binary mode');
      const passivePort = parsePassivePort((await command(control, replies, 'PASV', timeoutMs, request.signal)).message);
      data = this.sockets.create();
      const dataSocket = data;
      const chunks: Uint8Array[] = [];
      let size = 0;
      await withTimeout(dataSocket.connect(passivePort, request.host), timeoutMs, 'FTP data connection timed out', request.signal);
      if (request.secure === 'ftps-explicit') {
        await withTimeout(
          dataSocket.startTls({ serverName: request.host }),
          timeoutMs,
          'FTP data TLS negotiation timed out',
          request.signal,
        );
      }
      const closed = new Promise<void>((resolve, reject) => {
        dataSocket.onData((chunk) => {
          size += chunk.byteLength;
          if (size > maxBytes) reject(new Error(`FTP response exceeds ${maxBytes} bytes`));
          else chunks.push(chunk);
        });
        dataSocket.onError(reject);
        dataSocket.onClose(resolve);
      });
      // A refused RETR leaves this promise unawaited when the server resets the connection.
      closed.catch(() => undefined);
      expectCode(await command(control, replies, `RETR ${request.path}`, timeoutMs, request.signal), [125, 150], 'retrieve');
      await withTimeout(closed, timeoutMs, 'FTP data transfer timed out', request.signal);
      expectCode(await replies.next(timeoutMs, request.signal), [226, 250], 'transfer completion');
      await command(control, replies, 'QUIT', timeoutMs, request.signal).catch(() => undefined);
      await dataSocket.end();
      data = undefined;
      const result = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
      return result;
    } finally {
      await data?.end().catch(() => undefined);
      await control.end();
    }
  }

  async list(request: FtpListRequest): Promise<SourceBrowseResult> {
    if (!safeFtpPath(request.path)) throw new Error('invalid FTP browse path');
    if (/\r|\n/.test(request.username ?? '') || /\r|\n/.test(request.password ?? ''))
      throw new Error('invalid FTP credentials: newlines are not allowed');
    const timeoutMs = request.timeoutMs ?? 15_000;
    const maxEntries = Math.min(request.maxEntries ?? 1_000, 1_000);
    const control = this.sockets.create();
    let replies: ControlReplies | undefined;
    try {
      replies = await loginFtp(control, request, timeoutMs);
      const listing = await this.readListing(control, replies, request, 'MLSD', timeoutMs);
      // A reply with content that is not MLSD facts must not read as an empty folder.
      if (listing !== null && (!listing.trim() || hasMlsdFacts(listing)))
        return parseFtpListing(listing, maxEntries);
      const fallback = await this.readListing(control, replies, request, 'LIST', timeoutMs);
      if (fallback === null) throw new Error('FTP directory listing is unavailable');
      return parseFtpListing(fallback, maxEntries);
    } finally {
      if (replies) await command(control, replies, 'QUIT', timeoutMs, request.signal).catch(
        () => undefined,
      );
      await control.end();
    }
  }

  private async readListing(
    control: TcpSocket,
    replies: ControlReplies,
    request: FtpListRequest,
    operation: 'MLSD' | 'LIST',
    timeoutMs: number,
  ): Promise<string | null> {
    const passivePort = parsePassivePort(
      (await command(control, replies, 'PASV', timeoutMs, request.signal)).message,
    );
    const data = this.sockets.create();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      await withTimeout(data.connect(passivePort, request.host), timeoutMs, 'FTP data connection timed out', request.signal);
      if (request.secure === 'ftps-explicit')
        await withTimeout(data.startTls({ serverName: request.host }), timeoutMs, 'FTP data TLS negotiation timed out', request.signal);
      const closed = new Promise<void>((resolve, reject) => {
        data.onData((chunk) => {
          size += chunk.byteLength;
          if (size > 2 * 1024 * 1024) reject(new Error('FTP directory listing exceeds 2 MiB'));
          else chunks.push(chunk);
        });
        data.onError(reject);
        data.onClose(resolve);
      });
      // A refused MLSD leaves this promise unawaited when the server resets the connection.
      closed.catch(() => undefined);
      const reply = await command(control, replies, `${operation} ${request.path}`, timeoutMs, request.signal);
      if (![125, 150].includes(reply.code)) return null;
      await withTimeout(closed, timeoutMs, 'FTP directory listing timed out', request.signal);
      expectCode(await replies.next(timeoutMs, request.signal), [226, 250], 'directory listing');
      return new TextDecoder().decode(concat(chunks, size));
    } finally {
      await data.end().catch(() => undefined);
    }
  }
}


export class FtpSource implements MibSource {
  readonly id: string;
  readonly kind = 'ftp' as const;
  readonly name: string;
  readonly enabled: boolean;
  readonly priority: number;
  readonly hosts: string[];

  constructor(
    private readonly config: FtpSourceConfig,
    private readonly client: FtpClient,
    private readonly resolveSecret?: SecretResolver,
  ) {
    this.id = config.id;
    this.name = config.name;
    this.enabled = config.enabled;
    this.priority = config.priority;
    this.hosts = [config.host];
  }

  async fetch(module: string, context?: { signal?: AbortSignal }): Promise<SourceFetchResult> {
    if (context?.signal?.aborted) throw new Error('operation aborted');
    const password = this.config.passwordRef
      ? await this.resolvePassword(this.config.passwordRef)
      : undefined;
    let validationFailure: { reason: string; responseExcerpt: string } | undefined;
    for (const path of buildFtpPathCandidates(this.config.pathTemplate, module, this.config.fixedExtension)) {
      if (context?.signal?.aborted) throw new Error('operation aborted');
      try {
        const bytes = await this.client.retrieve({
          host: this.config.host,
          port: this.config.port,
          secure: this.config.secure,
          username: this.config.anonymous ? undefined : this.config.username,
          password: this.config.anonymous ? undefined : password,
          path,
          signal: context?.signal,
        });
        const content = new TextDecoder().decode(bytes);
        const validation = validateMibContent(module, content);
        if (!validation.ok) {
          validationFailure = {
            reason: `Validation failed: ${validation.message}`,
            responseExcerpt: content.slice(0, 240),
          };
          continue;
        }
        const protocol = this.config.secure === 'ftps-explicit' ? 'ftps' : 'ftp';
        const port = this.config.port ? `:${this.config.port}` : '';
        return {
          status: 'found',
          module,
          content,
          sourceId: this.id,
          location: `${protocol}://${this.config.host}${port}${path.startsWith('/') ? path : `/${path}`}`,
          moduleName: validation.moduleName,
          warnings: validation.warnings,
        };
      } catch (error) {
        if (isFileUnavailable(error)) continue;
        throw error;
      }
    }
    return validationFailure
      ? {
          status: 'not-found', module, sourceId: this.id, stage: 'validation',
          reason: validationFailure.reason, responseExcerpt: validationFailure.responseExcerpt,
        }
      : { status: 'not-found', module, sourceId: this.id, stage: 'not-found' };
  }

  /** Read one file picked in the browser. */
  async readFile(path: string, context: { signal?: AbortSignal } = {}): Promise<Uint8Array> {
    if (!safeFtpPath(path)) throw new Error('invalid FTP file path');
    const password = this.config.passwordRef
      ? await this.resolvePassword(this.config.passwordRef)
      : undefined;
    return this.client.retrieve({
      host: this.config.host,
      port: this.config.port,
      secure: this.config.secure,
      username: this.config.anonymous ? undefined : this.config.username,
      password: this.config.anonymous ? undefined : password,
      path,
      signal: context.signal,
    });
  }

  async browse(path = '', context: { signal?: AbortSignal } = {}): Promise<SourceBrowseResult> {
    if (!this.client.list) throw new Error('FTP directory browsing is unavailable');
    const password = this.config.passwordRef
      ? await this.resolvePassword(this.config.passwordRef)
      : undefined;
    return this.client.list({
      host: this.config.host,
      port: this.config.port,
      secure: this.config.secure,
      username: this.config.anonymous ? undefined : this.config.username,
      password: this.config.anonymous ? undefined : password,
      path: path || browseDirectory(this.config.pathTemplate),
      signal: context.signal,
    });
  }

  private async resolvePassword(reference: string): Promise<string> {
    if (!this.resolveSecret) throw new Error('FTP passwordRef requires a secret resolver');
    const value = await this.resolveSecret(reference);
    if (value === null) throw new Error(`Secret not found: ${reference}`);
    return value;
  }
}

async function loginFtp(
  control: TcpSocket,
  request: FtpListRequest,
  timeoutMs: number,
): Promise<ControlReplies> {
  await withTimeout(control.connect(request.port ?? 21, request.host), timeoutMs, 'FTP connection timed out', request.signal);
  const replies = new ControlReplies(control);
  expectCode(await replies.next(timeoutMs, request.signal), [220], 'welcome');
  if (request.secure === 'ftps-explicit') {
    expectCode(await command(control, replies, 'AUTH TLS', timeoutMs, request.signal), [234], 'TLS authorization');
    await withTimeout(control.startTls({ serverName: request.host }), timeoutMs, 'FTP TLS negotiation timed out', request.signal);
    expectCode(await command(control, replies, 'PBSZ 0', timeoutMs, request.signal), [200], 'protection buffer size');
    expectCode(await command(control, replies, 'PROT P', timeoutMs, request.signal), [200], 'data protection');
  }
  const userReply = await command(control, replies, `USER ${request.username ?? 'anonymous'}`, timeoutMs, request.signal);
  if (userReply.code === 331)
    expectCode(await command(control, replies, `PASS ${request.password ?? 'mibbeacon@'}`, timeoutMs, request.signal), [230], 'login');
  else expectCode(userReply, [230], 'login');
  expectCode(await command(control, replies, 'TYPE A', timeoutMs, request.signal), [200], 'ascii mode');
  return replies;
}

function parseFtpListing(text: string, maxEntries: number): SourceBrowseResult {
  const entries: SourceBrowseEntry[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || entries.length >= maxEntries) continue;
    const parsed = parseMlsdLine(line) ?? parseUnixOrDosLine(line);
    if (parsed) entries.push(parsed);
  }
  const usableLines = text.split(/\r?\n/).filter((line) => line.trim()).length;
  return { entries, truncated: usableLines > maxEntries };
}

/** RFC 3659: `fact=value;` pairs in any order and case, one space, then the name. */
function mlsdFacts(line: string): { facts: Map<string, string>; name: string } | null {
  const match = /^\s*((?:[^\s;=]+=[^\s;]*;)+) (.+)$/.exec(line);
  if (!match?.[1] || !match[2]) return null;
  const facts = new Map<string, string>();
  for (const fact of match[1].split(';')) {
    const separator = fact.indexOf('=');
    if (separator > 0)
      facts.set(fact.slice(0, separator).toLowerCase(), fact.slice(separator + 1));
  }
  return { facts, name: match[2] };
}

function hasMlsdFacts(listing: string): boolean {
  return listing.split(/\r?\n/).some((line) => mlsdFacts(line)?.facts.has('type'));
}

function parseMlsdLine(line: string): SourceBrowseEntry | null {
  const parsed = mlsdFacts(line);
  if (!parsed) return null;
  const type = parsed.facts.get('type')?.toLowerCase();
  if (type !== 'file' && type !== 'dir') return null;
  const modify = /^\d{14}/.exec(parsed.facts.get('modify') ?? '')?.[0];
  const stamp = modify ? Date.UTC(
    Number(modify.slice(0, 4)), Number(modify.slice(4, 6)) - 1,
    Number(modify.slice(6, 8)), Number(modify.slice(8, 10)),
    Number(modify.slice(10, 12)), Number(modify.slice(12, 14)),
  ) : NaN;
  const size = parsed.facts.get('size');
  return {
    name: parsed.name,
    path: parsed.name,
    kind: type === 'dir' ? 'directory' : 'file',
    ...(size && /^\d+$/.test(size) ? { size: Number(size) } : {}),
    ...(Number.isNaN(stamp) ? {} : { modifiedAt: stamp }),
  };
}

function parseUnixOrDosLine(line: string): SourceBrowseEntry | null {
  const unix = /^([bcdlps-])([rwx-]{9})\s+\d+\s+\S+\s+\S+\s+\d+\s+\w+\s+\d+\s+[\d:]+\s+(.+)$/.exec(line.trim());
  if (unix?.[3]) {
    const name = unix[3].replace(/^.* -> /, '');
    if (!name || unix[1] === 'l') return null;
    return { name, path: name, kind: unix[1] === 'd' ? 'directory' : 'file' };
  }
  const dos = /^(\d{2}-\d{2}-\d{2})\s+(\d{2}:\d{2}[AP]M)\s+(<DIR>|\d+)\s+(.+)$/.exec(line.trim());
  if (!dos?.[4]) return null;
  return {
    name: dos[4], path: dos[4], kind: dos[3] === '<DIR>' ? 'directory' : 'file',
    ...(dos[3] === '<DIR>' ? {} : { size: Number(dos[3]) }),
  };
}

function concat(chunks: readonly Uint8Array[], size: number): Uint8Array {
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
  return result;
}

function safeFtpPath(path: string): boolean {
  if (!path || /[\r\n\0\\]/.test(path)) return false;
  let decoded = path;
  try {
    for (let i = 0; i < 3; i += 1) {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    }
  } catch { return false; }
  return !decoded.split('/').some((part) => part === '..');
}

function browseDirectory(template: string): string {
  const value = (template.split('@mib@')[0] ?? template).replace(/\/+$/, '');
  return value || '/';
}
