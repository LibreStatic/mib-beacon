import type { CryptoProvider, Transport, StorageAdapter } from '@mibbeacon/transport';
import {
  TRUSTED_PUBLISHERS,
  verifySignedPackManifest,
  MAX_MANIFEST_BYTES,
  type MibCache,
  type PackManifest,
  type TrustedPublisher,
  type ManifestSubtleCrypto,
  type VerifiedPackManifest,
} from '@mibbeacon/resolver';
import { normalizeMibSource, type MibStore } from '@mibbeacon/smi';
import type {
  ResolverPackConsent,
  ResolverPackConsentPreview,
  ResolverPackOperationHandle,
  ResolverPackOperationStatus,
  ResolverPackPublisher,
  ResolverPackPublisherDraft,
  ResolverPackSettings,
  ResolverPackSummary,
  ResolverPacksAPI,
} from './api/engine-api';
import type { AsyncMutationQueue } from './async-mutex';
import { getSetting, setSetting } from './db/migrate';
import { contentAddress } from './db/content-address';
import { MibPackStore } from './db/mib-pack-store';
import { persistMibCatalog } from './db/mib-catalog-store';
import { sha256Utf8 } from './db/mib-workspace-store';
import type { EventBus } from './events';
import { MibPackService, type PackCatalog } from './mib-pack-service';

const PUBLISHERS_KEY = 'resolver.packs.publishers';
const SETTINGS_KEY = 'resolver.packs.settings';
/** packKey -> catalog modules the pack added, with the content it put there. */
const OWNED_KEY = 'resolver.packs.owned';
const DEFAULT_SETTINGS: ResolverPackSettings = { updateCheck: false, quotaMb: 512 };
const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1_000;
const CONSENT_VERSION = 1;
const MAX_OPERATIONS = 100;

interface CustomPublisher {
  publisher: string;
  keyId: string;
  manifestUrl: string;
  publicKey: string;
  keyFingerprint: string;
  allowedOrigins: string[];
  revoked?: boolean;
  /** Set when a key rotation statement replaced this key. */
  supersededBy?: string;
  lastCheckedAt?: number;
  diagnostic?: string;
}

interface PublisherEntry extends CustomPublisher {
  origin: 'release' | 'custom';
  trust: TrustedPublisher;
}

export interface MibPackControllerOptions {
  transport: Transport;
  db: StorageAdapter;
  mibStore: MibStore;
  bus: EventBus;
  mutationQueue: AsyncMutationQueue;
  cache: MibCache;
  now: () => number;
  /** Resolver network settings: packs never use the network while disabled. */
  networkPolicy: () => { enabled: boolean; consentRemembered: boolean };
  /** Release-owned trust roots; replaceable for tests. */
  releasePublishers?: readonly TrustedPublisher[];
}

export class MibPackController {
  readonly api: ResolverPacksAPI;
  private readonly store: MibPackStore;
  private readonly service: MibPackService;
  private readonly operations = new Map<
    string,
    { status: ResolverPackOperationStatus; controller: AbortController }
  >();
  private generation = 0;
  private updateTimer?: ReturnType<typeof setInterval>;

  constructor(private readonly options: MibPackControllerOptions) {
    this.store = new MibPackStore(options.db, options.now);
    this.service = new MibPackService({
      store: this.store,
      cache: options.cache,
      http: options.transport.http,
      now: options.now,
      catalog: this.catalog(),
      exclusive: (task) => options.mutationQueue.run(task),
    });
    this.api = {
      publishers: async () => this.publishers(),
      fingerprint: (publicKey) => this.fingerprint(publicKey),
      addPublisher: (draft) => this.addPublisher(draft),
      revokePublisher: async (publisher, keyId) => this.revokePublisher(publisher, keyId),
      removePublisher: async (publisher, keyId) => this.removePublisher(publisher, keyId),
      list: async () => this.list(),
      refresh: async (request) => this.startRefresh(request?.allowExternal ?? false),
      previewConsent: async (id) => this.previewConsent(id),
      install: async (id, consent) => this.startInstall(id, consent),
      update: async (id, consent) => this.startInstall(id, consent),
      remove: async (id) => this.startRemove(id),
      status: async (handleId, generation) => {
        const operation = this.operations.get(handleId);
        if (!operation) return null;
        if (generation !== undefined && operation.status.generation !== generation) return null;
        return { ...operation.status };
      },
      cancel: async (handleId, generation) => {
        const operation = this.operations.get(handleId);
        if (!operation) return;
        if (generation !== undefined && operation.status.generation !== generation) return;
        operation.controller.abort();
      },
      settings: async () => this.settings(),
      updateSettings: async (patch) => this.updateSettings(patch),
    };
    this.scheduleUpdateCheck();
  }

  close(): void {
    if (this.updateTimer) clearInterval(this.updateTimer);
    this.updateTimer = undefined;
    for (const operation of this.operations.values()) operation.controller.abort();
  }

  private settings(): ResolverPackSettings {
    return {
      ...DEFAULT_SETTINGS,
      ...(getSetting<Partial<ResolverPackSettings>>(this.options.db, SETTINGS_KEY) ?? {}),
    };
  }

  private updateSettings(patch: Partial<ResolverPackSettings>): ResolverPackSettings {
    const next = { ...this.settings(), ...patch };
    if (!Number.isInteger(next.quotaMb) || next.quotaMb < 1 || next.quotaMb > 10_240)
      throw new Error('Pack storage quota must be between 1 and 10240 MB');
    next.updateCheck = next.updateCheck === true;
    setSetting(this.options.db, SETTINGS_KEY, next);
    this.scheduleUpdateCheck();
    return next;
  }

  private scheduleUpdateCheck(): void {
    if (this.updateTimer) clearInterval(this.updateTimer);
    this.updateTimer = undefined;
    if (!this.settings().updateCheck) return;
    this.updateTimer = setInterval(() => {
      const policy = this.options.networkPolicy();
      // A background check never prompts: it needs consent given beforehand.
      if (policy.enabled && policy.consentRemembered) this.startRefresh(true);
    }, UPDATE_CHECK_INTERVAL_MS);
    (this.updateTimer as { unref?: () => void }).unref?.();
  }

  private custom(): CustomPublisher[] {
    return getSetting<CustomPublisher[]>(this.options.db, PUBLISHERS_KEY) ?? [];
  }

  private saveCustom(publishers: CustomPublisher[]): void {
    setSetting(this.options.db, PUBLISHERS_KEY, publishers);
  }

  private entries(): PublisherEntry[] {
    const release = (this.options.releasePublishers ?? TRUSTED_PUBLISHERS).flatMap((trusted) =>
      trusted.keys.flatMap((key) =>
        (trusted.manifestUrls ?? []).slice(0, 1).map((manifestUrl): PublisherEntry => ({
          publisher: trusted.publisher,
          keyId: key.keyId,
          manifestUrl,
          publicKey: '',
          keyFingerprint: key.fingerprint ?? '',
          allowedOrigins: [...(key.allowedOrigins ?? trusted.allowedOrigins ?? [])],
          revoked: Boolean(trusted.revoked || key.revoked),
          origin: 'release',
          trust: trusted,
        })),
      ),
    );
    const custom = this.custom().map((item): PublisherEntry => ({
      ...item,
      origin: 'custom',
      trust: {
        publisher: item.publisher,
        keys: [{ keyId: item.keyId, publicKey: item.publicKey, fingerprint: item.keyFingerprint }],
        allowedOrigins: item.allowedOrigins,
        manifestUrls: [item.manifestUrl],
        revoked: item.revoked,
      },
    }));
    return [...release, ...custom];
  }

  private publishers(): ResolverPackPublisher[] {
    return this.entries().map((entry) => ({
      publisher: entry.publisher,
      keyId: entry.keyId,
      keyFingerprint: entry.keyFingerprint,
      manifestUrl: entry.manifestUrl,
      origin: entry.origin,
      state: entry.revoked ? 'revoked' : 'trusted',
      ...(entry.lastCheckedAt ? { lastCheckedAt: entry.lastCheckedAt } : {}),
      ...(entry.diagnostic ? { diagnostic: entry.diagnostic } : {}),
    }));
  }

  private async fingerprint(publicKey: string): Promise<string> {
    const digest = this.options.transport.crypto.sha256(decodeKey(publicKey));
    return `sha256:${[...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
  }

  private async addPublisher(draft: ResolverPackPublisherDraft): Promise<ResolverPackPublisher> {
    const publisher = draft.publisher.trim();
    const keyId = draft.keyId.trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(publisher))
      throw new Error(
        'Publisher ID may only contain letters, digits, dots, dashes and underscores',
      );
    if (!keyId) throw new Error('Key ID is required');
    const manifestUrl = httpsUrl(draft.manifestUrl, 'Manifest URL');
    const origins = [
      manifestUrl.origin,
      ...(draft.allowedOrigins ?? [])
        .filter((value) => value.trim())
        .map((value) => httpsUrl(value.trim(), 'Allowed origin').origin),
    ];
    const keyFingerprint = await this.fingerprint(draft.publicKey);
    if (keyFingerprint !== draft.keyFingerprint)
      throw new Error('The confirmed fingerprint does not match the public key');
    if (this.entries().some((entry) => entry.origin === 'release' && entry.publisher === publisher))
      throw new Error(`${publisher} is a publisher shipped with the application`);
    const others = this.custom();
    if (others.some((item) => item.publisher === publisher && item.keyId === keyId))
      throw new Error(`${publisher} already has a key named ${keyId}`);
    this.saveCustom([
      ...others,
      {
        publisher,
        keyId,
        manifestUrl: manifestUrl.href,
        publicKey: draft.publicKey.trim(),
        keyFingerprint,
        allowedOrigins: [...new Set(origins)],
      },
    ]);
    return this.publishers().find((item) => item.publisher === publisher && item.keyId === keyId)!;
  }

  private revokePublisher(publisher: string, keyId: string): void {
    this.saveCustom(
      this.custom().map((item) =>
        item.publisher === publisher && item.keyId === keyId ? { ...item, revoked: true } : item,
      ),
    );
  }

  private removePublisher(publisher: string, keyId: string): void {
    this.saveCustom(
      this.custom().filter((item) => item.publisher !== publisher || item.keyId !== keyId),
    );
  }

  private async verify(entry: PublisherEntry, signal?: AbortSignal): Promise<VerifiedPackManifest> {
    const origin = new URL(entry.manifestUrl).origin;
    const response = await this.options.transport.http.fetch({
      url: entry.manifestUrl,
      maxBytes: MAX_MANIFEST_BYTES,
      signal,
      checkUrl: (url) => {
        if (url.origin !== origin)
          throw new Error(`Manifest redirected to untrusted origin ${url.origin}`);
      },
    });
    if (!response.ok) throw new Error(`Manifest request failed with HTTP ${response.status}`);
    const verified = await verifySignedPackManifest({
      manifest: response.text,
      manifestUrl: entry.manifestUrl,
      trustedPublishers: [entry.trust],
      now: this.options.now(),
      crypto: manifestCrypto(this.options.transport.crypto),
    });
    const previous = verified.rotatedFromFingerprint;
    const replaced = (item: PublisherEntry) =>
      item.publisher === verified.publisher && item.keyFingerprint === previous;
    // A key the user revoked cannot vouch for its successor.
    if (previous && this.entries().some((item) => replaced(item) && item.revoked && !item.supersededBy))
      throw new Error(`The key replaced by ${verified.keyId} is revoked`);
    this.service.recordManifest(verified);
    if (previous) {
      this.saveCustom(
        this.custom().map((item) =>
          item.publisher === verified.publisher && item.keyFingerprint === previous
            ? {
                ...item,
                revoked: true,
                supersededBy: verified.keyId,
                diagnostic: `Superseded by key ${verified.keyId}`,
              }
            : item,
        ),
      );
    }
    return verified;
  }

  private startRefresh(allowExternal: boolean): ResolverPackOperationHandle {
    const entries = this.entries().filter((entry) => !entry.revoked);
    const hosts = [...new Set(entries.map((entry) => new URL(entry.manifestUrl).host))];
    const policy = this.options.networkPolicy();
    const operation = this.createOperation('refresh');
    if (!policy.enabled) {
      this.publish(operation, {
        state: 'error',
        diagnostic: 'Resolver network access is disabled in Settings',
      });
    } else if (entries.length === 0) {
      this.publish(operation, {
        state: 'error',
        diagnostic: 'No trusted publishers are configured',
      });
    } else if (!policy.consentRemembered && !allowExternal) {
      this.publish(operation, { state: 'awaiting-consent', hosts });
    } else {
      void this.run(operation, async (signal) => {
        const failures: string[] = [];
        // Newest first, so a replacement key retires its predecessor before it is checked.
        for (const [index, entry] of [...entries].reverse().entries()) {
          const current = this.entries().find(
            (item) => item.publisher === entry.publisher && item.keyId === entry.keyId,
          );
          if (current?.revoked) continue;
          this.publish(operation, {
            state: 'running',
            progress: { completed: index, total: entries.length },
          });
          try {
            const verified = await this.verify(entry, signal);
            this.markUpdates(verified.manifest);
            this.checked(entry);
          } catch (error) {
            if (signal.aborted) throw error;
            const text = message(error);
            failures.push(`${entry.publisher}: ${text}`);
            this.checked(entry, text);
          }
        }
        if (failures.length) throw new Error(failures.join('; '));
      });
    }
    return handle(operation.status);
  }

  private checked(entry: PublisherEntry, diagnostic?: string): void {
    if (entry.origin !== 'custom') return;
    this.saveCustom(
      this.custom().map((item) =>
        item.publisher === entry.publisher && item.keyId === entry.keyId
          ? { ...item, lastCheckedAt: this.options.now(), diagnostic }
          : item,
      ),
    );
  }

  private markUpdates(manifest: PackManifest): void {
    for (const pack of manifest.packs) {
      const installed = this.store.getInstalled(manifest.publisher, pack.id);
      if (installed?.state === 'installed' && installed.version !== pack.version)
        this.store.markUpdateAvailable(manifest.publisher, pack.id, pack.version);
    }
  }

  private snapshot(entry: PublisherEntry) {
    const snapshot = this.store.latestManifest(entry.publisher, entry.publisher);
    if (!snapshot || snapshot.keyFingerprint !== entry.keyFingerprint) return null;
    return { ...snapshot, manifest: JSON.parse(snapshot.manifestJson) as PackManifest };
  }

  private list(): ResolverPackSummary[] {
    const result = new Map<string, ResolverPackSummary>();
    for (const entry of this.entries()) {
      if (entry.revoked) continue;
      const snapshot = this.snapshot(entry);
      for (const pack of snapshot?.manifest.packs ?? []) {
        const installed = this.store.getInstalled(entry.publisher, pack.id);
        const id = `${entry.publisher}/${pack.id}`;
        result.set(id, {
          id,
          publisher: entry.publisher,
          packId: pack.id,
          displayName: pack.displayName,
          version: pack.version,
          ...(installed && installed.state !== 'removed'
            ? { installedVersion: installed.version }
            : {}),
          state: installed?.state ?? 'available',
          updateAvailable: installed?.state === 'installed' && installed.version !== pack.version,
          fileCount: pack.files.length,
          modules: pack.files.map((file) => file.module),
          downloadBytes: pack.downloadBytes,
          installedBytes: pack.installedBytes,
          license: pack.license,
          keyFingerprint: snapshot!.keyFingerprint,
          verifiedAt: snapshot!.capturedAt,
          expired: snapshot!.expiresAt <= this.options.now(),
        });
      }
    }
    // Installed packs stay manageable after their publisher is revoked or removed.
    for (const installed of this.store.listInstalled()) {
      const id = `${installed.publisher}/${installed.packId}`;
      if (result.has(id) || installed.state === 'removed') continue;
      const bytes = installed.files.reduce((total, file) => total + file.bytes, 0);
      result.set(id, {
        id,
        publisher: installed.publisher,
        packId: installed.packId,
        displayName: installed.packId,
        installedVersion: installed.version,
        state: installed.state,
        fileCount: installed.files.length,
        modules: installed.files.map((file) => file.module),
        downloadBytes: bytes,
        installedBytes: bytes,
        diagnostic: 'This publisher is no longer trusted; the pack can only be removed.',
      });
    }
    return [...result.values()].sort((left, right) => left.id.localeCompare(right.id));
  }

  private find(id: string) {
    const separator = id.indexOf('/');
    const publisher = id.slice(0, separator);
    const packId = id.slice(separator + 1);
    for (const entry of this.entries()) {
      if (entry.revoked || entry.publisher !== publisher) continue;
      const snapshot = this.snapshot(entry);
      const pack = snapshot?.manifest.packs.find((candidate) => candidate.id === packId);
      if (pack) return { entry, snapshot: snapshot!, pack };
    }
    throw new Error(`Unknown or untrusted MIB pack: ${id}. Check the publishers first.`);
  }

  private previewConsent(id: string): ResolverPackConsentPreview {
    const { entry, snapshot, pack } = this.find(id);
    const installed = this.store.getInstalled(entry.publisher, pack.id);
    const current = installed?.state === 'removed' ? null : installed;
    return {
      id,
      publisher: entry.publisher,
      packId: pack.id,
      version: pack.version,
      keyFingerprint: snapshot.keyFingerprint,
      license: { ...pack.license, hash: sha256Utf8(JSON.stringify(pack.license)) },
      downloadBytes: pack.downloadBytes,
      installedBytes: pack.installedBytes,
      fileCount: pack.files.length,
      modules: pack.files.map((file) => file.module),
      hosts: [
        ...new Set([
          new URL(entry.manifestUrl).host,
          ...pack.files.map((file) => new URL(file.url).host),
        ]),
      ],
      ...(current ? { installedVersion: current.version } : {}),
      downgrade: Boolean(current && olderThan(pack.version, current.version)),
    };
  }

  private startInstall(id: string, consent: ResolverPackConsent): ResolverPackOperationHandle {
    const operation = this.createOperation('install', id);
    void this.run(operation, async (signal) => {
      if (!this.options.networkPolicy().enabled)
        throw new Error('Resolver network access is disabled in Settings');
      if (consent?.confirmed !== true) throw new Error('Explicit license consent is required');
      const { entry, pack } = this.find(id);
      const installedBytes = this.store
        .listInstalled()
        .filter(
          (item) =>
            item.state === 'installed' &&
            (item.publisher !== entry.publisher || item.packId !== pack.id),
        )
        .flatMap((item) => item.files)
        .reduce((total, file) => total + file.bytes, 0);
      if (installedBytes + pack.installedBytes > this.settings().quotaMb * 1_048_576)
        throw new Error('Installing this pack would exceed the MIB pack storage quota in Settings');
      // Verify again: the manifest must be current at the moment of installing.
      const verified = await this.verify(entry, signal);
      await this.service.install(
        verified,
        pack.id,
        { ...consent, consentVersion: CONSENT_VERSION },
        {
          signal,
          onProgress: (progress) => {
            if (progress.stage === 'failed' || progress.stage === 'cancelled') return;
            this.publish(operation, {
              state: 'running',
              progress: { completed: progress.completed, total: progress.total },
            });
          },
        },
      );
    });
    return handle(operation.status);
  }

  private startRemove(id: string): ResolverPackOperationHandle {
    const operation = this.createOperation('remove', id);
    void this.run(operation, () => this.options.mutationQueue.run(() => this.removePack(id)));
    return handle(operation.status);
  }

  private owned(): Record<string, Record<string, string>> {
    return getSetting<Record<string, Record<string, string>>>(this.options.db, OWNED_KEY) ?? {};
  }

  private async removePack(id: string): Promise<string | void> {
    const separator = id.indexOf('/');
    const publisher = id.slice(0, separator);
    const packId = id.slice(separator + 1);
    if (!this.store.getInstalled(publisher, packId))
      throw new Error(`MIB pack ${id} is not installed`);
    const stage = this.options.mibStore.fork();
    const owned = this.owned();
    const sharedElsewhere = new Set(
      Object.entries(owned)
        .filter(([key]) => key !== id)
        .flatMap(([, modules]) => Object.keys(modules)),
    );
    // Only unload what this pack added and nobody replaced since.
    const candidates = Object.entries(owned[id] ?? {})
      .filter(([module, key]) => {
        const source = stage.getSource(module);
        return (
          source !== undefined && contentAddress(source) === key && !sharedElsewhere.has(module)
        );
      })
      .map(([module]) => module);
    const { removable, kept } = unloadable(stage, candidates);
    stage.remove(removable);
    await this.activate(stage, removable);
    this.store.remove(publisher, packId);
    delete owned[id];
    setSetting(this.options.db, OWNED_KEY, owned);
    for (const module of removable) {
      const cached = await this.options.cache.get(module);
      if (cached?.sourceId === `pack:${id}`) await this.options.cache.delete(module);
    }
    if (kept.length) return `Kept ${kept.join(', ')}: other loaded modules import from them.`;
  }

  private async activate(stage: MibStore, modules: string[]): Promise<void> {
    await persistMibCatalog(this.options.db, this.options.transport.files, stage, this.options.now);
    this.options.mibStore.adopt(stage);
    this.options.bus.emit({
      channel: 'tools',
      kind: 'catalog-changed',
      payload: { action: 'import', modules },
    });
  }

  private catalog(): PackCatalog {
    return {
      stage: async (files, packKey) => {
        const { mibStore } = this.options;
        const previous = mibStore.fork();
        const stage = mibStore.fork();
        const owned = this.owned();
        const before = owned[packKey] ?? {};
        const fresh: typeof files = [];
        const changed: typeof files = [];
        const stillOwned: Record<string, string> = {};
        for (const file of files) {
          const current = stage.getSource(file.name);
          if (current === undefined) {
            fresh.push(file);
            continue;
          }
          const mine = before[file.name] === contentAddress(current);
          if (sameSource(current, file)) {
            // Loaded by the user or another pack: removing this one must keep it.
            if (mine) stillOwned[file.name] = before[file.name]!;
          } else if (mine) {
            changed.push(file);
          } else {
            throw rejected(
              `${file.name} is already loaded with different content from another import`,
            );
          }
        }
        let added: string[] = [];
        if (fresh.length || changed.length) {
          const batch = [...changed, ...fresh];
          const result = changed.length
            ? stage.replaceTexts(
                batch,
                changed.map((file) => file.name),
              )
            : stage.importTexts(batch);
          if (result.errors.length)
            throw rejected(result.errors.map((error) => error.message).join('; '));
          added = [...new Set([...result.loaded, ...changed.map((file) => file.name)])];
        }
        const incoming = new Set(files.map((file) => file.name));
        const dropped = Object.keys(before).filter(
          (module) => !incoming.has(module) && stage.getSource(module) !== undefined,
        );
        stage.remove(unloadable(stage, dropped).removable);
        for (const module of added) {
          const source = stage.getSource(module);
          if (source !== undefined && incoming.has(module))
            stillOwned[module] = contentAddress(source);
        }
        return {
          commit: async () => {
            await this.activate(stage, added);
            setSetting(this.options.db, OWNED_KEY, { ...owned, [packKey]: stillOwned });
          },
          rollback: async () => {
            await this.activate(previous, added);
            setSetting(this.options.db, OWNED_KEY, owned);
          },
        };
      },
    };
  }

  private createOperation(action: string, packId?: string) {
    const generation = ++this.generation;
    const operation = {
      status: {
        handleId: `pack-${action}-${this.options.now()}-${generation}`,
        generation,
        ...(packId ? { packId } : {}),
        state: 'queued' as const,
      } as ResolverPackOperationStatus,
      controller: new AbortController(),
    };
    this.operations.set(operation.status.handleId, operation);
    for (const key of this.operations.keys()) {
      if (this.operations.size <= MAX_OPERATIONS) break;
      this.operations.delete(key);
    }
    return operation;
  }

  private async run(
    operation: { status: ResolverPackOperationStatus; controller: AbortController },
    task: (signal: AbortSignal) => Promise<string | void>,
  ): Promise<void> {
    this.publish(operation, { state: 'running' });
    try {
      const diagnostic = await task(operation.controller.signal);
      this.publish(operation, { state: 'done', ...(diagnostic ? { diagnostic } : {}) });
    } catch (error) {
      this.publish(
        operation,
        operation.controller.signal.aborted
          ? { state: 'cancelled' }
          : { state: 'error', diagnostic: message(error) },
      );
    }
  }

  private publish(
    operation: { status: ResolverPackOperationStatus },
    patch: Partial<ResolverPackOperationStatus> & Pick<ResolverPackOperationStatus, 'state'>,
  ): void {
    operation.status = { ...operation.status, ...patch };
    const { handleId, ...payload } = operation.status;
    this.options.bus.emit({ channel: 'resolver', handleId, kind: 'pack', payload });
  }
}

/**
 * Hosts without WebCrypto Ed25519 (React Native) supply their own verifier; elsewhere
 * undefined keeps the runtime's implementation.
 */
function manifestCrypto(crypto: CryptoProvider): ManifestSubtleCrypto | undefined {
  const verify = crypto.verifyEd25519?.bind(crypto);
  if (!verify) return undefined;
  return {
    importKey: async (_format, key) => key,
    verify: async (_algorithm, key, signature, data) =>
      verify(key as Uint8Array, signature, data),
    digest: async (_algorithm, data) => crypto.sha256(data).slice().buffer as ArrayBuffer,
  };
}

function handle(status: ResolverPackOperationStatus): ResolverPackOperationHandle {
  return { handleId: status.handleId, generation: status.generation };
}

function message(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).slice(0, 500);
}

function rejected(reason: string): Error {
  return new Error(`The pack was not installed: ${reason}`);
}

function sameSource(current: string, file: { name: string; content: string }): boolean {
  const incoming = normalizeMibSource(file).content;
  return current.trim() === incoming.trim() || current.trim() === file.content.trim();
}

/** Modules that can be unloaded without breaking a module that stays loaded. */
function unloadable(store: MibStore, modules: string[]): { removable: string[]; kept: string[] } {
  const removable = new Set(modules);
  for (let changed = true; changed;) {
    changed = false;
    for (const module of removable) {
      if (store.dependents(module).some((dependent) => !removable.has(dependent))) {
        removable.delete(module);
        changed = true;
      }
    }
  }
  return { removable: [...removable], kept: modules.filter((module) => !removable.has(module)) };
}

/** Numeric-aware comparison of dotted or dashed version strings. */
function olderThan(candidate: string, current: string): boolean {
  return candidate.localeCompare(current, 'en', { numeric: true }) < 0;
}

function httpsUrl(value: string, label: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${label} must be an absolute HTTPS URL`);
  }
  if (url.protocol !== 'https:' || url.username || url.password)
    throw new Error(`${label} must be an HTTPS URL without credentials`);
  return url;
}

function decodeKey(value: string): Uint8Array {
  const text = value.trim();
  if (/^[0-9a-fA-F]{64}$/.test(text))
    return Uint8Array.from(text.match(/../g)!, (pair) => Number.parseInt(pair, 16));
  if (/^[A-Za-z0-9+/_-]{43}=?$/.test(text)) {
    const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/').replace(/=*$/, '='));
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  }
  throw new Error('Public key must be a raw 32-byte Ed25519 key in base64 or hexadecimal');
}
