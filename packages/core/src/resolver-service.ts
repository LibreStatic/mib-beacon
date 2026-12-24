import type { StorageAdapter, Transport } from '@mibbeacon/transport';
import type {
  ImportResult,
  MibStore,
  ParserProgress,
} from '@mibbeacon/smi';
import type { NodeParserClient, ParserClientJob } from '@mibbeacon/smi/node';
import { normalizeNumericOid } from '@mibbeacon/smi/client';
import {
  IanaEnterpriseClient,
  MibResolver,
  OidBaseClient,
  approvedCatalogHosts,
  OidRefClient,
  enterpriseNumberFromOid,
  type MibImport,
  type CachedMib,
  type MibCache,
  type IanaEnterpriseRecord,
  type ResolverProgress,
  type ResolverResult,
  type SourceConfig,
} from '@mibbeacon/resolver';
import type {
  MibStartImportRequest,
  OidLookupResult,
  ResolverAPI,
  ResolverOperationState,
  ResolverOperationStatus,
  ResolverOperationResult,
  ResolverHealthSchedule,
  ResolverHealthSchedulePatch,
  ResolverSourceHealthSummary,
  ResolverSourceDraft,
  ResolverSettings,
  VendorMibBrowseRequest,
  VendorMibBrowseResult,
  VendorMibCandidate,
  ResolverResolveOptions,
} from './api/engine-api';
import type { EventBus } from './events';
import { MibBeaconError } from './errors';
import { getSetting, setSetting } from './db/migrate';
import { PersistentMibCache, ResolverSourceStore } from './db/resolver-store';
import { validateMibFileBatch } from './mib-file-limits';
import type { AsyncMutationQueue } from './async-mutex';
import { persistMibCatalog } from './db/mib-catalog-store';
import { MibPackController } from './mib-pack-controller';
import {
  classifyResolverHealth,
  ResolverHealthStore,
  type ResolverSourceHealthRecord,
} from './resolver-health';

const DEFAULT_CONSENT_TTL_MS = 5 * 60 * 1_000;
const URL_MAX_BYTES = 5 * 1024 * 1024;
const LOOKUP_TTL_MS = 7 * 24 * 60 * 60 * 1_000;
const NEGATIVE_LOOKUP_TTL_MS = 60 * 60 * 1_000;
const HEALTH_MIN_INTERVAL_MS = 60 * 60 * 1_000;
const HEALTH_MAX_INTERVAL_MS = 30 * 24 * 60 * 60 * 1_000;
const HEALTH_SCHEDULE_KEY = 'resolver.health.schedule';
const HEALTH_SOURCE_SCHEDULES_KEY = 'resolver.health.sourceSchedules';
const DEFAULT_HEALTH_SCHEDULE: ResolverHealthSchedule = {
  enabled: false,
  intervalMs: 24 * 60 * 60 * 1_000,
  concurrency: 2,
};
const DEFAULT_SETTINGS: ResolverSettings = {
  enabled: true,
  autoResolveImports: false,
  externalConsentRemembered: false,
};


interface ResolverServiceOptions {
  now?: () => number;
  consentTtlMs?: number;
  oidBaseIntervalMs?: number;
  /** Optional host-owned parser client. Node hosts may provide the worker-backed client. */
  parserClient?: NodeParserClient;
  /** Lazy factory keeps node:worker_threads out of React Native startup paths. */
  parserClientFactory?: () => Promise<NodeParserClient>;
  parserTimeoutMs?: number;
  /** Told how each local parse ran, so diagnostics can report it. */
  onParserMode?: (mode: 'worker' | 'resumable' | 'direct') => void;
}

interface ImportOperation {
  status: ResolverOperationStatus;
  controller: AbortController;
  request:
    | MibStartImportRequest
    | { modules: string[]; preferredSourceId?: string }
    | { cachedModules: string[] }
    | { sourceTest: { sourceId: string; module: string } }
    | { sourceBrowse: { sourceIdOrDraft: string | ResolverSourceDraft; path: string } }
    | { healthCheck: { sourceId: string } }
    | { sourcePreview: ResolverSourceDraft }
    | { sourceProbe: ResolverSourceDraft }
    | { sourceFile: { sourceId: string; path: string } }
    | { oidLookup: { oid: string; network: boolean } }
    | { vendorBrowse: VendorMibBrowseRequest };
  consent?: (allowed: boolean) => void;
  consentTimer?: ReturnType<typeof setTimeout>;
  stagedStore?: MibStore;
  stagedCache?: StagedMibCache;
  /** Downloaded once, reused when the import runs again after consent. */
  files?: { name: string; content: string }[];
  needsConsent?: boolean;
  consented?: boolean;
}

class StagedMibCache implements MibCache {
  private readonly writes = new Map<string, CachedMib>();
  private readonly deletions = new Set<string>();
  constructor(private readonly base: MibCache) {}
  async get(module: string): Promise<CachedMib | undefined> {
    if (this.deletions.has(module)) return undefined;
    return this.writes.get(module) ?? this.base.get(module);
  }
  async put(value: CachedMib): Promise<void> {
    this.deletions.delete(value.module);
    this.writes.set(value.module, value);
  }
  async delete(module: string): Promise<void> {
    this.writes.delete(module);
    this.deletions.add(module);
  }
  async clear(): Promise<void> {
    this.writes.clear();
    this.deletions.clear();
  }
  async commit(): Promise<void> {
    for (const module of this.deletions) await this.base.delete(module);
    for (const value of this.writes.values()) await this.base.put(value);
  }
}

function cancelledImport(files: readonly { name: string }[]): ImportResult {
  return {
    loaded: [],
    errors: [
      {
        name: files.map((file) => file.name).join(', '),
        code: 'MIB_PARSE_FAILED',
        message: 'Parser operation cancelled',
      },
    ],
  };
}

export class ResolverService {
  readonly api: ResolverAPI;
  private readonly cache: PersistentMibCache;
  private readonly sourceStore: ResolverSourceStore;
  private readonly healthStore: ResolverHealthStore;
  private healthSchedulerTimer?: ReturnType<typeof setInterval>;
  private readonly scheduledHealthRuns = new Set<string>();
  private readonly operations = new Map<string, ImportOperation>();
  private readonly now: () => number;
  private readonly consentTtlMs: number;
  private readonly oidBaseIntervalMs: number;
  private oidBaseLastRequestAt = Number.NEGATIVE_INFINITY;
  private oidBaseQueue: Promise<void> = Promise.resolve();
  private sequence = 0;
  private readonly packs: MibPackController;
  private readonly parserClient?: NodeParserClient;
  private readonly parserClientFactory?: () => Promise<NodeParserClient>;
  private readonly parserTimeoutMs: number;
  private readonly onParserMode: ResolverServiceOptions['onParserMode'];
  private parserClientPromise?: Promise<NodeParserClient | null>;

  constructor(
    private readonly transport: Transport,
    private readonly db: StorageAdapter,
    private readonly mibStore: MibStore,
    private readonly bus: EventBus,
    private readonly mutationQueue: AsyncMutationQueue,
    options: ResolverServiceOptions = {},
  ) {
    this.now = options.now ?? Date.now;
    this.consentTtlMs = options.consentTtlMs ?? DEFAULT_CONSENT_TTL_MS;
    this.oidBaseIntervalMs = Math.max(0, options.oidBaseIntervalMs ?? 1_000);
    this.parserClient = options.parserClient;
    this.parserClientFactory = options.parserClientFactory;
    this.parserTimeoutMs = Math.max(1, Math.trunc(options.parserTimeoutMs ?? 30_000));
    this.onParserMode = options.onParserMode;
    this.cache = new PersistentMibCache(db, transport.files);
    this.sourceStore = new ResolverSourceStore(db, transport.secrets, transport.platform, this.now);
    this.healthStore = new ResolverHealthStore(db, this.now);
    this.healthStore.reconcileInterrupted();
    this.sourceStore.seedBuiltIns();
    this.packs = new MibPackController({
      transport,
      db,
      mibStore,
      bus,
      mutationQueue,
      cache: this.cache,
      now: this.now,
      networkPolicy: () => {
        const settings = this.readSettings();
        return { enabled: settings.enabled, consentRemembered: settings.externalConsentRemembered };
      },
    });
    this.api = this.buildApi();
    this.refreshHealthScheduler();
  }

  async shutdown(): Promise<void> {
    this.packs.close();
    if (this.healthSchedulerTimer) clearInterval(this.healthSchedulerTimer);
    this.healthSchedulerTimer = undefined;
    if (this.parserClient) return;
    const client = await this.parserClientPromise?.catch(() => null);
    if (client) await client.close();
  }

  startImport(request: MibStartImportRequest): { handleId: string } {
    if ('files' in request && request.files) validateMibFileBatch(request.files);
    const operation = this.createOperation(request);
    void this.runExclusive(operation, () => this.runImport(operation)).catch((error) =>
      this.failUnexpected(operation, error),
    );
    return { handleId: operation.status.handleId };
  }

  /**
   * Run a catalog mutation in the exclusive queue. A task that needs consent
   * returns first, so the queue is free while the user decides; it then runs
   * again from a fresh stage, which revalidates the catalog as it is by then.
   */
  private async runExclusive(
    operation: ImportOperation,
    task: () => Promise<void>,
  ): Promise<void> {
    for (;;) {
      await this.mutationQueue.run(async () => {
        if (isTerminal(operation.status.state)) return;
        operation.status.loadedModules = [];
        operation.status.failures = [];
        await task();
      });
      if (!operation.needsConsent) return;
      operation.needsConsent = false;
      operation.stagedStore = undefined;
      operation.stagedCache = undefined;
      const allowed = await this.waitForConsent(operation);
      if (!allowed || operation.controller.signal.aborted || isTerminal(operation.status.state))
        return;
      operation.consented = true;
    }
  }

  private buildApi(): ResolverAPI {
    return {
      respondConsent: async (handleId, response) => {
        const operation = this.requireOperation(handleId);
        if (operation.status.state !== 'awaiting-consent' || !operation.consent) {
          throw new Error(`Operation is not awaiting consent: ${handleId}`);
        }
        if (operation.consentTimer) clearTimeout(operation.consentTimer);
        if (response.allow && !response.askAgain) {
          this.writeSettings({ externalConsentRemembered: true });
        }
        if (!response.allow) {
          if ('healthCheck' in operation.request) {
            this.persistHealthRecord(operation, {
              state: 'uncertain',
              stage: 'cancellation',
              errorMessage: 'External access denied',
            });
          }
          this.finish(operation, 'cancelled', 'cancelled', { reason: 'External access denied' });
        }
        const resume = operation.consent;
        operation.consent = undefined;
        resume(response.allow);
      },
      cancel: async (handleId) => this.cancelOperation(handleId),
      status: async (handleId) => {
        const operation = this.operations.get(handleId);
        return operation ? cloneStatus(operation.status) : null;
      },
      settings: {
        get: async () => this.readSettings(),
        update: async (patch) => this.writeSettings(patch),
      },
      sources: {
        list: async () => this.sourceStore.list(),
        create: (draft) => this.sourceStore.create(draft),
        update: (sourceId, draft) => this.sourceStore.update(sourceId, draft),
        remove: (sourceId) => this.sourceStore.remove(sourceId),
        reorder: async (sourceIds) => this.sourceStore.reorder(sourceIds),
        test: async (sourceId, module) => {
          const operation = this.createOperation({ sourceTest: { sourceId, module } });
          void this.runSourceTest(operation, sourceId, module).catch((error) =>
            this.failUnexpected(operation, error),
          );
          return { handleId: operation.status.handleId };
        },
        probeHostKey: async (draft) => {
          const operation = this.createOperation({ sourceProbe: draft });
          void this.runHostKeyProbe(operation, draft).catch((error) =>
            this.failUnexpected(operation, error),
          );
          return { handleId: operation.status.handleId };
        },
        readFile: async (sourceId, path) => {
          const operation = this.createOperation({ sourceFile: { sourceId, path } });
          void this.runSourceFile(operation, sourceId, path).catch((error) =>
            this.failUnexpected(operation, error),
          );
          return { handleId: operation.status.handleId };
        },
        browse: async (sourceIdOrDraft, path = '') => {
          const operation = this.createOperation({ sourceBrowse: { sourceIdOrDraft, path } });
          void this.runSourceBrowse(operation, sourceIdOrDraft, path).catch((error) =>
            this.failUnexpected(operation, error),
          );
          return { handleId: operation.status.handleId };
        },
        preview: async (draft) => {
          const operation = this.createOperation({ sourcePreview: draft });
          void this.runSourcePreview(operation, draft).catch((error) =>
            this.failUnexpected(operation, error),
          );
          return { handleId: operation.status.handleId };
        },
        exportCustom: async () => this.sourceStore.exportCustom(),
        importCustom: (serialized) => this.sourceStore.importCustom(serialized),
      },
      health: {
        schedule: async () => this.readHealthSchedule(),
        summary: async () => this.healthSummary(),
        history: async (sourceId, limit) => this.healthStore.history(sourceId, limit),
        check: async (sourceId) => {
          const operation = this.createOperation({ healthCheck: { sourceId } });
          void this.runHealthCheck(operation, sourceId).catch((error) =>
            this.failUnexpected(operation, error),
          );
          return { handleId: operation.status.handleId };
        },
        cancel: async (handleId) => this.cancelOperation(handleId),
        updateSchedule: async (patch) => this.updateHealthSchedule(patch),
      },
      cache: {
        stats: async () => this.cache.stats(),
        clear: () => this.mutationQueue.run(() => this.cache.clear()),
      },
      history: {
        list: async (limit = 50) => this.listHistory(limit),
      },
      resolveModules: async (modules, options: ResolverResolveOptions = {}) => {
        const operation = this.createOperation({
          modules,
          preferredSourceId: options.preferredSourceId,
        });
        void this.runExclusive(operation, () =>
          this.runExplicitResolution(operation, modules, options.preferredSourceId),
        ).catch((error) => this.failUnexpected(operation, error));
        return { handleId: operation.status.handleId };
      },
      loadCachedModules: async (modules) => {
        const operation = this.createOperation({ cachedModules: unique(modules) });
        void this.mutationQueue
          .run(() => this.runCachedResolution(operation, unique(modules)))
          .catch((error) => this.failUnexpected(operation, error));
        return { handleId: operation.status.handleId };
      },
      lookupOid: async (request) => {
        const oid = normalizeNumericOid(request.oid) ?? request.oid;
        const operation = this.createOperation({
          oidLookup: { oid, network: request.network ?? true },
        });
        void this.runOidLookup(operation, request.oid, request.network ?? true).catch((error) =>
          this.failUnexpected(operation, error),
        );
        return { handleId: operation.status.handleId };
      },
      browseVendorMibs: async (request) => {
        const operation = this.createOperation({
          vendorBrowse: {
            oid: request.oid,
            vendor: request.vendor,
            network: request.network ?? true,
          },
        });
        void this.runVendorBrowse(operation, request).catch((error) =>
          this.failUnexpected(operation, error),
        );
        return { handleId: operation.status.handleId };
      },
      packs: this.packs.api,
    };
  }

  private createOperation(request: ImportOperation['request']): ImportOperation {
    const startedAt = this.now();
    const handleId = `mib-import-${startedAt}-${this.sequence++}`;
    const operation: ImportOperation = {
      request,
      controller: new AbortController(),
      status: {
        handleId,
        state: 'started',
        startedAt,
        updatedAt: startedAt,
        missingModules: [],
        sourceHosts: [],
        loadedModules: [],
        failures: [],
      },
    };
    this.operations.set(handleId, operation);
    this.emit(operation, 'started', { request: summarizeRequest(request) });
    return operation;
  }

  private async runImport(operation: ImportOperation): Promise<void> {
    if (!('files' in operation.request || 'url' in operation.request)) return;
    operation.stagedStore = this.mibStore.fork();
    operation.stagedCache = new StagedMibCache(this.cache);
    operation.files ??=
      'files' in operation.request && operation.request.files
        ? operation.request.files.map((file) => ({ ...file }))
        : await this.materializeRequest(operation.request, operation.controller.signal);
    const files = operation.files;
    if (operation.controller.signal.aborted) return;
    const replaceModules =
      'files' in operation.request && operation.request.files
        ? (operation.request.replaceModules ?? [])
        : [];
    const initial = await this.importIntoStage(operation, files, replaceModules);
    operation.status.loadedModules.push(...initial.loaded);
    this.emit(operation, 'local-result', initial);
    const missing = collectMissing(initial);
    if (missing.length === 0) {
      // A defective file never discards the rest of the batch.
      const state =
        initial.errors.length === 0 ? 'done' : initial.loaded.length > 0 ? 'partial' : 'error';
      operation.status.failures.push(
        ...initial.errors.map((error) => ({ message: error.message })),
      );
      if (state !== 'error' && !operation.controller.signal.aborted)
        await this.commitStage(operation);
      this.finish(operation, state, state, initial);
      return;
    }
    operation.status.failures.push(
      ...initial.errors
        .filter((error) => error.code !== 'MIB_MISSING_IMPORTS')
        .map((error) => ({ message: error.message })),
    );
    const failedNames = new Set(
      initial.errors
        .filter((error) => error.code === 'MIB_MISSING_IMPORTS')
        .map((error) => error.name),
    );
    // Batch parsing is atomic, so retry the exact submitted batch after its
    // external dependencies have been resolved.
    const retryFiles =
      initial.loaded.length === 0 ? files : files.filter((file) => failedNames.has(file.name));
    await this.resolveAndRetry(operation, missing, retryFiles);
  }

  private async runExplicitResolution(
    operation: ImportOperation,
    modules: string[],
    preferredSourceId?: string,
  ): Promise<void> {
    operation.stagedStore = this.mibStore.fork();
    operation.stagedCache = new StagedMibCache(this.cache);
    await this.resolveAndRetry(
      operation,
      modules.map((module) => ({ module, symbols: [] })),
      [],
      true,
      preferredSourceId,
    );
  }

  private async runCachedResolution(operation: ImportOperation, modules: string[]): Promise<void> {
    operation.stagedStore = this.mibStore.fork();
    operation.stagedCache = new StagedMibCache(this.cache);
    this.transition(operation, 'resolving-cache');
    const resolution = await this.runResolver(
      operation,
      modules.map((module) => ({ module, symbols: [] })),
      [],
    );
    this.loadResolvedDocuments(operation, resolution);
    if (operation.controller.signal.aborted) return;
    await this.retryAndFinish(operation, [], resolution);
  }

  private async resolveAndRetry(
    operation: ImportOperation,
    missing: MibImport[],
    retryFiles: { name: string; content: string }[],
    explicit = false,
    preferredSourceId?: string,
  ): Promise<void> {
    if (!this.readSettings().enabled || (!explicit && !this.readSettings().autoResolveImports)) {
      operation.status.failures.push(
        ...missing.map(({ module }) => ({ module, message: 'Automatic resolution is disabled' })),
      );
      operation.status.loadedModules = [];
      this.finish(operation, 'error', 'error', {
        code: 'RESOLVER_DISABLED',
        message: 'Resolver network access is disabled in Settings',
      });
      return;
    }
    this.transition(operation, 'resolving-cache');
    const cacheResult = await this.runResolver(operation, missing, [], preferredSourceId);
    if (operation.controller.signal.aborted) return;
    if (cacheResult.status === 'resolved') {
      this.loadResolvedDocuments(operation, cacheResult);
      await this.retryAndFinish(operation, retryFiles, cacheResult);
      return;
    }

    const sources = this.availableSources();
    operation.status.missingModules = unique(cacheResult.failed.map((failure) => failure.module));
    operation.status.sourceHosts = unique(sources.flatMap((source) => source.hosts));
    if (sources.length === 0) {
      operation.status.failures.push(
        ...cacheResult.failed.map((failure) => ({
          module: failure.module,
          message: failure.reason,
        })),
      );
      operation.status.loadedModules = [];
      this.finish(operation, 'error', 'error', {
        message: 'No enabled external resolver sources',
      });
      return;
    }
    const settings = this.readSettings();
    if (!settings.externalConsentRemembered && !operation.consented) {
      operation.needsConsent = true;
      return;
    }
    this.transition(operation, 'resolving');
    const networkResult = await this.runResolver(operation, missing, sources, preferredSourceId);
    this.loadResolvedDocuments(operation, networkResult);
    if (operation.controller.signal.aborted) return;
    await this.retryAndFinish(operation, retryFiles, networkResult);
  }

  private availableSources() {
    const now = this.now();
    const cooling = new Set(
      this.db
        .all<{ source_id: string }>('SELECT source_id FROM resolver_cooldowns WHERE until_at > ?', [
          now,
        ])
        .map((row) => row.source_id),
    );
    return this.sourceStore.instantiate(this.transport).filter((source) => !cooling.has(source.id));
  }

  private runResolver(
    operation: ImportOperation,
    missing: MibImport[],
    sources: ReturnType<ResolverService['availableSources']>,
    preferredSourceId?: string,
  ): Promise<ResolverResult> {
    const resolver = new MibResolver({
      sources,
      cache: operation.stagedCache ?? this.cache,
      now: this.now,
    });
    return resolver.resolve({
      missingImports: missing,
      availableModules: this.requireStage(operation)
        .listModules()
        .map((module) => module.name),
      signal: operation.controller.signal,
      preferredSourceId,
      onProgress: (progress) => this.onProgress(operation, progress),
    });
  }

  private onProgress(operation: ImportOperation, progress: ResolverProgress): void {
    if (progress.type === 'cache-hit') {
      this.db.run(
        `INSERT INTO resolver_source_stats (source_id, last_used_at, last_result, cache_hits)
         VALUES ('cache', ?, 'cache hit', 1) ON CONFLICT(source_id) DO UPDATE SET
         last_used_at=excluded.last_used_at, last_result=excluded.last_result,
         cache_hits=resolver_source_stats.cache_hits + 1`,
        [this.now()],
      );
    } else if ('sourceId' in progress) {
      const lastResult =
        progress.type === 'source-attempt'
          ? `Trying ${progress.module}`
          : progress.type === 'source-found'
            ? `Found ${progress.module}`
            : progress.type === 'source-error'
              ? `Error: ${progress.message}`
              : progress.type === 'source-miss'
                ? `Miss: ${progress.reason ?? progress.module}`
                : `Cooldown until ${new Date(progress.until).toISOString()}`;
      this.db.run(
        `INSERT INTO resolver_source_stats (source_id, last_used_at, last_result, cache_hits)
         VALUES (?, ?, ?, 0) ON CONFLICT(source_id) DO UPDATE SET
         last_used_at=excluded.last_used_at, last_result=excluded.last_result`,
        [progress.sourceId, this.now(), lastResult],
      );
    }
    if (progress.type === 'source-cooldown') {
      this.db.run(
        `INSERT INTO resolver_cooldowns (source_id, http_status, until_at, updated_at)
         VALUES (?, ?, ?, ?) ON CONFLICT(source_id) DO UPDATE SET
         http_status=excluded.http_status, until_at=excluded.until_at, updated_at=excluded.updated_at`,
        [progress.sourceId, progress.httpStatus, progress.until, this.now()],
      );
    }
    this.emit(operation, 'source-progress', progress);
  }

  private recordSourceTest(sourceId: string, module: string, ok: boolean, message?: string): void {
    const result = ok ? `Found ${module}` : `Test failed: ${message ?? module}`;
    this.db.run(
      `INSERT INTO resolver_source_stats (source_id, last_used_at, last_result, cache_hits)
       VALUES (?, ?, ?, 0) ON CONFLICT(source_id) DO UPDATE SET
       last_used_at=excluded.last_used_at, last_result=excluded.last_result`,
      [sourceId, this.now(), result],
    );
  }

  private loadResolvedDocuments(operation: ImportOperation, result: ResolverResult): void {
    const stagedStore = this.requireStage(operation);
    for (const document of result.documents) {
      if (stagedStore.listModules().some((module) => module.name === document.module)) continue;
      const imported = stagedStore.importTexts(
        [{ name: document.module, content: document.content }],
        { existing: 'skip' },
      );
      operation.status.loadedModules.push(...imported.loaded);
      operation.status.failures.push(
        ...imported.errors.map((error) => ({ module: document.module, message: error.message })),
      );
    }
  }

  private async retryAndFinish(
    operation: ImportOperation,
    retryFiles: { name: string; content: string }[],
    resolution: ResolverResult,
  ): Promise<void> {
    const replaceModules =
      'files' in operation.request && operation.request.files
        ? (operation.request.replaceModules ?? [])
        : [];
    const retry = retryFiles.length
      ? await this.importIntoStage(operation, retryFiles, replaceModules)
      : { loaded: [], errors: [] };
    operation.status.loadedModules = unique([...operation.status.loadedModules, ...retry.loaded]);
    operation.status.failures.push(
      ...resolution.failed.map((failure) => ({ module: failure.module, message: failure.reason })),
      ...retry.errors.map((error) => ({ message: error.message })),
    );
    const hasFailures = operation.status.failures.length > 0 || resolution.status !== 'resolved';
    // The catalog changes only as a whole; every validated download is kept. A
    // closure that stayed incomplete is 'incomplete'; a rejected input file is an error.
    const fetched = resolution.documents.filter((document) => !document.fromCache);
    const incomplete = resolution.status !== 'resolved' && fetched.length > 0;
    const state = hasFailures ? (incomplete ? 'incomplete' : 'error') : 'done';
    if (hasFailures) operation.status.loadedModules = [];
    if (operation.controller.signal.aborted) return;
    if (state === 'done') await this.commitStage(operation);
    try {
      await operation.stagedCache?.commit();
    } catch (error) {
      this.emit(operation, 'cache-warning', {
        message: error instanceof Error ? error.message : String(error),
      });
    }
    this.finish(operation, state, state, {
      resolution,
      retry,
      ...(state !== 'done' && fetched.length > 0
        ? {
            cachedModules: fetched.map((document) => document.module),
            message: `Saved ${fetched.length} downloaded module(s) for the next attempt; the catalog was not changed.`,
          }
        : {}),
    });
  }

  private waitForConsent(operation: ImportOperation): Promise<boolean> {
    const expiresAt = this.now() + this.consentTtlMs;
    operation.status.expiresAt = expiresAt;
    return new Promise<boolean>((resolve) => {
      operation.consent = resolve;
      operation.consentTimer = setTimeout(() => {
        if (operation.status.state !== 'awaiting-consent') return;
        operation.consent = undefined;
        this.finish(operation, 'expired', 'error', { code: 'CONSENT_EXPIRED' });
        resolve(false);
      }, this.consentTtlMs);
      unrefTimer(operation.consentTimer);
      this.transition(operation, 'awaiting-consent');
      this.emit(operation, 'consent-required', {
        missingModules: operation.status.missingModules,
        sourceHosts: operation.status.sourceHosts,
        expiresAt,
      });
    });
  }

  private async materializeRequest(
    request: MibStartImportRequest,
    signal: AbortSignal,
  ): Promise<{ name: string; content: string }[]> {
    if ('files' in request && request.files) return request.files.map((file) => ({ ...file }));
    const response = await this.transport.http.fetch({
      url: request.url,
      maxBytes: URL_MAX_BYTES,
      signal,
    });
    if (!response.ok)
      throw new MibBeaconError('SOURCE_UNREACHABLE', `fetch failed with HTTP ${response.status}`);
    validateMibResponse(response.text);
    return [{ name: request.url.split('/').pop() || 'downloaded-mib', content: response.text }];
  }

  private async importIntoStage(
    operation: ImportOperation,
    files: { name: string; content: string; relativePath?: string }[],
    replaceModules: string[] = [],
  ): Promise<ImportResult> {
    const stagedStore = this.requireStage(operation);
    this.emitParserProgress(operation, { stage: 'queued', completed: 0, total: files.length });
    // Inspection normalizes every source on this thread, so it runs only when the
    // text shows a gap. The parse reports anything this quick look misses.
    const missingImports = stagedStore.hasExternalImports(files)
      ? stagedStore.inspectFiles(files).externalMissingImports
      : [];
    // Missing imports are resolver semantics, not a worker failure. Resolve
    // them before waiting for worker startup so consent remains prompt and no
    // standalone parse can obscure the dependency graph.
    if (missingImports.length > 0) {
      this.emitParserProgress(operation, { stage: 'parsing', completed: 0, total: files.length });
      this.emitParserProgress(operation, { stage: 'failed', completed: files.length, total: files.length });
      return {
        loaded: [],
        errors: missingImports.map(({ module, symbols, requestedBy }) => ({
          name: requestedBy.join(', '),
          code: 'MIB_MISSING_IMPORTS' as const,
          missingImports: [{ module, symbols }],
          message: `Import dependencies first: ${module} (${symbols.join(', ')})`,
        })),
      };
    }
    const importDirectly = async (): Promise<ImportResult> => {
      const mode = replaceModules.length ? 'direct' : 'resumable';
      const report = (stage: ParserProgress['stage'], completed: number, file?: string) =>
        this.emitParserProgress(operation, {
          stage,
          completed,
          total: files.length,
          mode,
          ...(file ? { file } : {}),
        });
      this.onParserMode?.(mode);
      report('parsing', 0);
      let result: ImportResult;
      try {
        result = replaceModules.length
          ? stagedStore.replaceTexts(files, replaceModules)
          : await stagedStore.importTextsResumable(files, {
              isCancelled: () => operation.controller.signal.aborted,
              onFile: (completed, file) => report('parsing', completed, file),
            });
      } catch (error) {
        if (!operation.controller.signal.aborted) throw error;
        return cancelledImport(files);
      }
      report(result.loaded.length === 0 && result.errors.length > 0 ? 'failed' : 'completed', files.length);
      return result;
    };
    // Keep local injected clients synchronous through job submission so an
    // immediate cancellation can still reach the active parser job. The
    // factory path remains lazy for hosts that must not load worker_threads.
    const client = this.parserClient ?? (await this.getParserClient());
    if (!client) return importDirectly();
    this.onParserMode?.('worker');
    const context = stagedStore.exportCompiled();
    const job: ParserClientJob = client.parseFiles(files, {
      timeoutMs: this.parserTimeoutMs,
      onProgress: (progress) =>
        this.emitParserProgress(operation, { ...progress, mode: 'worker' }),
      ...(context.documents.length > 0 ? { context } : {}),
      ...(replaceModules.length > 0 ? { replaceModules } : {}),
    });
    const cancel = () => job.cancel('Resolver operation cancelled');
    operation.controller.signal.addEventListener('abort', cancel, { once: true });
    try {
      let result: Awaited<typeof job.promise>;
      try {
        result = await job.promise;
      } catch (error) {
        // Only a worker that cannot be loaded falls back; a crashed one stays visible.
        if ((error as { code?: unknown })?.code !== 'PARSER_WORKER_UNAVAILABLE') throw error;
        return await importDirectly();
      }
      if (operation.controller.signal.aborted || result.snapshot.progress.stage === 'cancelled') {
        return cancelledImport(files);
      }
      const { validateParserSnapshot } = await import('@mibbeacon/smi');
      validateParserSnapshot(result.snapshot);
      const { compiled, removed, result: parsed, progress, errors } = result.snapshot;
      if (!compiled || !parsed || progress.stage !== 'completed') {
        return (
          parsed ?? {
            loaded: [],
            errors: [
              {
                name: files.map((file) => file.name).join(', '),
                code: 'MIB_PARSE_FAILED',
                message:
                  errors.map((error) => error.message).join('; ') || 'Parser snapshot is incomplete',
              },
            ],
          }
        );
      }
      this.emitParserProgress(operation, {
        stage: 'applying', completed: files.length, total: files.length, mode: 'worker',
      });
      // Install the worker's compiled modules into the isolated stage without
      // parsing again. The active MibStore is untouched.
      stagedStore.remove(removed ?? []);
      stagedStore.installCompiled(compiled);
      return parsed;
    } finally {
      operation.controller.signal.removeEventListener('abort', cancel);
    }
  }

  private async getParserClient(): Promise<NodeParserClient | null> {
    if (this.parserClient) return this.parserClient;
    if (!this.parserClientFactory) return null;
    if (!this.parserClientPromise) {
      this.parserClientPromise = this.parserClientFactory().catch((error) => {
        const code = (error as { code?: unknown })?.code;
        if (code === 'PARSER_WORKER_UNAVAILABLE') return null;
        throw error;
      });
    }
    return this.parserClientPromise;
  }

  private emitParserProgress(
    operation: ImportOperation,
    progress: Omit<ParserProgress, 'stage'> & {
      stage: ParserProgress['stage'] | 'applying';
      mode?: 'worker' | 'resumable' | 'direct';
    },
  ): void {
    this.emit(operation, 'parser-progress', progress);
  }

  private requireStage(operation: ImportOperation): MibStore {
    if (!operation.stagedStore) throw new Error('Resolver operation has no staged catalog');
    return operation.stagedStore;
  }

  private async commitStage(operation: ImportOperation): Promise<void> {
    if (operation.controller.signal.aborted) throw new Error('Resolver operation aborted');
    const stagedStore = this.requireStage(operation);
    await persistMibCatalog(this.db, this.transport.files, stagedStore, this.now);
    // The in-memory swap is non-throwing and occurs only after SQLite commits.
    this.mibStore.adopt(stagedStore);
    this.bus.emit({
      channel: 'tools',
      kind: 'catalog-changed',
      payload: { action: 'import', modules: [...operation.status.loadedModules] },
    });
  }

  private readSettings(): ResolverSettings {
    return {
      ...DEFAULT_SETTINGS,
      ...(getSetting<Partial<ResolverSettings>>(this.db, 'resolver.settings') ?? {}),
    };
  }

  private writeSettings(patch: Partial<ResolverSettings>): ResolverSettings {
    const settings = { ...this.readSettings(), ...patch };
    setSetting(this.db, 'resolver.settings', settings);
    return settings;
  }

  private async lookupOid(
    oid: string,
    network: boolean,
    signal?: AbortSignal,
  ): Promise<OidLookupResult> {
    throwIfAborted(signal);
    const loaded = this.mibStore.index.resolve(oid);
    const cachedMatch = await this.lookupCachedOid(oid);
    throwIfAborted(signal);
    const cached = this.db.get<{ value_json: string; expires_at: number; stored_at: number }>(
      "SELECT value_json, expires_at, stored_at FROM resolver_lookup_cache WHERE kind = 'aggregate' AND lookup_key = ?",
      [oid],
    );
    const stored = cached ? (JSON.parse(cached.value_json) as OidLookupResult) : undefined;
    // Empty answers, including any written by earlier releases during an outage,
    // are only trusted briefly.
    const emptyAndOld =
      stored &&
      !stored.enterprise &&
      !stored.oidBase &&
      !stored.oidRef &&
      cached!.stored_at + NEGATIVE_LOOKUP_TTL_MS <= this.now();
    if (stored && !emptyAndOld && cached!.expires_at > this.now()) {
      return {
        ...stored,
        loaded,
        cached: cachedMatch,
        fromCache: true,
      };
    }
    const normalizedOid = oid.startsWith('.') ? oid.slice(1) : oid;
    const localEvidence =
      loaded?.definitionOid === normalizedOid ? [loaded.name, loaded.module ?? ''] : [];
    const candidates = this.sourceStore.candidates(localEvidence);
    if (!network)
      return {
        oid,
        loaded,
        cached: cachedMatch,
        enterprise: null,
        oidBase: null,
        oidRef: null,
        fromCache: false,
        candidates,
      };
    const failedSources: string[] = [];
    const attempt = <T>(source: string, lookup: Promise<T>): Promise<T | null> =>
      lookup.catch(() => {
        failedSources.push(source);
        return null;
      });
    const [enterprise, oidBase, oidRef] = await Promise.all([
      attempt('IANA', this.lookupIanaEnterprise(oid, signal)),
      attempt('oid-base', this.lookupOidBase(oid, signal)),
      attempt('oidref', new OidRefClient(this.transport.http).lookup(oid, signal)),
    ]);
    throwIfAborted(signal);
    const relevantCandidates = this.sourceStore.candidates([
      ...localEvidence,
      enterprise?.organization ?? '',
      oidBase?.asn1Notation ?? '',
      oidRef?.title ?? '',
    ]);
    const result: OidLookupResult = {
      oid,
      loaded,
      cached: cachedMatch,
      enterprise,
      oidBase,
      oidRef,
      fromCache: false,
      candidates: relevantCandidates,
    };
    // A partial answer is not stored: the next lookup asks every source again.
    if (failedSources.length > 0) return { ...result, failedSources: failedSources.sort() };
    const ttl = enterprise || oidBase || oidRef ? LOOKUP_TTL_MS : NEGATIVE_LOOKUP_TTL_MS;
    this.db.run(
      `INSERT INTO resolver_lookup_cache (kind, lookup_key, value_json, expires_at, stored_at)
       VALUES ('aggregate', ?, ?, ?, ?) ON CONFLICT(kind, lookup_key) DO UPDATE SET
       value_json=excluded.value_json, expires_at=excluded.expires_at, stored_at=excluded.stored_at`,
      [oid, JSON.stringify(result), this.now() + ttl, this.now()],
    );
    return result;
  }

  private async lookupCachedOid(oid: string) {
    const documents = await this.cache.list();
    if (documents.length === 0) return null;
    const loadedModules = new Set(this.mibStore.listModules().map((module) => module.name));
    const unloaded = documents.filter((document) => !loadedModules.has(document.module));
    if (unloaded.length === 0) return null;
    const staged = this.mibStore.fork();
    staged.importTexts(
      unloaded.map((document) => ({ name: document.module, content: document.content })),
    );
    const match = staged.index.resolve(oid);
    return match?.module && !loadedModules.has(match.module) ? match : null;
  }

  private async lookupIanaEnterprise(oid: string, signal?: AbortSignal) {
    const number = enterpriseNumberFromOid(oid);
    if (number === null) return null;
    const row = this.db.get<{ value_json: string; expires_at: number }>(
      "SELECT value_json, expires_at FROM resolver_lookup_cache WHERE kind = 'iana-registry' AND lookup_key = 'all'",
    );
    let records = row ? (JSON.parse(row.value_json) as IanaEnterpriseRecord[]) : null;
    if (!records || row!.expires_at <= this.now()) {
      try {
        records = await new IanaEnterpriseClient(this.transport.http).fetchRegistry(signal);
        this.db.run(
          `INSERT INTO resolver_lookup_cache (kind, lookup_key, value_json, expires_at, stored_at)
           VALUES ('iana-registry', 'all', ?, ?, ?) ON CONFLICT(kind, lookup_key) DO UPDATE SET
           value_json=excluded.value_json, expires_at=excluded.expires_at, stored_at=excluded.stored_at`,
          [JSON.stringify(records), this.now() + 30 * 24 * 60 * 60 * 1_000, this.now()],
        );
      } catch (error) {
        if (!records) throw error;
      }
    }
    return records.find((record) => record.number === number) ?? null;
  }

  private async lookupOidBase(oid: string, signal?: AbortSignal) {
    const previous = this.oidBaseQueue;
    let release!: () => void;
    this.oidBaseQueue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      throwIfAborted(signal);
      const waitMs = Math.max(0, this.oidBaseLastRequestAt + this.oidBaseIntervalMs - this.now());
      await abortableDelay(waitMs, signal);
      this.oidBaseLastRequestAt = this.now();
      return await new OidBaseClient(this.transport.http).lookup(oid, signal);
    } finally {
      release();
    }
  }

  private transition(operation: ImportOperation, state: ResolverOperationState): void {
    if (isTerminal(operation.status.state)) return;
    operation.status.state = state;
    operation.status.updatedAt = this.now();
  }

  private finish(
    operation: ImportOperation,
    state: Extract<ResolverOperationState, 'done' | 'partial' | 'incomplete' | 'error' | 'cancelled' | 'expired'>,
    eventKind: string,
    payload: unknown,
  ): void {
    if (isTerminal(operation.status.state)) return;
    this.transition(operation, state);
    if (operation.consentTimer) clearTimeout(operation.consentTimer);
    const safeResult = redactPayload(payload);
    operation.status.result = safeResult as ResolverOperationResult;
    operation.status.missingModules = [];
    operation.status.sourceHosts = [];
    operation.status.expiresAt = undefined;
    this.emit(operation, eventKind, { status: cloneStatus(operation.status), result: safeResult });
    this.db.run(
      `INSERT INTO resolver_history
       (handle_id, status, requested_json, result_json, started_at, finished_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        operation.status.handleId,
        state,
        JSON.stringify(summarizeRequest(operation.request)),
        // Retrieved file text is delivered to the caller, never kept in history.
        JSON.stringify(safeResult, (key, value: unknown) =>
          key === 'fileText' ? undefined : value,
        ),
        operation.status.startedAt,
        this.now(),
      ],
    );
    operation.request = { modules: [] };
    operation.stagedStore = undefined;
    operation.stagedCache = undefined;
    this.pruneOperations();
  }

  private failUnexpected(operation: ImportOperation, error: unknown): void {
    if (isTerminal(operation.status.state)) return;
    const message = error instanceof Error ? error.message : String(error);
    operation.status.failures.push({ message });
    this.finish(operation, 'error', 'error', { message });
  }

  private emit(operation: ImportOperation, kind: string, payload: unknown): void {
    this.bus.emit({ channel: 'resolver', handleId: operation.status.handleId, kind, payload });
  }

  private requireOperation(handleId: string): ImportOperation {
    const operation = this.operations.get(handleId);
    if (!operation) throw new Error(`Unknown resolver operation: ${handleId}`);
    return operation;
  }

  private async runSourceTest(
    operation: ImportOperation,
    sourceId: string,
    module: string,
  ): Promise<void> {
    if (this.rejectExternalWhenDisabled(operation)) return;
    const source = this.availableSources().find((candidate) => candidate.id === sourceId);
    if (!source) {
      this.finish(operation, 'error', 'error', {
        ok: false,
        sourceId,
        module,
        message: 'Source is disabled or unavailable',
      });
      return;
    }
    operation.status.missingModules = [module];
    operation.status.sourceHosts = source.hosts;
    if (!this.readSettings().externalConsentRemembered) {
      const allowed = await this.waitForConsent(operation);
      if (!allowed || isTerminal(operation.status.state)) return;
    }
    this.transition(operation, 'resolving');
    const result = await this.sourceStore.test(
      sourceId,
      module,
      this.transport,
      operation.controller.signal,
    );
    this.recordSourceTest(sourceId, module, result.ok, result.message);
    this.finish(operation, result.ok ? 'done' : 'error', result.ok ? 'done' : 'error', result);
  }

  private async runHostKeyProbe(
    operation: ImportOperation,
    draft: ResolverSourceDraft,
  ): Promise<void> {
    if (this.rejectExternalWhenDisabled(operation)) return;
    const config = draft.config;
    if ((config.kind !== 'sftp' && config.kind !== 'scp') || !this.transport.ssh) {
      this.finish(operation, 'error', 'error', {
        message: 'Reading a host key requires an SFTP or SCP source on an SSH-capable host',
      });
      return;
    }
    if (!config.host.trim() || /[\s/:]/.test(config.host)) {
      this.finish(operation, 'error', 'error', { message: 'SSH host must be a hostname' });
      return;
    }
    operation.status.sourceHosts = [config.host];
    if (!this.readSettings().externalConsentRemembered) {
      const allowed = await this.waitForConsent(operation);
      if (!allowed || isTerminal(operation.status.state)) return;
    }
    this.transition(operation, 'resolving');
    const probe = await this.transport.ssh.probeHostKey({
      host: config.host,
      port: config.port,
      username: config.username,
      credentialRef: '',
      credentialKind: config.credentialKind,
      signal: operation.controller.signal,
    });
    throwIfAborted(operation.controller.signal);
    this.finish(operation, 'done', 'done', {
      kind: 'source-host-key',
      sourceId: config.id,
      fingerprintSha256: probe.fingerprintSha256,
    });
  }

  private async runSourceFile(
    operation: ImportOperation,
    sourceId: string,
    path: string,
  ): Promise<void> {
    if (this.rejectExternalWhenDisabled(operation)) return;
    const config = this.sourceStore.get(sourceId);
    if (!config || config.kind === 'cache' || !config.enabled) {
      this.finish(operation, 'error', 'error', { message: 'Source is disabled or unavailable' });
      return;
    }
    operation.status.sourceHosts = sourceHostsForConfig(config);
    if (!this.readSettings().externalConsentRemembered) {
      const allowed = await this.waitForConsent(operation);
      if (!allowed || isTerminal(operation.status.state)) return;
    }
    this.transition(operation, 'resolving');
    const file = await this.sourceStore.readFile(
      sourceId,
      path,
      this.transport,
      operation.controller.signal,
    );
    throwIfAborted(operation.controller.signal);
    validateMibResponse(file.text);
    this.finish(operation, 'done', 'done', {
      kind: 'source-file',
      sourceId,
      name: file.name,
      fileText: file.text,
    });
  }

  private async runSourceBrowse(
    operation: ImportOperation,
    sourceIdOrDraft: string | ResolverSourceDraft,
    path: string,
  ): Promise<void> {
    if (this.rejectExternalWhenDisabled(operation)) return;
    const configured = typeof sourceIdOrDraft === 'string'
      ? this.sourceStore.get(sourceIdOrDraft)
      : sourceIdOrDraft.config;
    if (!configured || configured.kind === 'cache') {
      this.finish(operation, 'error', 'error', { message: 'Source is unavailable or not browsable' });
      return;
    }
    operation.status.sourceHosts = sourceHostForBrowse(configured);
    if (!this.readSettings().externalConsentRemembered) {
      const allowed = await this.waitForConsent(operation);
      if (!allowed || isTerminal(operation.status.state)) return;
    }
    this.transition(operation, 'resolving');
    const result = await this.sourceStore.browse(
      sourceIdOrDraft,
      path,
      this.transport,
      operation.controller.signal,
    );
    throwIfAborted(operation.controller.signal);
    this.finish(operation, 'done', 'done', result);
  }

  private async runHealthCheck(operation: ImportOperation, sourceId: string): Promise<void> {
    const config = this.sourceStore.get(sourceId);
    const revision = this.healthStore.nextRevision(sourceId);
    this.persistHealthRecord(operation, {
      state: 'checking',
      stage: 'configuration',
      revision,
    });

    if (!config || config.kind === 'cache' || !config.enabled || config.validationError) {
      const record = this.persistHealthRecord(operation, {
        state: 'degraded',
        stage: 'configuration',
        revision,
        checkedAt: this.now(),
        errorMessage: config?.validationError ?? 'Source is disabled or unavailable',
        responseMetadata: { mode: 'configuration' },
      });
      this.finish(operation, 'done', 'done', { kind: 'source-health', sourceId, record });
      return;
    }
    if (!this.readSettings().enabled) {
      const record = this.persistHealthRecord(operation, {
        state: 'disabled',
        stage: 'configuration',
        revision,
        checkedAt: this.now(),
        errorMessage: 'Resolver network access is disabled in Settings',
        responseMetadata: { mode: 'settings-disabled' },
      });
      this.finish(operation, 'done', 'done', { kind: 'source-health', sourceId, record });
      return;
    }
    operation.status.sourceHosts = sourceHostsForConfig(config);
    if (!this.readSettings().externalConsentRemembered) {
      const allowed = await this.waitForConsent(operation);
      if (!allowed || isTerminal(operation.status.state)) return;
    }
    this.transition(operation, 'resolving');
    const startedAt = this.now();
    try {
      let classification;
      let responseMetadata: Record<string, unknown>;
      if (config.testModule) {
        const result = await this.sourceStore.test(
          sourceId,
          config.testModule,
          this.transport,
          operation.controller.signal,
        );
        classification = classifyResolverHealth({
          ok: result.ok,
          stage: result.stage ?? (result.ok ? 'validation' : 'fetch'),
          error: result.message,
          httpStatus: result.httpStatus,
        });
        responseMetadata = {
          mode: 'module-test',
          module: config.testModule,
          ...(result.code ? { code: result.code } : {}),
          ...(result.httpStatus === undefined ? {} : { httpStatus: result.httpStatus }),
        };
      } else if (isBrowsableConfig(config)) {
        const result = await this.sourceStore.browse(
          sourceId,
          '',
          this.transport,
          operation.controller.signal,
        );
        classification = classifyResolverHealth({ ok: true, stage: 'index-list' });
        responseMetadata = {
          mode: 'root-list',
          entries: result.entries.length,
          truncated: result.truncated,
        };
      } else {
        classification = classifyResolverHealth({
          ok: false,
          stage: 'configuration',
          error: 'Source has no configured health probe module',
        });
        responseMetadata = { mode: 'configuration' };
      }
      const checkedAt = this.now();
      const record = this.persistHealthRecord(operation, {
        state: classification.state,
        stage: classification.stage,
        revision,
        checkedAt,
        latencyMs: Math.max(0, checkedAt - startedAt),
        nextDueAt: this.nextHealthDue(sourceId, checkedAt),
        responseMetadata,
        errorMessage: classification.errorMessage,
      });
      this.finish(operation, 'done', 'done', { kind: 'source-health', sourceId, record });
    } catch (error) {
      if (operation.controller.signal.aborted) {
        if (!isTerminal(operation.status.state)) {
          this.persistHealthRecord(operation, {
            state: 'uncertain',
            stage: 'unknown-after-disconnect',
            revision,
            responseMetadata: { mode: 'aborted' },
            errorMessage: 'Probe ended before its outcome was confirmed',
          });
        }
        return;
      }
      const classification = classifyResolverHealth({ error });
      const checkedAt = this.now();
      const record = this.persistHealthRecord(operation, {
        state: classification.state,
        stage: classification.stage,
        revision,
        checkedAt,
        latencyMs: Math.max(0, checkedAt - startedAt),
        nextDueAt: this.nextHealthDue(sourceId, checkedAt),
        responseMetadata: { mode: 'probe-error' },
        errorMessage: classification.errorMessage,
      });
      this.finish(operation, 'done', 'done', { kind: 'source-health', sourceId, record });
    }
  }

  private async runSourcePreview(
    operation: ImportOperation,
    draft: ResolverSourceDraft,
  ): Promise<void> {
    if (this.rejectExternalWhenDisabled(operation)) return;
    if (draft.config.kind !== 'json-catalog') {
      this.finish(operation, 'error', 'error', {
        message: 'Only JSON catalog sources can be previewed',
      });
      return;
    }
    let hosts: string[];
    try {
      hosts = approvedCatalogHosts(draft.config);
    } catch {
      this.finish(operation, 'error', 'error', { message: 'Invalid JSON catalog URL' });
      return;
    }
    operation.status.sourceHosts = hosts;
    if (!this.readSettings().externalConsentRemembered) {
      const allowed = await this.waitForConsent(operation);
      if (!allowed || isTerminal(operation.status.state)) return;
    }
    this.transition(operation, 'resolving');
    const result = await this.sourceStore.preview(
      draft,
      this.transport,
      operation.controller.signal,
    );
    throwIfAborted(operation.controller.signal);
    this.finish(operation, 'done', 'done', result);
  }

  private async runOidLookup(
    operation: ImportOperation,
    oid: string,
    network: boolean,
  ): Promise<void> {
    const normalizedOid = normalizeNumericOid(oid);
    if (!normalizedOid) {
      this.finish(operation, 'error', 'error', {
        code: 'INVALID_OID',
        message: 'OID lookup requires a numeric OID or an iso-prefixed numeric OID',
      });
      return;
    }
    const preliminary = await this.lookupOid(normalizedOid, false, operation.controller.signal);
    const hasExactLocal = preliminary.loaded?.definitionOid === normalizedOid;
    if (!network || hasExactLocal || preliminary.fromCache) {
      this.finish(operation, 'done', 'done', preliminary);
      return;
    }
    if (this.rejectExternalWhenDisabled(operation)) return;
    if (network && !this.readSettings().externalConsentRemembered) {
      operation.status.sourceHosts = ['www.iana.org', 'oid-base.com', 'oidref.com'];
      const allowed = await this.waitForConsent(operation);
      if (!allowed || isTerminal(operation.status.state)) return;
    }
    this.transition(operation, 'resolving');
    const result = await this.lookupOid(normalizedOid, network, operation.controller.signal);
    this.finish(operation, 'done', 'done', result);
  }

  private async runVendorBrowse(
    operation: ImportOperation,
    request: VendorMibBrowseRequest,
  ): Promise<void> {
    const oid = normalizeNumericOid(request.oid);
    if (!oid || enterpriseNumberFromOid(oid) === null) {
      this.finish(operation, 'error', 'error', {
        code: 'INVALID_OID',
        message: 'Vendor MIB browsing requires an enterprise OID',
      });
      return;
    }
    const network = request.network ?? true;
    const sources = network ? this.availableSources() : [];
    operation.status.sourceHosts = unique(sources.flatMap((source) => source.hosts));
    if (network) {
      if (this.rejectExternalWhenDisabled(operation)) return;
      if (!this.readSettings().externalConsentRemembered) {
        const allowed = await this.waitForConsent(operation);
        if (!allowed || isTerminal(operation.status.state)) return;
      }
      this.transition(operation, 'resolving');
    } else {
      this.transition(operation, 'resolving-cache');
    }

    const indexed = network
      ? await this.sourceStore.discoverCandidates(
          [request.vendor],
          this.transport,
          operation.controller.signal,
        )
      : this.sourceStore.candidates([request.vendor]).map((candidate) => ({
          ...candidate,
          sourceName: this.sourceStore.get(candidate.sourceId)?.name ?? candidate.sourceId,
        }));
    const candidates = indexed.slice(0, 12);
    const verified = await mapConcurrent(candidates, 2, (candidate) =>
      this.verifyVendorCandidate(oid, candidate, sources, operation.controller.signal),
    );
    throwIfAborted(operation.controller.signal);
    verified.sort((left, right) => Number(right.verified) - Number(left.verified));
    const result: VendorMibBrowseResult = {
      oid,
      vendor: request.vendor,
      candidates: verified,
      fromCache: !network,
    };
    this.finish(operation, 'done', 'done', result);
  }

  private async verifyVendorCandidate(
    oid: string,
    candidate: { module: string; sourceId: string; sourceName: string; location?: string },
    sources: ReturnType<ResolverService['availableSources']>,
    signal?: AbortSignal,
  ): Promise<VendorMibCandidate> {
    const resolver = new MibResolver({ sources, cache: this.cache });
    const resolution = await resolver.resolve({
      missingImports: [{ module: candidate.module, symbols: [] }],
      availableModules: this.mibStore.listModules().map((module) => module.name),
      preferredSourceId: sources.length > 0 ? candidate.sourceId : undefined,
      signal,
    });
    if (resolution.status === 'cancelled') throwIfAborted(signal);
    const staged = this.mibStore.fork();
    for (const document of resolution.documents) {
      staged.importTexts([{ name: document.module, content: document.content }]);
    }
    const match = staged.index.resolve(oid);
    const availableOffline = resolution.documents.some(
      (document) => document.module?.toLowerCase() === candidate.module.toLowerCase(),
    );
    const verified = match?.module?.toLowerCase() === candidate.module.toLowerCase();
    return {
      ...candidate,
      availableOffline,
      verified,
      ...(match?.name && verified ? { matchName: match.name } : {}),
      ...(match?.definitionOid && verified ? { matchOid: match.definitionOid } : {}),
      ...(verified
        ? {}
        : { reason: resolution.failed[0]?.reason ?? 'Candidate does not own this OID' }),
    };
  }

  private cancelOperation(handleId: string): void {
    const operation = this.operations.get(handleId);
    if (!operation || isTerminal(operation.status.state)) return;
    if ('healthCheck' in operation.request) {
      this.persistHealthRecord(operation, {
        state: 'uncertain',
        stage: 'cancellation',
        errorMessage: 'Cancelled by user',
        responseMetadata: { mode: 'cancelled' },
      });
    }
    operation.controller.abort();
    if (operation.consentTimer) clearTimeout(operation.consentTimer);
    operation.consent?.(false);
    operation.consent = undefined;
    this.finish(operation, 'cancelled', 'cancelled', { reason: 'Cancelled by user' });
  }

  private persistHealthRecord(
    operation: ImportOperation,
    input: {
      state: ResolverSourceHealthRecord['state'];
      stage: ResolverSourceHealthRecord['stage'];
      revision?: number;
      latencyMs?: number;
      checkedAt?: number;
      nextDueAt?: number;
      responseMetadata?: Record<string, unknown>;
      errorMessage?: string;
    },
  ): ResolverSourceHealthRecord {
    if (!('healthCheck' in operation.request)) {
      throw new Error('Health record requires a health-check operation');
    }
    const sourceId = operation.request.healthCheck.sourceId;
    const record: ResolverSourceHealthRecord = {
      runId: operation.status.handleId,
      sourceId,
      state: input.state,
      stage: input.stage,
      ...(input.latencyMs === undefined ? {} : { latencyMs: input.latencyMs }),
      ...(input.checkedAt === undefined ? {} : { checkedAt: input.checkedAt }),
      ...(input.nextDueAt === undefined ? {} : { nextDueAt: input.nextDueAt }),
      responseMetadata: input.responseMetadata ?? {},
      ...(input.errorMessage ? { errorMessage: input.errorMessage } : {}),
      revision: input.revision ?? this.healthStore.nextRevision(sourceId),
    };
    this.healthStore.save(record);
    return record;
  }

  private healthSummary(): ResolverSourceHealthSummary[] {
    return this.sourceStore.list().map((config) => {
      const view = this.healthStore.view(config.id);
      const current = view.current;
      const schedule = this.healthScheduleFor(config.id);
      return {
        sourceId: config.id,
        state: config.validationError
          ? 'degraded'
          : !config.enabled
            ? 'disabled'
            : current?.state ?? 'never-checked',
        ...(current?.stage ? { stage: current.stage } : {}),
        ...(current?.latencyMs === undefined ? {} : { latencyMs: current.latencyMs }),
        ...(current?.checkedAt === undefined ? {} : { checkedAt: current.checkedAt }),
        ...(current?.nextDueAt === undefined ? {} : { nextDueAt: current.nextDueAt }),
        ...(current ? { remediation: healthRemediation(current.stage) } : {}),
        ...(view.confirmed ? { confirmed: view.confirmed } : {}),
        ...(view.current ? { current: view.current } : {}),
        schedule,
      };
    });
  }

  private healthScheduleFor(sourceId: string): ResolverHealthSchedule {
    const global = this.readHealthSchedule();
    const overrides = getSetting<Record<string, Partial<ResolverHealthSchedule>>>(
      this.db,
      HEALTH_SOURCE_SCHEDULES_KEY,
    ) ?? {};
    const override = overrides[sourceId];
    const merged = normalizeHealthSchedule({
      ...global,
      ...(override ?? { enabled: false }),
    });
    return { ...merged, enabled: global.enabled && merged.enabled };
  }

  private readHealthSchedule(): ResolverHealthSchedule {
    const stored = getSetting<Partial<ResolverHealthSchedule>>(this.db, HEALTH_SCHEDULE_KEY) ?? {};
    return normalizeHealthSchedule({ ...DEFAULT_HEALTH_SCHEDULE, ...stored });
  }

  private updateHealthSchedule(patch: ResolverHealthSchedulePatch): ResolverHealthSchedule {
    if (patch.sourceId) {
      if (!this.sourceStore.get(patch.sourceId)) {
        throw new Error(`Unknown resolver source: ${patch.sourceId}`);
      }
      const overrides = getSetting<Record<string, Partial<ResolverHealthSchedule>>>(
        this.db,
        HEALTH_SOURCE_SCHEDULES_KEY,
      ) ?? {};
      const current = this.healthScheduleFor(patch.sourceId);
      const next = normalizeHealthSchedule({ ...current, ...withoutSourceId(patch) });
      overrides[patch.sourceId] = {
        enabled: next.enabled,
        intervalMs: next.intervalMs,
        concurrency: next.concurrency,
      };
      setSetting(this.db, HEALTH_SOURCE_SCHEDULES_KEY, overrides);
      this.refreshHealthScheduler();
      return this.healthScheduleFor(patch.sourceId);
    }
    const next = normalizeHealthSchedule({ ...this.readHealthSchedule(), ...patch });
    setSetting(this.db, HEALTH_SCHEDULE_KEY, next);
    this.refreshHealthScheduler();
    return next;
  }

  private nextHealthDue(sourceId: string, checkedAt: number): number | undefined {
    const schedule = this.healthScheduleFor(sourceId);
    return schedule.enabled ? checkedAt + schedule.intervalMs : undefined;
  }

  private refreshHealthScheduler(): void {
    if (this.healthSchedulerTimer) clearInterval(this.healthSchedulerTimer);
    this.healthSchedulerTimer = undefined;
    if (!this.readHealthSchedule().enabled) return;
    this.healthSchedulerTimer = setInterval(() => {
      void this.runDueHealthChecks();
    }, 60 * 1_000);
    unrefTimer(this.healthSchedulerTimer as ReturnType<typeof setTimeout>);
    void this.runDueHealthChecks();
  }

  private async runDueHealthChecks(): Promise<void> {
    const global = this.readHealthSchedule();
    const settings = this.readSettings();
    if (!global.enabled || !settings.enabled || !settings.externalConsentRemembered) return;
    const now = this.now();
    const due = this.sourceStore.list().filter((config) => {
      if (!config.enabled || config.validationError || !this.healthScheduleFor(config.id).enabled)
        return false;
      if (this.scheduledHealthRuns.has(config.id)) return false;
      const current = this.healthStore.view(config.id).current;
      return current?.state !== 'checking' && (!current?.checkedAt || (current.nextDueAt ?? 0) <= now);
    });
    for (const config of due.slice(0, global.concurrency)) {
      this.scheduledHealthRuns.add(config.id);
      const operation = this.createOperation({ healthCheck: { sourceId: config.id } });
      void this.runHealthCheck(operation, config.id)
        .catch((error) => this.failUnexpected(operation, error))
        .finally(() => this.scheduledHealthRuns.delete(config.id));
    }
  }

  private rejectExternalWhenDisabled(operation: ImportOperation): boolean {
    if (this.readSettings().enabled) return false;
    const result = {
      code: 'RESOLVER_DISABLED',
      message: 'Resolver network access is disabled in Settings',
    };
    operation.status.failures.push({ message: result.message });
    this.finish(operation, 'error', 'error', result);
    return true;
  }

  private listHistory(limit: number) {
    const bounded = Math.max(1, Math.min(200, Math.trunc(limit)));
    return this.db
      .all<{
        handle_id: string;
        status: ResolverOperationState;
        requested_json: string;
        result_json: string;
        started_at: number;
        finished_at: number;
      }>(
        `SELECT handle_id, status, requested_json, result_json, started_at, finished_at
         FROM resolver_history ORDER BY id DESC LIMIT ?`,
        [bounded],
      )
      .map((row) => ({
        handleId: row.handle_id,
        status: row.status,
        requested: JSON.parse(row.requested_json) as unknown,
        result: JSON.parse(row.result_json) as unknown,
        startedAt: row.started_at,
        finishedAt: row.finished_at,
      }));
  }

  private pruneOperations(): void {
    const terminal = [...this.operations.entries()].filter(([, operation]) =>
      isTerminal(operation.status.state),
    );
    for (const [handleId] of terminal.slice(0, Math.max(0, terminal.length - 100))) {
      this.operations.delete(handleId);
    }
  }
}

function collectMissing(result: ImportResult): MibImport[] {
  const merged = new Map<string, Set<string>>();
  for (const item of result.errors.flatMap((error) => error.missingImports ?? [])) {
    const symbols = merged.get(item.module) ?? new Set<string>();
    item.symbols.forEach((symbol) => symbols.add(symbol));
    merged.set(item.module, symbols);
  }
  return [...merged].map(([module, symbols]) => ({ module, symbols: [...symbols] }));
}

function cloneStatus(status: ResolverOperationStatus): ResolverOperationStatus {
  return {
    ...status,
    missingModules: [...status.missingModules],
    sourceHosts: [...status.sourceHosts],
    loadedModules: [...status.loadedModules],
    failures: status.failures.map((failure) => ({ ...failure })),
  };
}

function isTerminal(state: ResolverOperationState): boolean {
  return ['done', 'partial', 'incomplete', 'error', 'cancelled', 'expired'].includes(state);
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function isBrowsableConfig(config: SourceConfig): boolean {
  return config.kind === 'ftp' || config.kind === 'webdav' || config.kind === 'sftp' || config.kind === 'scp';
}

function sourceHostsForConfig(config: SourceConfig): string[] {
  if (config.kind === 'ftp' || config.kind === 'sftp' || config.kind === 'scp') return [config.host];
  if (config.kind === 'webdav') {
    try {
      return [new URL(config.baseUrl).host];
    } catch {
      return [config.id];
    }
  }
  if (config.kind === 'http-template') {
    try {
      return [new URL(config.urlTemplate.replaceAll('@mib@', 'MODULE-MIB')).host];
    } catch {
      return [config.id];
    }
  }
  if (config.kind === 'json-catalog') {
    try {
      return approvedCatalogHosts(config);
    } catch {
      return [config.id];
    }
  }
  return config.kind === 'github-tree' ? ['api.github.com'] : [];
}

function healthRemediation(stage: ResolverSourceHealthRecord['stage']): string {
  switch (stage) {
    case 'configuration': return 'Review the source configuration and credentials.';
    case 'connect': return 'Verify DNS, host, port, and network access.';
    case 'tls-host-key': return 'Verify TLS trust or the pinned SSH host key.';
    case 'authentication': return 'Update the source credential in its host secret store.';
    case 'index-list': return 'Verify the source root and listing/index permission.';
    case 'validation': return 'Check the returned module format and source mapping.';
    case 'rate-limit': return 'Wait before retrying or use a different source.';
    case 'timeout': return 'Verify reachability and increase the source timeout if supported.';
    case 'cancellation': return 'Run the check again when the source is ready.';
    case 'unknown-after-disconnect': return 'Reconcile by running a fresh explicit check.';
  }
}

function withoutSourceId(patch: ResolverHealthSchedulePatch): Partial<ResolverHealthSchedule> {
  const { sourceId: _sourceId, ...schedule } = patch;
  return schedule;
}

function normalizeHealthSchedule(input: Partial<ResolverHealthSchedule>): ResolverHealthSchedule {
  const intervalMs = Number.isFinite(input.intervalMs)
    ? Math.min(HEALTH_MAX_INTERVAL_MS, Math.max(HEALTH_MIN_INTERVAL_MS, Math.trunc(input.intervalMs!)))
    : DEFAULT_HEALTH_SCHEDULE.intervalMs;
  const concurrency = Number.isFinite(input.concurrency)
    ? Math.min(4, Math.max(1, Math.trunc(input.concurrency!)))
    : DEFAULT_HEALTH_SCHEDULE.concurrency;
  return {
    enabled: input.enabled === true,
    intervalMs,
    concurrency,
  };
}

async function mapConcurrent<T, U>(
  values: readonly T[],
  concurrency: number,
  map: (value: T) => Promise<U>,
): Promise<U[]> {
  const results = new Array<U>(values.length);
  let nextIndex = 0;
  const worker = async () => {
    while (nextIndex < values.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await map(values[index]!);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(Math.max(1, concurrency), values.length) }, worker),
  );
  return results;
}

function summarizeRequest(request: ImportOperation['request']): unknown {
  if ('cachedModules' in request) return { cachedModules: request.cachedModules };
  if ('modules' in request) return { modules: request.modules };
  if ('sourceTest' in request) return request;
  if ('sourcePreview' in request) {
    return {
      sourcePreview: {
        id: request.sourcePreview.config.id,
        kind: request.sourcePreview.config.kind,
      },
    };
  }
  if ('sourceProbe' in request) {
    return { sourceProbe: { id: request.sourceProbe.config.id } };
  }
  if ('sourceFile' in request) return request;
  if ('sourceBrowse' in request) {
    return {
      sourceBrowse: {
        sourceId:
          typeof request.sourceBrowse.sourceIdOrDraft === 'string'
            ? request.sourceBrowse.sourceIdOrDraft
            : request.sourceBrowse.sourceIdOrDraft.config.id,
        path: request.sourceBrowse.path,
      },
    };
  }
  if ('healthCheck' in request) return request;
  if ('oidLookup' in request) return request;
  if ('vendorBrowse' in request) return request;
  if ('url' in request) return { url: request.url };
  return { files: request.files.map((file) => ({ name: file.name, bytes: file.content.length })) };
}

function redactPayload(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactPayload);
  if (!value || typeof value !== 'object') return value;
  const result: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (key === 'content') continue;
    result[key] = redactPayload(child);
  }
  return result;
}

function sourceHostForBrowse(config: ResolverSourceDraft['config']): string[] {
  if (config.kind === 'ftp' || config.kind === 'sftp' || config.kind === 'scp') return [config.host];
  if (config.kind === 'webdav') {
    try {
      return [new URL(config.baseUrl).host];
    } catch {
      return [config.id];
    }
  }
  if (config.kind === 'http-template') {
    try {
      return [new URL(config.urlTemplate.replaceAll('@mib@', 'MODULE-MIB')).host];
    } catch {
      return [config.id];
    }
  }
  if (config.kind === 'json-catalog') {
    try {
      return approvedCatalogHosts(config);
    } catch {
      return [config.id];
    }
  }
  return ['api.github.com'];
}

function validateMibResponse(content: string): void {
  const head = content.slice(0, 2048);
  if (/<html|<!doctype/i.test(head) || !/DEFINITIONS\s*::=\s*BEGIN/.test(content)) {
    throw new MibBeaconError('CONTENT_VALIDATION_FAILED', 'response is not a MIB module');
  }
}

function throwIfAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return;
  const error = new Error('Resolver operation aborted');
  error.name = 'AbortError';
  throw error;
}

function unrefTimer(timer: ReturnType<typeof setTimeout>): void {
  if (typeof timer !== 'object' || timer === null || !('unref' in timer)) return;
  const unref = (timer as { unref?: () => void }).unref;
  if (typeof unref === 'function') unref.call(timer);
}

function abortableDelay(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    throwIfAborted(signal);
    return Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, ms);
    const abort = () => {
      clearTimeout(timer);
      const error = new Error('Resolver operation aborted');
      error.name = 'AbortError';
      reject(error);
    };
    signal?.addEventListener('abort', abort, { once: true });
  });
}
