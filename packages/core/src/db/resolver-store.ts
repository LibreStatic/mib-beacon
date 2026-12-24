import {
  TransportError,
  type FileStore,
  type SecretStore,
  type StorageAdapter,
  type Transport,
} from '@mibbeacon/transport';
import {
  BUILTIN_SOURCE_CONFIGS,
  FtpSource,
  GitHubTreeSource,
  HttpTemplateSource,
  JsonCatalogSource,
  SshSource,
  WebDavSource,
  evaluateSimpleJsonPath,
  previewJsonCatalog,
  PassiveFtpClient,
  type CachedMib,
  type MibCache,
  type ConfiguredMibSource,
  type SourceConfig,
  type SourceCandidate,
  type SourceIndexStore,
  type SourceIndexSnapshot,
} from '@mibbeacon/resolver';
import type {
  ResolverCacheStats,
  ResolverSourceDraft,
  ResolverSourceTestResult,
  ResolverSourcePreviewResult,
  ResolverSourceBrowseResult,
} from '../api/engine-api';
import { contentAddress } from './content-address';

const BUILTIN_PRIORITY_OFFSET = 1_000;

interface CacheRow {
  module: string;
  content_key: string;
  source_id: string;
  location: string;
  warnings_json: string;
  size_bytes: number;
  etag: string | null;
  stored_at: number;
}

export class PersistentMibCache implements MibCache {
  private readonly directory: string;

  constructor(
    private readonly db: StorageAdapter,
    private readonly files: FileStore,
  ) {
    this.directory = files.join(files.dataDir(), 'resolver-cache');
  }

  async get(module: string): Promise<CachedMib | undefined> {
    const row = this.db.get<CacheRow>(
      'SELECT module, content_key, source_id, location, warnings_json, stored_at FROM resolver_cache WHERE module = ?',
      [module],
    );
    if (!row) return undefined;
    const path = this.path(row.content_key);
    if (!(await this.files.exists(path))) {
      this.db.run('DELETE FROM resolver_cache WHERE module = ?', [module]);
      return undefined;
    }
    return {
      module: row.module,
      content: await this.files.readText(path),
      sourceId: row.source_id,
      location: row.location,
      warnings: JSON.parse(row.warnings_json) as string[],
      storedAt: row.stored_at,
    };
  }

  async put(value: CachedMib): Promise<void> {
    const contentKey = contentAddress(value.content);
    await this.files.ensureDir(this.directory);
    await this.files.writeText(this.path(contentKey), value.content);
    this.db.run(
      `INSERT INTO resolver_cache
       (module, content_key, source_id, location, warnings_json, size_bytes, stored_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(module) DO UPDATE SET content_key=excluded.content_key,
       source_id=excluded.source_id, location=excluded.location,
       warnings_json=excluded.warnings_json, size_bytes=excluded.size_bytes,
       stored_at=excluded.stored_at`,
      [
        value.module,
        contentKey,
        value.sourceId,
        value.location,
        JSON.stringify(value.warnings ?? []),
        new TextEncoder().encode(value.content).byteLength,
        value.storedAt ?? Date.now(),
      ],
    );
  }

  async delete(module: string): Promise<void> {
    const row = this.db.get<{ content_key: string }>(
      'SELECT content_key FROM resolver_cache WHERE module = ?',
      [module],
    );
    this.db.run('DELETE FROM resolver_cache WHERE module = ?', [module]);
    if (
      row &&
      !this.db.get('SELECT 1 FROM resolver_cache WHERE content_key = ?', [row.content_key])
    ) {
      await this.files.remove(this.path(row.content_key));
    }
  }

  async clear(): Promise<void> {
    const rows = this.db.all<CacheRow>('SELECT * FROM resolver_cache ORDER BY module');
    if (!rows.length) return;
    const contents = new Map<string, string>();
    for (const row of rows) {
      if (!contents.has(row.content_key)) {
        contents.set(row.content_key, await this.files.readText(this.path(row.content_key)));
      }
    }
    try {
      this.db.run('DELETE FROM resolver_cache');
      await this.files.remove(this.directory);
    } catch (cause) {
      try {
        await this.restoreClearSnapshot(rows, contents);
      } catch (rollbackCause) {
        throw new Error(
          `Resolver cache clear rollback outcome unknown: ${message(rollbackCause)}`,
          { cause },
        );
      }
      throw cause;
    }
  }

  /** Enumerate intact cached documents for local, side-effect-free OID inspection. */
  async list(): Promise<CachedMib[]> {
    const modules = this.db
      .all<{ module: string }>('SELECT module FROM resolver_cache ORDER BY stored_at DESC')
      .map((row) => row.module);
    const values = await Promise.all(modules.map((module) => this.get(module)));
    return values.filter((value): value is CachedMib => value !== undefined);
  }

  stats(): ResolverCacheStats {
    return (
      this.db.get<ResolverCacheStats>(
        'SELECT COUNT(*) AS entries, COALESCE(SUM(size_bytes), 0) AS bytes FROM resolver_cache',
      ) ?? { entries: 0, bytes: 0 }
    );
  }

  private path(contentKey: string): string {
    return this.files.join(this.directory, `${contentKey}.mib`);
  }

  private async restoreClearSnapshot(
    rows: readonly CacheRow[],
    contents: ReadonlyMap<string, string>,
  ): Promise<void> {
    await this.files.ensureDir(this.directory);
    for (const [contentKey, content] of contents) {
      const path = this.path(contentKey);
      if (!(await this.files.exists(path)) || (await this.files.readText(path)) !== content) {
        await this.files.writeText(path, content);
      }
    }
    this.db.transaction(() => {
      for (const row of rows) {
        this.db.run(
          `INSERT INTO resolver_cache
           (module, content_key, source_id, location, warnings_json, size_bytes, etag, stored_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(module) DO UPDATE SET
             content_key=excluded.content_key, source_id=excluded.source_id,
             location=excluded.location, warnings_json=excluded.warnings_json,
             size_bytes=excluded.size_bytes, etag=excluded.etag, stored_at=excluded.stored_at`,
          [
            row.module,
            row.content_key,
            row.source_id,
            row.location,
            row.warnings_json,
            row.size_bytes,
            row.etag,
            row.stored_at,
          ],
        );
      }
    });
    for (const row of rows) {
      const restored = this.db.get<CacheRow>('SELECT * FROM resolver_cache WHERE module = ?', [
        row.module,
      ]);
      if (!restored || JSON.stringify(restored) !== JSON.stringify(row)) {
        throw new Error(`Resolver cache metadata compensation failed for ${row.module}`);
      }
      const content = contents.get(row.content_key);
      if (
        content === undefined ||
        (await this.files.readText(this.path(row.content_key))) !== content
      )
        throw new Error(`Resolver cache file compensation failed for ${row.module}`);
    }
  }
}

function message(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

export class ResolverSourceStore {
  private readonly constructionErrors = new Map<string, string>();

  constructor(
    private readonly db: StorageAdapter,
    private readonly secrets: SecretStore,
    private readonly platform: Transport['platform'],
    private readonly now: () => number = Date.now,
  ) {}

  seedBuiltIns(): void {
    for (const [index, source] of BUILTIN_SOURCE_CONFIGS.entries()) {
      const config = { ...source, priority: BUILTIN_PRIORITY_OFFSET + index } as SourceConfig;
      this.db.run(
        `INSERT OR IGNORE INTO resolver_sources
         (id, kind, name, enabled, priority, built_in, config_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`,
        [
          config.id,
          config.kind,
          config.name,
          config.enabled ? 1 : 0,
          config.priority,
          JSON.stringify(config),
          this.now(),
          this.now(),
        ],
      );
    }
  }

  list(): SourceConfig[] {
    return this.db
      .all<{
        id: string;
        kind: string;
        name: string;
        config_json: string;
        enabled: number;
        priority: number;
        built_in: number;
        last_used_at: number | null;
        last_result: string | null;
        cache_hits: number | null;
      }>(
        `SELECT s.id, s.kind, s.name, s.config_json, s.enabled, s.priority, s.built_in,
                st.last_used_at, st.last_result, st.cache_hits
         FROM resolver_sources s LEFT JOIN resolver_source_stats st ON st.source_id = s.id
         ORDER BY s.priority, s.name`,
      )
      .map((row) => {
        let parsed: unknown;
        try {
          parsed = JSON.parse(row.config_json) as unknown;
          assertValidSourceConfig(parsed, this.platform);
          const stored = parsed as SourceConfig;
          if (!this.secrets.isEncrypted() && hasStoredSecretReferences(stored)) {
            throw new Error(
              'Stored credentials are unavailable because encrypted credential storage is not configured on this engine host',
            );
          }
          const config = sanitizePersistedRefs({
            ...stored,
            enabled: Boolean(row.enabled),
            priority: row.priority,
            builtIn: Boolean(row.built_in),
            stats: {
              ...(row.last_used_at === null ? {} : { lastUsedAt: row.last_used_at }),
              ...(row.last_result === null ? {} : { lastResult: row.last_result }),
              cacheHits: row.cache_hits ?? 0,
            },
          });
          const constructionError = this.constructionErrors.get(config.id);
          return constructionError
            ? { ...config, enabled: false, validationError: constructionError }
            : config;
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          return invalidPersistedSource(row, parsed, message);
        }
      });
  }

  get(sourceId: string): SourceConfig | undefined {
    return this.list().find((source) => source.id === sourceId);
  }

  async create(draft: ResolverSourceDraft): Promise<SourceConfig> {
    if (draft.config.kind === 'cache') throw new Error('Cache source is built-in only');
    if (this.get(draft.config.id))
      throw new Error(`Resolver source already exists: ${draft.config.id}`);
    this.assertCredentialStorage(draft);
    assertValidSourceConfig(draft.config, this.platform, true);
    const safeDraft = { ...draft, config: stripCallerSecretRefs(draft.config) };
    const config = await this.withSecrets({ ...safeDraft.config, builtIn: false }, safeDraft);
    const customPriorities = this.list()
      .filter((source) => !source.builtIn)
      .map((source) => source.priority);
    config.priority = customPriorities.length === 0 ? 0 : Math.min(...customPriorities) - 1;
    this.write(config, false);
    return config;
  }

  async update(sourceId: string, draft: ResolverSourceDraft): Promise<SourceConfig> {
    const current = this.get(sourceId);
    if (!current) throw new Error(`Unknown resolver source: ${sourceId}`);
    this.assertCredentialStorage(draft);
    assertValidSourceConfig(draft.config, this.platform, true);
    if (!current.builtIn && draft.config.kind === 'cache')
      throw new Error('Cache source is built-in only');
    if (current.builtIn && (draft.config.id !== sourceId || draft.config.kind !== current.kind)) {
      throw new Error('Built-in source identity and kind cannot be changed');
    }
    const safeDraft = { ...draft, config: stripCallerSecretRefs(draft.config) };
    const config = await this.withSecrets(
      {
        ...safeDraft.config,
        id: sourceId,
        builtIn: Boolean(current.builtIn),
        priority: current.priority,
      },
      safeDraft,
      current,
    );
    this.write(config, Boolean(current.builtIn));
    this.invalidateSource(sourceId);
    return config;
  }

  async remove(sourceId: string): Promise<void> {
    const current = this.get(sourceId);
    if (!current) return;
    if (current.builtIn) throw new Error('Built-in resolver sources cannot be removed');
    await this.deleteSecrets(current);
    this.db.run('DELETE FROM resolver_sources WHERE id = ?', [sourceId]);
    this.invalidateSource(sourceId);
  }

  reorder(sourceIds: string[]): SourceConfig[] {
    const all = this.list();
    const requested = new Set(sourceIds);
    const ordered = [
      ...sourceIds.flatMap((id) => all.find((source) => source.id === id) ?? []),
      ...all.filter((source) => !requested.has(source.id)),
    ];
    this.db.transaction(() => {
      ordered.forEach((source, index) => {
        this.db.run('UPDATE resolver_sources SET priority = ?, updated_at = ? WHERE id = ?', [
          index,
          this.now(),
          source.id,
        ]);
      });
    });
    return this.list();
  }

  exportCustom(): string {
    const configs = this.list()
      .filter((source) => !source.builtIn)
      .map(redactSecretReferences);
    return JSON.stringify({ version: 1, sources: configs }, null, 2);
  }

  async importCustom(serialized: string): Promise<SourceConfig[]> {
    const parsed = JSON.parse(serialized) as { sources?: unknown[] };
    if (!Array.isArray(parsed.sources))
      throw new Error('Source export must contain a sources array');
    const configs: SourceConfig[] = [];
    for (const value of parsed.sources) {
      assertValidSourceConfig(value, this.platform);
      if (value.kind === 'cache') throw new Error('Cache source is built-in only');
      configs.push(value);
    }
    // Lower priority values are queried first; keep the file's relative order.
    const ordered = configs
      .map((value, index) => ({ value, index }))
      .sort((a, b) => a.value.priority - b.value.priority || a.index - b.index)
      .map(({ value }) => value);
    const snapshot = this.db.all<Record<string, unknown>>('SELECT * FROM resolver_sources');
    try {
      const imported: string[] = [];
      for (const value of ordered) {
        const existing = this.get(value.id);
        if (existing?.builtIn) continue;
        if (existing) await this.update(value.id, { config: value });
        else await this.create({ config: value });
        imported.push(value.id);
      }
      this.placeFirst(imported);
    } catch (error) {
      this.restoreSources(snapshot);
      throw error;
    }
    return this.list();
  }

  /** Give the listed custom sources, in order, priority over the other custom ones. */
  private placeFirst(sourceIds: string[]): void {
    const others = this.list()
      .filter((source) => !source.builtIn && !sourceIds.includes(source.id))
      .map((source) => source.priority);
    const first = Math.min(0, ...others) - sourceIds.length;
    this.db.transaction(() => {
      sourceIds.forEach((id, index) => {
        this.db.run('UPDATE resolver_sources SET priority = ?, updated_at = ? WHERE id = ?', [
          first + index,
          this.now(),
          id,
        ]);
      });
    });
  }

  private restoreSources(rows: readonly Record<string, unknown>[]): void {
    this.db.transaction(() => {
      this.db.run('DELETE FROM resolver_sources');
      for (const row of rows) {
        const columns = Object.keys(row);
        this.db.run(
          `INSERT INTO resolver_sources (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
          columns.map((column) => row[column] as string | number | null),
        );
      }
    });
  }

  instantiate(transport: Transport): ConfiguredMibSource[] {
    const resolveSecret = (reference: string) => transport.secrets.get(reference);
    const ftpClient = new PassiveFtpClient(transport.tcp);
    return this.list().flatMap((config): ConfiguredMibSource[] => {
      if (!config.enabled || config.kind === 'cache' || config.validationError) return [];
      try {
        const source = this.createSource(config, transport, resolveSecret, ftpClient);
        this.constructionErrors.delete(config.id);
        return [source];
      } catch (error) {
        this.constructionErrors.set(
          config.id,
          `Source could not be initialized: ${error instanceof Error ? error.message : String(error)}`,
        );
        return [];
      }
    });
  }

  private createSource(
    config: SourceConfig,
    transport: Transport,
    resolveSecret = (reference: string) => transport.secrets.get(reference),
    ftpClient = new PassiveFtpClient(transport.tcp),
  ): ConfiguredMibSource {
    if (config.kind === 'http-template')
      return new HttpTemplateSource(config, transport.http, resolveSecret);
    if (config.kind === 'github-tree')
      return new GitHubTreeSource(config, transport.http, resolveSecret, this.indexStore(config.id));
    if (config.kind === 'json-catalog')
      return new JsonCatalogSource(
        config,
        transport.http,
        resolveSecret,
        this.now,
        this.indexStore(config.id),
        transport.host === 'appliance' || transport.host === 'desktop-daemon',
      );
    if (config.kind === 'ftp') return new FtpSource(config, ftpClient, resolveSecret);
    if (config.kind === 'webdav') return new WebDavSource(config, transport.http, resolveSecret);
    if (config.kind === 'cache') throw new Error('Cache source has no resolver implementation');
    if (!transport.ssh) throw new Error('SSH resolver sources require a Node SSH transport');
    return new SshSource(config, transport.ssh);
  }

  async test(
    sourceId: string,
    module: string,
    transport: Transport,
    signal?: AbortSignal,
  ): Promise<ResolverSourceTestResult> {
    const source = this.instantiate(transport).find((candidate) => candidate.id === sourceId);
    if (!source)
      return { ok: false, sourceId, module, message: 'Source is disabled or unavailable' };
    try {
      const result = await source.fetch(module, { signal });
      if (result.status === 'found') {
        return { ok: true, sourceId, module, location: result.location };
      }
      if (result.httpStatus === 401 || result.httpStatus === 403) {
        return {
          ok: false,
          sourceId,
          module,
          message: `Source authentication failed with HTTP ${result.httpStatus}`,
          code: 'SOURCE_AUTH_FAILED',
          stage: 'auth',
          httpStatus: result.httpStatus,
        };
      }
      return {
        ok: false,
        sourceId,
        module,
        message: result.reason ?? 'Module not found',
        code: 'MODULE_NOT_FOUND',
        stage: result.stage ?? 'not-found',
        ...(result.httpStatus === undefined ? {} : { httpStatus: result.httpStatus }),
        ...(result.responseExcerpt === undefined
          ? {}
          : { responseExcerpt: result.responseExcerpt }),
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const typed = error instanceof TransportError ? error : undefined;
      const stage =
        typed?.stage === 'authentication'
          ? 'auth'
          : typed
            ? typed.stage === 'index-list'
              ? 'index'
              : typed.stage
            : /password|credential|secret|auth/i.test(message)
              ? 'auth'
              : /certificate|self[- ]signed|tls|host key/i.test(message)
                ? 'tls-host-key'
                : /jsonpath|configuration|invalid.*(?:url|template|source)/i.test(message)
                  ? 'configuration'
                  : /timed?\s*out/i.test(message)
                    ? 'timeout'
                    : /connect|socket|dns|unreachable/i.test(message)
                      ? 'connect'
                      : 'fetch';
      return {
        ok: false,
        sourceId,
        module,
        message,
        stage,
        ...(typed?.httpStatus === undefined ? {} : { httpStatus: typed.httpStatus }),
      };
    }
  }

  async preview(
    draft: ResolverSourceDraft,
    transport: Transport,
    signal?: AbortSignal,
  ): Promise<ResolverSourcePreviewResult> {
    assertValidSourceConfig(draft.config, this.platform);
    if (draft.config.kind !== 'json-catalog') {
      throw new Error('Source preview requires a valid JSON catalog configuration');
    }
    const config = stripCallerSecretRefs(draft.config);
    if (config.kind !== 'json-catalog') throw new Error('Source preview requires JSON catalog');
    const ephemeral = new Map<string, string>();
    if (draft.secrets?.password) {
      config.passwordRef = 'preview:password';
      ephemeral.set(config.passwordRef, draft.secrets.password);
    }
    if (draft.secrets?.headers) {
      config.secretHeaders = {};
      for (const [name, value] of Object.entries(draft.secrets.headers)) {
        const reference = `preview:header:${headerKey(name)}`;
        config.secretHeaders[name] = reference;
        ephemeral.set(reference, value);
      }
    }
    let rawSnippet = '';
    let unapprovedHosts: string[] = [];
    const entries = await previewJsonCatalog(
      config,
      transport.http,
      async (reference) => ephemeral.get(reference) ?? null,
      signal,
      20,
      (snippet) => {
        rawSnippet = snippet;
      },
      (hosts) => {
        unapprovedHosts = hosts;
      },
    );
    return {
      kind: 'source-preview',
      sourceId: config.id,
      entries,
      ...(rawSnippet ? { rawSnippet } : {}),
      ...(unapprovedHosts.length ? { unapprovedHosts } : {}),
    };
  }

  async browse(
    sourceIdOrDraft: string | ResolverSourceDraft,
    path: string | undefined,
    transport: Transport,
    signal?: AbortSignal,
  ): Promise<ResolverSourceBrowseResult> {
    const draft = typeof sourceIdOrDraft === 'string' ? undefined : sourceIdOrDraft;
    const sourceId = typeof sourceIdOrDraft === 'string' ? sourceIdOrDraft : draft!.config.id;
    const config = draft ? stripCallerSecretRefs(draft.config) : this.get(sourceId);
    if (!config || config.kind === 'cache')
      throw new Error(`Unknown browsable resolver source: ${sourceId}`);
    assertValidSourceConfig(config, this.platform, Boolean(draft));
    const ephemeralRefs: string[] = [];
    let browseConfig = config;
    if (draft) {
      this.assertCredentialStorage(draft);
      browseConfig = (await this.withEphemeralSecrets(
        config,
        draft,
        transport.secrets,
        ephemeralRefs,
      )) as Exclude<SourceConfig, { kind: 'cache' }>;
    }
    try {
      const source = this.createSource(browseConfig, transport);
      if (!source.browse) throw new Error(`Resolver source ${sourceId} does not support browsing`);
      const result = await source.browse(path ?? '', { signal });
      return Array.isArray(result)
        ? { kind: 'source-browse', sourceId, path: path ?? '', entries: result, truncated: false }
        : { kind: 'source-browse', sourceId, path: path ?? '', ...result };
    } finally {
      await Promise.all(ephemeralRefs.map((reference) => transport.secrets.delete(reference)));
    }
  }

  async readFile(
    sourceId: string,
    path: string,
    transport: Transport,
    signal?: AbortSignal,
  ): Promise<{ name: string; text: string }> {
    const source = this.instantiate(transport).find((candidate) => candidate.id === sourceId);
    if (!source?.readFile)
      throw new Error(`Resolver source ${sourceId} cannot retrieve files`);
    const bytes = await source.readFile(path, { signal });
    return {
      name: path.split('/').filter(Boolean).pop() ?? 'remote-mib',
      text: new TextDecoder().decode(bytes),
    };
  }

  private async withEphemeralSecrets(
    config: SourceConfig,
    draft: ResolverSourceDraft,
    secrets: SecretStore,
    refs: string[],
  ): Promise<SourceConfig> {
    const next = stripCallerSecretRefs(config);
    const prefix = `resolver-browse:${config.id}:${this.now()}`;
    const set = async (suffix: string, value: string): Promise<string> => {
      const reference = `${prefix}:${suffix}`;
      await secrets.set(reference, value);
      refs.push(reference);
      return reference;
    };
    if (draft.secrets?.password) {
      if (next.kind === 'webdav') next.auth.passwordRef = await set('password', draft.secrets.password);
      else if ('passwordRef' in next) next.passwordRef = await set('password', draft.secrets.password);
    }
    if (draft.secrets?.privateKey && (next.kind === 'sftp' || next.kind === 'scp')) {
      next.credentialRef = await set('private-key', draft.secrets.privateKey);
    } else if (draft.secrets?.password && (next.kind === 'sftp' || next.kind === 'scp')) {
      next.credentialRef = await set('credential', draft.secrets.password);
    }
    if (draft.secrets?.passphrase && (next.kind === 'sftp' || next.kind === 'scp')) {
      next.passphraseRef = await set('passphrase', draft.secrets.passphrase);
    }
    if (draft.secrets?.headers && Object.keys(draft.secrets.headers).length) {
      if (next.kind === 'webdav') {
        next.auth.secretHeaders = {};
        for (const [name, value] of Object.entries(draft.secrets.headers))
          next.auth.secretHeaders[name] = await set(`header:${headerKey(name)}`, value);
      } else if (next.kind === 'http-template' || next.kind === 'json-catalog') {
        next.secretHeaders = {};
        for (const [name, value] of Object.entries(draft.secrets.headers))
          next.secretHeaders[name] = await set(`header:${headerKey(name)}`, value);
      }
    }
    return next;
  }

  candidates(evidence: string[]): { module: string; sourceId: string; location?: string }[] {
    const terms = evidence
      .flatMap((value) => value.toUpperCase().split(/[^A-Z0-9]+/))
      .filter(
        (term) =>
          term.length >= 3 &&
          ![
            'MIB',
            'THE',
            'INC',
            'CORP',
            'ISO',
            'ORG',
            'DOD',
            'INTERNET',
            'PRIVATE',
            'ENTERPRISES',
          ].includes(term),
      );
    if (terms.length === 0) return [];
    const candidates: { module: string; sourceId: string; location?: string }[] = [];
    for (const row of this.db.all<{ source_id: string; value_json: string }>(
      'SELECT source_id, value_json FROM resolver_source_indexes ORDER BY updated_at DESC',
    )) {
      const parsed = JSON.parse(row.value_json) as { entries?: Record<string, string> };
      for (const [module, location] of Object.entries(parsed.entries ?? {})) {
        const haystack = `${module} ${location}`.toUpperCase();
        if (!terms.some((term) => haystack.includes(term))) continue;
        candidates.push({ module, sourceId: row.source_id, location });
        if (candidates.length >= 50) return candidates;
      }
    }
    return candidates;
  }

  async discoverCandidates(
    evidence: string[],
    transport: Transport,
    signal?: AbortSignal,
  ): Promise<(SourceCandidate & { sourceName: string })[]> {
    const discovered: (SourceCandidate & { sourceName: string })[] = [];
    for (const source of this.instantiate(transport)) {
      if (!source.discover) continue;
      try {
        const candidates = await source.discover(evidence, { signal });
        discovered.push(
          ...candidates.map((candidate) => ({ ...candidate, sourceName: source.name })),
        );
      } catch {
        // A single unavailable index must not prevent other sources from being explored.
      }
    }
    const indexed = this.candidates(evidence).map((candidate) => ({
      ...candidate,
      sourceName: this.get(candidate.sourceId)?.name ?? candidate.sourceId,
    }));
    const unique = new Map<string, SourceCandidate & { sourceName: string }>();
    for (const candidate of [...discovered, ...indexed]) {
      unique.set(`${candidate.sourceId}:${candidate.module}`, candidate);
      if (unique.size >= 50) break;
    }
    return [...unique.values()];
  }

  private indexStore(sourceId: string): SourceIndexStore {
    return {
      load: async () => {
        const row = this.db.get<{ value_json: string }>(
          "SELECT value_json FROM resolver_source_indexes WHERE source_id = ? AND index_key = 'modules'",
          [sourceId],
        );
        return row
          ? (JSON.parse(row.value_json) as Awaited<ReturnType<SourceIndexStore['load']>>)
          : null;
      },
      save: async (snapshot: SourceIndexSnapshot) => {
        this.db.run(
          `INSERT INTO resolver_source_indexes
           (source_id, index_key, value_json, etag, updated_at)
           VALUES (?, 'modules', ?, ?, ?) ON CONFLICT(source_id, index_key) DO UPDATE SET
           value_json=excluded.value_json, etag=excluded.etag, updated_at=excluded.updated_at`,
          [sourceId, JSON.stringify(snapshot), snapshot.etag ?? null, snapshot.refreshedAt],
        );
      },
    };
  }

  private write(config: SourceConfig, builtIn: boolean): void {
    this.constructionErrors.delete(config.id);
    this.db.run(
      `INSERT INTO resolver_sources
       (id, kind, name, enabled, priority, built_in, config_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET kind=excluded.kind, name=excluded.name,
       enabled=excluded.enabled, priority=excluded.priority, built_in=excluded.built_in,
       config_json=excluded.config_json, updated_at=excluded.updated_at`,
      [
        config.id,
        config.kind,
        config.name,
        config.enabled ? 1 : 0,
        config.priority,
        builtIn ? 1 : 0,
        JSON.stringify(config),
        this.now(),
        this.now(),
      ],
    );
  }

  private async withSecrets(
    config: SourceConfig,
    draft: ResolverSourceDraft,
    current?: SourceConfig,
  ): Promise<SourceConfig> {
    const next = { ...config } as SourceConfig;
    const candidatePasswordRef =
      current && 'passwordRef' in current
        ? current.passwordRef
        : current?.kind === 'webdav'
          ? current.auth.passwordRef
          : undefined;
    const candidateTokenRef = current?.kind === 'github-tree' ? current.tokenRef : undefined;
    const currentPasswordRef = isOwnedRef(next.id, candidatePasswordRef)
      ? candidatePasswordRef
      : undefined;
    const candidateCredentialRef =
      current?.kind === 'sftp' || current?.kind === 'scp' ? current.credentialRef : undefined;
    const candidatePassphraseRef =
      current?.kind === 'sftp' || current?.kind === 'scp' ? current.passphraseRef : undefined;
    const currentCredentialRef = isOwnedRef(next.id, candidateCredentialRef)
      ? candidateCredentialRef
      : undefined;
    const currentPassphraseRef = isOwnedRef(next.id, candidatePassphraseRef)
      ? candidatePassphraseRef
      : undefined;
    const currentTokenRef = isOwnedRef(next.id, candidateTokenRef) ? candidateTokenRef : undefined;
    const currentSecretHeaders =
      current &&
      (current.kind === 'http-template' ||
        current.kind === 'json-catalog' ||
        current.kind === 'webdav')
        ? Object.fromEntries(
            Object.entries(
              current.kind === 'webdav'
                ? (current.auth.secretHeaders ?? {})
                : (current.secretHeaders ?? {}),
            ).filter(([, ref]) => isOwnedRef(next.id, ref)),
          )
        : undefined;
    const usesPassword =
      next.kind === 'ftp' ||
      (next.kind === 'webdav' && next.auth.authKind === 'basic') ||
      ((next.kind === 'http-template' || next.kind === 'json-catalog') &&
        next.authKind === 'basic');
    const usesSshCredential = next.kind === 'sftp' || next.kind === 'scp';
    const clears = new Set(draft.clearSecrets ?? []);
    // Stored credentials belong to the server they were entered for: whoever points the
    // source elsewhere must enter them again, or remove them.
    if (current && destinationOf(current) !== destinationOf(next)) {
      const withheld = [
        usesPassword && currentPasswordRef && !draft.secrets?.password && !clears.has('password'),
        usesSshCredential &&
          currentCredentialRef &&
          !draft.secrets?.password &&
          !draft.secrets?.privateKey &&
          !clears.has('password'),
        Object.keys(currentSecretHeaders ?? {}).length > 0 &&
          (next.kind === 'http-template' ||
            next.kind === 'json-catalog' ||
            next.kind === 'webdav') &&
          !draft.secrets?.headers &&
          !clears.has('headers'),
      ];
      if (withheld.some(Boolean))
        throw new Error(
          'The server, port, or protocol of this source changed. Enter its password, key, or secret headers again, or remove them.',
        );
    }
    if (
      currentCredentialRef &&
      usesSshCredential &&
      !draft.secrets?.password &&
      !draft.secrets?.privateKey &&
      !clears.has('password')
    ) {
      next.credentialRef = currentCredentialRef;
    }
    if (currentCredentialRef && (!usesSshCredential || clears.has('password'))) {
      await this.secrets.delete(currentCredentialRef);
      if (next.kind === 'sftp' || next.kind === 'scp') delete next.credentialRef;
    }
    if (currentPassphraseRef && usesSshCredential && !draft.secrets?.passphrase) {
      next.passphraseRef = currentPassphraseRef;
    }
    if (currentPassphraseRef && !usesSshCredential) {
      await this.secrets.delete(currentPassphraseRef);
      delete (next as SourceConfig & { passphraseRef?: string }).passphraseRef;
    }
    if (currentPasswordRef && usesPassword && !draft.secrets?.password && !clears.has('password')) {
      if (next.kind === 'webdav') next.auth.passwordRef = currentPasswordRef;
      else (next as SourceConfig & { passwordRef: string }).passwordRef = currentPasswordRef;
    }
    if (currentPasswordRef && (!usesPassword || clears.has('password'))) {
      await this.secrets.delete(currentPasswordRef);
      if (next.kind === 'webdav') delete next.auth.passwordRef;
      else delete (next as SourceConfig & { passwordRef?: string }).passwordRef;
    }
    if (
      next.kind === 'github-tree' &&
      currentTokenRef &&
      !draft.secrets?.token &&
      !clears.has('token')
    ) {
      next.tokenRef = currentTokenRef;
    }
    if (currentTokenRef && (next.kind !== 'github-tree' || clears.has('token'))) {
      await this.secrets.delete(currentTokenRef);
      if (next.kind === 'github-tree') delete next.tokenRef;
    }
    if (next.kind === 'http-template' || next.kind === 'json-catalog' || next.kind === 'webdav') {
      if (currentSecretHeaders && !draft.secrets?.headers && !clears.has('headers')) {
        if (next.kind === 'webdav') next.auth.secretHeaders = { ...currentSecretHeaders };
        else next.secretHeaders = { ...currentSecretHeaders };
      }
      if (clears.has('headers')) {
        await Promise.all(
          Object.values(currentSecretHeaders ?? {}).map((ref) => this.secrets.delete(ref)),
        );
        if (next.kind === 'webdav') delete next.auth.secretHeaders;
        else delete next.secretHeaders;
      }
      if (draft.secrets?.headers) {
        await Promise.all(
          Object.values(currentSecretHeaders ?? {}).map((ref) => this.secrets.delete(ref)),
        );
        if (next.kind === 'webdav') next.auth.secretHeaders = {};
        else next.secretHeaders = {};
        for (const [name, value] of Object.entries(draft.secrets.headers)) {
          const ref = `resolver-source:${next.id}:header:${headerKey(name)}`;
          await this.secrets.set(ref, value);
          (next.kind === 'webdav' ? next.auth.secretHeaders! : next.secretHeaders!)[name] = ref;
        }
      }
    } else if (currentSecretHeaders) {
      await Promise.all(Object.values(currentSecretHeaders).map((ref) => this.secrets.delete(ref)));
    }
    if (draft.secrets?.password && usesPassword) {
      const reference = `resolver-source:${next.id}:password`;
      await this.secrets.set(reference, draft.secrets.password);
      if (next.kind === 'webdav') next.auth.passwordRef = reference;
      else (next as SourceConfig & { passwordRef: string }).passwordRef = reference;
      if (currentPasswordRef && currentPasswordRef !== reference)
        await this.secrets.delete(currentPasswordRef);
    }
    const sshCredential = draft.secrets?.privateKey ?? (usesSshCredential ? draft.secrets?.password : undefined);
    if (sshCredential && usesSshCredential) {
      const reference = `resolver-source:${next.id}:credential`;
      await this.secrets.set(reference, sshCredential);
      next.credentialRef = reference;
      next.credentialKind = draft.secrets?.privateKey ? 'private-key' : 'password';
      if (currentCredentialRef && currentCredentialRef !== reference)
        await this.secrets.delete(currentCredentialRef);
    }
    if (draft.secrets?.passphrase && usesSshCredential) {
      const reference = `resolver-source:${next.id}:passphrase`;
      await this.secrets.set(reference, draft.secrets.passphrase);
      next.passphraseRef = reference;
      if (currentPassphraseRef && currentPassphraseRef !== reference)
        await this.secrets.delete(currentPassphraseRef);
    }
    if (usesSshCredential && !next.credentialRef)
      throw new Error('SSH source credential must be provided when creating or replacing a source');
    if (draft.secrets?.token && next.kind === 'github-tree') {
      const reference = `resolver-source:${next.id}:token`;
      await this.secrets.set(reference, draft.secrets.token);
      next.tokenRef = reference;
      if (currentTokenRef && currentTokenRef !== reference)
        await this.secrets.delete(currentTokenRef);
    }
    return next;
  }

  private async deleteSecrets(config: SourceConfig): Promise<void> {
    if ('passwordRef' in config && isOwnedRef(config.id, config.passwordRef)) {
      await this.secrets.delete(config.passwordRef!);
    }
    if (config.kind === 'webdav' && isOwnedRef(config.id, config.auth.passwordRef)) {
      await this.secrets.delete(config.auth.passwordRef!);
    }
    if (config.kind === 'github-tree' && isOwnedRef(config.id, config.tokenRef)) {
      await this.secrets.delete(config.tokenRef!);
    }
    if (config.kind === 'sftp' || config.kind === 'scp') {
      if (isOwnedRef(config.id, config.credentialRef)) await this.secrets.delete(config.credentialRef!);
      if (isOwnedRef(config.id, config.passphraseRef)) await this.secrets.delete(config.passphraseRef!);
    }
    if (
      config.kind === 'http-template' ||
      config.kind === 'json-catalog' ||
      config.kind === 'webdav'
    ) {
      await Promise.all(
        Object.values(
          config.kind === 'webdav'
            ? (config.auth.secretHeaders ?? {})
            : (config.secretHeaders ?? {}),
        )
          .filter((ref) => isOwnedRef(config.id, ref))
          .map((ref) => this.secrets.delete(ref)),
      );
    }
  }

  private invalidateSource(sourceId: string): void {
    this.db.run('DELETE FROM resolver_source_indexes WHERE source_id = ?', [sourceId]);
    this.db.run('DELETE FROM resolver_cooldowns WHERE source_id = ?', [sourceId]);
    this.db.run('DELETE FROM resolver_lookup_cache');
  }

  private assertCredentialStorage(draft: ResolverSourceDraft): void {
    const hasCredentials = Boolean(
      draft.secrets?.password ||
      draft.secrets?.privateKey ||
      draft.secrets?.passphrase ||
      draft.secrets?.token ||
      (draft.secrets?.headers && Object.keys(draft.secrets.headers).length > 0),
    );
    if (hasCredentials && !this.secrets.isEncrypted()) {
      throw new Error(
        'Encrypted credential storage is unavailable on this engine host; configure encrypted storage or remove the source credentials',
      );
    }
  }
}

function redactSecretReferences(config: SourceConfig): SourceConfig {
  const copy = { ...config } as SourceConfig & {
    passwordRef?: string;
    tokenRef?: string;
    credentialRef?: string;
    passphraseRef?: string;
  };
  delete copy.passwordRef;
  delete copy.tokenRef;
  delete copy.credentialRef;
  delete copy.passphraseRef;
  delete (copy as SourceConfig & { secretHeaders?: Record<string, string> }).secretHeaders;
  if (copy.kind === 'webdav') {
    copy.auth = { ...copy.auth };
    delete copy.auth.passwordRef;
    delete copy.auth.secretHeaders;
  }
  if (copy.kind === 'sftp' || copy.kind === 'scp') copy.credentialRequired = true;
  return copy;
}

function headerKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

function stripCallerSecretRefs(config: SourceConfig): SourceConfig {
  const safe = { ...config } as SourceConfig & {
    passwordRef?: string;
    tokenRef?: string;
    secretHeaders?: Record<string, string>;
    credentialRef?: string;
    passphraseRef?: string;
  };
  delete safe.passwordRef;
  delete safe.tokenRef;
  delete safe.secretHeaders;
  delete safe.credentialRef;
  delete safe.passphraseRef;
  if (safe.kind === 'webdav') {
    safe.auth = { ...safe.auth };
    delete safe.auth.passwordRef;
    delete safe.auth.secretHeaders;
  }
  delete safe.validationError;
  return safe;
}

/** The protocol, host, and port that a source sends its credentials to. */
function destinationOf(config: SourceConfig): string {
  const origin = (url: string) =>
    url
      .trim()
      .toLowerCase()
      .match(/^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/)?.[0]
      .replace(/^(https:\/\/.*):443$|^(http:\/\/.*):80$/, '$1$2') ?? url;
  switch (config.kind) {
    case 'http-template':
      return origin(config.urlTemplate);
    case 'json-catalog':
      return origin(config.catalogUrl);
    case 'webdav':
      return origin(config.baseUrl);
    case 'ftp':
      return `ftp ${config.secure} ${config.host.toLowerCase()} ${config.port ?? 21}`;
    case 'sftp':
    case 'scp':
      return `ssh ${config.host.toLowerCase()} ${config.port ?? 22}`;
    default:
      return config.kind;
  }
}

function isOwnedRef(sourceId: string, reference?: string): boolean {
  return Boolean(reference?.startsWith(`resolver-source:${sourceId}:`));
}

function sanitizePersistedRefs(config: SourceConfig): SourceConfig {
  const safe = { ...config } as SourceConfig & {
    passwordRef?: string;
    tokenRef?: string;
    secretHeaders?: Record<string, string>;
    credentialRef?: string;
    passphraseRef?: string;
  };
  if (safe.passwordRef && !isOwnedRef(config.id, safe.passwordRef)) delete safe.passwordRef;
  if (safe.tokenRef && !isOwnedRef(config.id, safe.tokenRef)) delete safe.tokenRef;
  if (safe.credentialRef && !isOwnedRef(config.id, safe.credentialRef)) delete safe.credentialRef;
  if (safe.passphraseRef && !isOwnedRef(config.id, safe.passphraseRef)) delete safe.passphraseRef;
  if (safe.secretHeaders) {
    safe.secretHeaders = Object.fromEntries(
      Object.entries(safe.secretHeaders).filter(([, ref]) => isOwnedRef(config.id, ref)),
    );
    if (Object.keys(safe.secretHeaders).length === 0) delete safe.secretHeaders;
  }
  if (safe.kind === 'webdav') {
    safe.auth = { ...safe.auth };
    if (safe.auth.passwordRef && !isOwnedRef(config.id, safe.auth.passwordRef)) {
      delete safe.auth.passwordRef;
    }
    if (safe.auth.secretHeaders) {
      safe.auth.secretHeaders = Object.fromEntries(
        Object.entries(safe.auth.secretHeaders).filter(([, ref]) => isOwnedRef(config.id, ref)),
      );
      if (Object.keys(safe.auth.secretHeaders).length === 0) delete safe.auth.secretHeaders;
    }
  }
  if (safe.kind === 'sftp' || safe.kind === 'scp') {
    safe.credentialRequired = Boolean(safe.credentialRef);
  }
  return safe;
}

function hasStoredSecretReferences(config: SourceConfig): boolean {
  return Boolean(
    ('passwordRef' in config && config.passwordRef) ||
    (config.kind === 'webdav' &&
      (config.auth.passwordRef || Object.keys(config.auth.secretHeaders ?? {}).length > 0)) ||
    (config.kind === 'github-tree' && config.tokenRef) ||
    ((config.kind === 'sftp' || config.kind === 'scp') &&
      (config.credentialRef || config.passphraseRef)) ||
    ((config.kind === 'http-template' || config.kind === 'json-catalog') &&
      Object.keys(config.secretHeaders ?? {}).length > 0),
  );
}

function assertValidSourceConfig(
  value: unknown,
  platform: Transport['platform'],
  allowMissingSecrets = false,
): asserts value is SourceConfig {
  if (!isSourceConfig(value)) throw new Error('Invalid resolver source configuration');
  if (!value.id.trim() || !value.name.trim() || !Number.isFinite(value.priority)) {
    throw new Error('Invalid resolver source configuration: ID, name, and priority are required');
  }
  if (value.kind === 'http-template') {
    assertHttpUrl(
      value.urlTemplate.replaceAll('@mib@', 'MODULE-MIB').replaceAll('@first@', 'M'),
      'HTTP URL template',
    );
    if (value.modulePattern) {
      try {
        new RegExp(value.modulePattern, 'i');
      } catch {
        throw new Error('HTTP module regular expression is invalid');
      }
    }
  }
  if (value.kind === 'json-catalog') {
    assertHttpUrl(value.catalogUrl, 'JSON catalog URL');
    assertJsonPath(value.urlQuery, 'URL JSONPath');
    if (value.nameQuery) assertJsonPath(value.nameQuery, 'Name JSONPath');
    if (value.additionalHosts !== undefined) {
      if (
        !Array.isArray(value.additionalHosts) ||
        value.additionalHosts.some(
          (host) => typeof host !== 'string' || !/^(\[[0-9a-fA-F:.]+\]|[^\s/\\:@?#[\]]+)(:\d{1,5})?$/.test(host),
        )
      )
        throw new Error('Additional download hosts must be host names, optionally with a port');
    }
  }
  if (value.kind === 'ftp') {
    if (!value.host.trim() || /[\s/:]/.test(value.host)) {
      throw new Error('FTP host must be a hostname without a scheme, path, or port');
    }
    if (!value.pathTemplate.includes('@mib@')) {
      throw new Error('FTP path template must contain @mib@');
    }
    if (/[\r\n]/.test(value.pathTemplate))
      throw new Error('FTP path template cannot contain newlines');
    if (
      value.port !== undefined &&
      (!Number.isInteger(value.port) || value.port < 1 || value.port > 65_535)
    ) {
      throw new Error('FTP port must be between 1 and 65535');
    }
    if (platform === 'react-native' && value.secure === 'ftps-explicit') {
      throw new Error(
        'Explicit FTPS is not supported on React Native because certificate and hostname verification cannot be guaranteed; use FTP or a Node/Electron engine host',
      );
    }
  }
  if (value.kind === 'webdav') {
    assertHttpUrl(value.baseUrl, 'WebDAV base URL');
    if (!value.root || value.root.includes('\\') || value.root.includes('\0')) {
      throw new Error('WebDAV root must be a non-empty POSIX path');
    }
    if (value.auth.authKind === 'basic' && !value.auth.username?.trim()) {
      throw new Error('WebDAV basic authentication requires a username');
    }
  }
  if (value.kind === 'sftp' || value.kind === 'scp') {
    if (!value.host.trim() || /[\s/:]/.test(value.host))
      throw new Error('SSH host must be a hostname without a scheme, path, or port');
    if (!value.username.trim() || !value.root.trim() || !value.hostKeySha256.trim())
      throw new Error('SSH source requires username, root, and a pinned host key');
    if (!allowMissingSecrets && !value.credentialRef && !value.credentialRequired)
      throw new Error('SSH source credential is not configured');
    if (value.kind === 'scp' && !value.pathTemplate.includes('@mib@'))
      throw new Error('SCP path template must contain @mib@');
    if (
      value.port !== undefined &&
      (!Number.isInteger(value.port) || value.port < 1 || value.port > 65_535)
    )
      throw new Error('SSH port must be between 1 and 65535');
    if (platform === 'react-native')
      throw new Error('SSH resolver sources require a Node/Electron or appliance engine host');
  }
}

function assertHttpUrl(value: string, label: string): void {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${label} must be a valid absolute HTTP or HTTPS URL`);
  }
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !parsed.host) {
    throw new Error(`${label} must use HTTP or HTTPS`);
  }
}

function assertJsonPath(path: string, label: string): void {
  try {
    evaluateSimpleJsonPath({}, path);
  } catch (error) {
    throw new Error(
      `${label} is invalid: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function invalidPersistedSource(
  row: { id: string; kind: string; name: string; priority: number; built_in: number },
  parsed: unknown,
  message: string,
): SourceConfig {
  if (isSourceConfig(parsed)) {
    return {
      ...sanitizePersistedRefs(parsed),
      id: row.id,
      name: row.name,
      enabled: false,
      priority: row.priority,
      builtIn: Boolean(row.built_in),
      validationError: message,
    };
  }
  return {
    id: row.id,
    kind: 'http-template',
    name: row.name,
    enabled: false,
    priority: row.priority,
    builtIn: Boolean(row.built_in),
    urlTemplate: '',
    authKind: 'none',
    validationError: message,
  };
}

function isSourceConfig(value: unknown): value is SourceConfig {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  if (
    typeof record.id !== 'string' ||
    !record.id ||
    typeof record.kind !== 'string' ||
    typeof record.name !== 'string' ||
    typeof record.enabled !== 'boolean' ||
    typeof record.priority !== 'number'
  )
    return false;
  if (record.kind === 'cache') return true;
  if (record.kind === 'http-template') {
    return (
      typeof record.urlTemplate === 'string' &&
      (record.authKind === 'none' || record.authKind === 'basic')
    );
  }
  if (record.kind === 'github-tree') {
    return (
      typeof record.owner === 'string' &&
      typeof record.repo === 'string' &&
      typeof record.branch === 'string'
    );
  }
  if (record.kind === 'json-catalog') {
    return (
      typeof record.catalogUrl === 'string' &&
      typeof record.urlQuery === 'string' &&
      (record.authKind === 'none' || record.authKind === 'basic')
    );
  }
  if (record.kind === 'ftp') {
    return (
      typeof record.host === 'string' &&
      typeof record.pathTemplate === 'string' &&
      (record.secure === 'none' || record.secure === 'ftps-explicit') &&
      typeof record.anonymous === 'boolean'
    );
  }
  if (record.kind === 'webdav') {
    const auth = record.auth;
    return (
      typeof record.baseUrl === 'string' &&
      typeof record.root === 'string' &&
      Boolean(auth) &&
      typeof auth === 'object' &&
      !Array.isArray(auth) &&
      ((auth as Record<string, unknown>).authKind === 'none' ||
        (auth as Record<string, unknown>).authKind === 'basic')
    );
  }
  if (record.kind === 'sftp' || record.kind === 'scp') {
    return (
      typeof record.host === 'string' &&
      typeof record.root === 'string' &&
      typeof record.username === 'string' &&
      (record.credentialKind === 'password' || record.credentialKind === 'private-key') &&
      typeof record.hostKeySha256 === 'string' &&
      (record.kind !== 'scp' || typeof record.pathTemplate === 'string')
    );
  }
  return false;
}
