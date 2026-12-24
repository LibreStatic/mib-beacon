import { TransportError, type SshFileClient } from '@mibbeacon/transport';
import { validateMibContent } from './validator';
import type {
  MibSource,
  ScpSourceConfig,
  SftpSourceConfig,
  SourceBrowseEntry,
  SourceBrowseResult,
  SourceFetchContext,
  SourceFetchResult,
} from './types';

const MAX_ENTRIES = 1_000;
const MAX_BYTES = 5 * 1024 * 1024;
const EXTENSIONS = ['', '.txt', '.mib', '.my', '.TXT', '.MIB', '.MY'] as const;

type SshSourceConfig = SftpSourceConfig | ScpSourceConfig;

/**
 * Host-key-pinned source backed by the narrow Node SSH file primitive.
 * SCP sources retrieve constructed paths only; browsing still uses SFTP so
 * this class never needs a remote shell.
 */
export class SshSource implements MibSource {
  readonly id: string;
  readonly kind: SshSourceConfig['kind'];
  readonly name: string;
  readonly enabled: boolean;
  readonly priority: number;
  readonly hosts: string[];

  constructor(
    private readonly config: SshSourceConfig,
    private readonly ssh: SshFileClient,
  ) {
    this.id = config.id;
    this.kind = config.kind;
    this.name = config.name;
    this.enabled = config.enabled;
    this.priority = config.priority;
    this.hosts = [config.host];
    if (!config.credentialRef) throw new Error('SSH source credential is not configured');
    if (!config.hostKeySha256.trim()) throw new Error('SSH source host key is not pinned');
  }

  async browse(
    path = '',
    context: SourceFetchContext = {},
  ): Promise<SourceBrowseResult> {
    const listing = await this.ssh.listSftp({
      ...connection(this.config),
      root: this.config.root,
      path,
      maxEntries: MAX_ENTRIES,
      signal: context.signal,
    });
    // Entry paths are absolute within the source root, as callers expect.
    return {
      ...listing,
      entries: listing.entries.map((entry) => ({ ...entry, path: `/${entry.path}` })),
    };
  }

  /** Read one file picked in the browser; the path is relative to the source root. */
  async readFile(path: string, context: SourceFetchContext = {}): Promise<Uint8Array> {
    return this.ssh.readSftp({
      ...connection(this.config),
      root: this.config.root,
      path: path.replace(/^\/+/, ''),
      maxBytes: MAX_BYTES,
      signal: context.signal,
    });
  }

  async fetch(module: string, context: SourceFetchContext = {}): Promise<SourceFetchResult> {
    if (!safeModuleName(module))
      return {
        status: 'not-found',
        module,
        sourceId: this.id,
        stage: 'configuration',
        reason: 'Invalid module path',
      };

    try {
      const candidates = this.config.kind === 'scp'
        ? buildPathCandidates(this.config.pathTemplate, module)
        : await this.findSftpCandidates(module, context);
      for (const path of candidates) {
        if (context.signal?.aborted) throw new Error('operation aborted');
        try {
          const bytes = this.config.kind === 'scp'
            ? await this.ssh.readScp({ ...connection(this.config), root: this.config.root, path, maxBytes: MAX_BYTES, signal: context.signal })
            : await this.ssh.readSftp({ ...connection(this.config), root: this.config.root, path, maxBytes: MAX_BYTES, signal: context.signal });
          const content = new TextDecoder().decode(bytes);
          const validation = validateMibContent(module, content);
          if (!validation.ok) {
            return {
              status: 'not-found',
              module,
              sourceId: this.id,
              stage: 'validation',
              reason: `Validation failed: ${validation.message}`,
              responseExcerpt: content.slice(0, 240),
            };
          }
          return {
            status: 'found',
            module,
            content,
            sourceId: this.id,
            location: `ssh://${this.config.host}${this.config.root}/${path.replace(/^\/+/, '')}`,
            moduleName: validation.moduleName,
            warnings: validation.warnings,
          };
        } catch (error) {
          if (!isMissing(error)) throw error;
        }
      }
    } catch (error) {
      if (context.signal?.aborted) throw new Error('operation aborted');
      if (!isMissing(error)) throw error;
    }
    return { status: 'not-found', module, sourceId: this.id, stage: 'not-found' };
  }

  private async findSftpCandidates(module: string, context: SourceFetchContext): Promise<string[]> {
    // Match by name before the entry limit, so a module in a large directory is
    // still found.
    const listing = await this.ssh.listSftp({
      ...connection(this.config),
      root: this.config.root,
      path: '',
      maxEntries: MAX_ENTRIES,
      filter: (name) => sameModule(name, module),
      signal: context.signal,
    });
    return listing.entries.filter((entry) => entry.kind === 'file').map((entry) => entry.path);
  }
}

function connection(config: SshSourceConfig) {
  return {
    host: config.host,
    port: config.port,
    username: config.username,
    credentialRef: config.credentialRef!,
    credentialKind: config.credentialKind,
    passphraseRef: config.passphraseRef,
    hostKeySha256: config.hostKeySha256,
  };
}

function buildPathCandidates(template: string, module: string): string[] {
  const variants = [...new Set([module, module.toUpperCase(), module.toLowerCase()])];
  return variants.flatMap((name) => EXTENSIONS.map((extension) => template.replaceAll('@mib@', `${name}${extension}`)));
}

function safeModuleName(value: string): boolean {
  if (!value || /[\\/\0]/.test(value)) return false;
  let decoded = value;
  try {
    for (let i = 0; i < 3; i += 1) {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    }
  } catch {
    return false;
  }
  return !/[\\/\0]/.test(decoded) && !decoded.split('/').includes('..');
}

function sameModule(name: string, module: string): boolean {
  return name.replace(/\.(?:txt|mib|my)$/i, '').toLowerCase() === module.toLowerCase();
}

function isMissing(error: unknown): boolean {
  if (error instanceof TransportError && error.stage !== 'index-list') return false;
  return /no such file|not found|does not exist|cannot open|failure/i.test(
    error instanceof Error ? error.message : String(error),
  );
}

export function normalizeSshBrowseEntries(entries: readonly SourceBrowseEntry[]): SourceBrowseResult {
  return {
    entries: entries.slice(0, MAX_ENTRIES),
    truncated: entries.length > MAX_ENTRIES,
  };
}
