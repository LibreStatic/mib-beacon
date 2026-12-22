import type { HttpClient } from '@mibbeacon/transport';
import type { CachedMib, MibCache, VerifiedPackManifest } from '@mibbeacon/resolver';
import { contentAddress } from './db/content-address';
import type { MibPackFileRecord, MibPackInstalled, MibPackStore } from './db/mib-pack-store';
import { sha256Utf8 } from './db/mib-workspace-store';
import { parseModules, type ParsedBatch } from '@mibbeacon/smi';

export const PACK_DOWNLOAD_CONCURRENCY = 3;

export interface PackInstallConsent {
  confirmed: true;
  version: string;
  licenseName: string;
  licenseUrl: string;
  licenseHash: string;
  downloadBytes: number;
  installedBytes: number;
  consentVersion: number;
  consentedAt?: number;
  /** Required to replace a newer installed version with an older one. */
  confirmDowngrade?: boolean;
}

/** A candidate catalog that already contains the pack but is not active yet. */
export interface StagedPackCatalog {
  commit(): Promise<void>;
  /** Restore the catalog that was active before `commit`. */
  rollback(): Promise<void>;
}

export interface PackCatalog {
  /** Build the candidate catalog. Throws when the pack cannot be loaded as a whole. */
  stage(files: Array<{ name: string; content: string }>, packKey: string): Promise<StagedPackCatalog>;
}

export interface MibPackServiceOptions {
  store: MibPackStore;
  cache: MibCache;
  http: HttpClient;
  now?: () => number;
  /** The manifest verifier owns the publisher trust decision; this identifies its key lineage. */
  lineageId?: string;
  parse?: (files: Array<{ name: string; content: string }>) => ParsedBatch | Promise<ParsedBatch>;
  /** When present, installed packs are activated into the MIB catalog. */
  catalog?: PackCatalog;
  /** Serialises activation with other catalog mutations. */
  exclusive?: <T>(task: () => Promise<T>) => Promise<T>;
}

export interface PackInstallProgress {
  stage: 'queued' | 'downloading' | 'verifying' | 'parsing' | 'activating' | 'completed' | 'cancelled' | 'failed';
  completed: number;
  total: number;
  packId: string;
  module?: string;
  error?: string;
}

export class MibPackServiceError extends Error {
  constructor(
    readonly code:
      | 'CONSENT_REQUIRED'
      | 'DOWNLOAD_FAILED'
      | 'DOWNLOAD_CAP_EXCEEDED'
      | 'HASH_MISMATCH'
      | 'SIZE_MISMATCH'
      | 'PARSER_REJECTED'
      | 'CANCELLED'
      | 'ACTIVATION_FAILED',
    message: string,
  ) {
    super(message);
    this.name = 'MibPackServiceError';
  }
}

type Pack = VerifiedPackManifest['manifest']['packs'][number];

export class MibPackService {
  private readonly now: () => number;
  private readonly parse: NonNullable<MibPackServiceOptions['parse']>;

  constructor(private readonly options: MibPackServiceOptions) {
    this.now = options.now ?? Date.now;
    this.parse = options.parse ?? ((files) => parseModules(files));
  }

  /** Record a verified manifest: publisher key, lineage, and replay protection. */
  recordManifest(verified: VerifiedPackManifest) {
    const publisher = this.options.store.registerPublisher({
      publisher: verified.publisher,
      keyId: verified.keyId,
      keyFingerprint: verified.keyFingerprint,
      lineageId: this.options.lineageId ?? verified.publisher,
      // Set only when the previous key signed a statement naming this one.
      overlapWithFingerprint: verified.rotatedFromFingerprint,
      now: this.now(),
    });
    return this.options.store.saveManifest({
      publisher: verified.publisher,
      keyId: verified.keyId,
      keyFingerprint: verified.keyFingerprint,
      lineageId: publisher.lineageId,
      generatedAt: Date.parse(verified.manifest.generatedAt),
      expiresAt: Date.parse(verified.manifest.expiresAt),
      manifestHash: sha256Utf8(new TextDecoder().decode(verified.canonicalBytes)),
      manifestJson: JSON.stringify(verified.manifest),
      now: this.now(),
    });
  }

  /** Install or update one pack. Nothing changes unless every file checks out. */
  async install(
    verified: VerifiedPackManifest,
    packId: string,
    consent: PackInstallConsent,
    options: { signal?: AbortSignal; onProgress?: (progress: PackInstallProgress) => void } = {},
  ): Promise<MibPackInstalled> {
    const pack = verified.manifest.packs.find((candidate) => candidate.id === packId);
    if (!pack || !consent.confirmed || !this.matchesConsent(pack, consent)) {
      throw new MibPackServiceError(
        'CONSENT_REQUIRED',
        `Exact license, version, and size consent is required for ${packId}.`,
      );
    }
    const signal = options.signal;
    this.assertNotCancelled(signal);
    const emit = (progress: Omit<PackInstallProgress, 'packId'>) =>
      options.onProgress?.({ ...progress, packId });
    emit({ stage: 'queued', completed: 0, total: pack.files.length });

    const snapshot = this.recordManifest(verified);
    this.options.store.saveConsent({
      publisher: verified.publisher,
      packId,
      version: consent.version,
      licenseName: consent.licenseName,
      licenseUrl: consent.licenseUrl,
      licenseHash: consent.licenseHash,
      consentedAt: consent.consentedAt ?? this.now(),
      consentVersion: consent.consentVersion,
    });

    let downloaded = new Map<string, string>();
    try {
      downloaded = await this.download(pack, signal, emit);
      this.assertNotCancelled(signal);
      emit({ stage: 'parsing', completed: pack.files.length, total: pack.files.length });
      const files = [...downloaded.entries()].map(([name, content]) => ({ name, content }));
      // With a catalog the staged import is the parse, so dependencies that are
      // already loaded are taken into account.
      if (!this.options.catalog) {
        const parsed = await this.parse(files);
        if (parsed.files.some((file) => file.status === 'failed') || parsed.loaded.length === 0) {
          throw new MibPackServiceError('PARSER_REJECTED', `Pack ${pack.id} was rejected by the parser.`);
        }
      }
      this.assertNotCancelled(signal);
      const exclusive =
        this.options.exclusive ?? (<T>(task: () => Promise<T>): Promise<T> => task());
      const installed = await exclusive(() =>
        this.activate(verified, pack, snapshot.id, downloaded, consent, signal, emit),
      );
      emit({ stage: 'completed', completed: pack.files.length, total: pack.files.length });
      return installed;
    } catch (error) {
      const serviceError = error instanceof MibPackServiceError
        ? error
        : signal?.aborted
          ? new MibPackServiceError('CANCELLED', 'MIB pack installation was cancelled.')
          : new MibPackServiceError('ACTIVATION_FAILED', error instanceof Error ? error.message : String(error));
      emit({
        stage: serviceError.code === 'CANCELLED' ? 'cancelled' : 'failed',
        completed: downloaded.size,
        total: pack.files.length,
        error: serviceError.message,
      });
      throw serviceError;
    }
  }

  private async download(
    pack: Pack,
    signal: AbortSignal | undefined,
    emit: (progress: Omit<PackInstallProgress, 'packId'>) => void,
  ): Promise<Map<string, string>> {
    // The first failure stops the other downloads.
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener('abort', abort, { once: true });
    const contents = new Array<string>(pack.files.length);
    const allowed = new Set(pack.files.map((file) => new URL(file.url).origin));
    let next = 0;
    let completed = 0;
    let totalBytes = 0;
    let failure: unknown;
    const worker = async () => {
      while (next < pack.files.length && !controller.signal.aborted) {
        const index = next++;
        const file = pack.files[index]!;
        emit({ stage: 'downloading', completed, total: pack.files.length, module: file.module });
        const response = await this.options.http.fetch({
          url: file.url,
          method: 'GET',
          signal: controller.signal,
          maxBytes: file.bytes,
          checkUrl: (url) => {
            if (!allowed.has(url.origin))
              throw new Error(`Pack download redirected to untrusted origin ${url.origin}`);
          },
        });
        if (!response.ok || response.status < 200 || response.status >= 300) {
          throw new MibPackServiceError('DOWNLOAD_FAILED', `Pack file ${file.module} returned HTTP ${response.status}.`);
        }
        const bytes = new TextEncoder().encode(response.text).byteLength;
        totalBytes += bytes;
        if (bytes !== file.bytes) {
          throw new MibPackServiceError('SIZE_MISMATCH', `Pack file ${file.module} size does not match its signed size.`);
        }
        if (totalBytes > pack.downloadBytes) {
          throw new MibPackServiceError('DOWNLOAD_CAP_EXCEEDED', `Pack ${pack.id} exceeded its signed download cap.`);
        }
        emit({ stage: 'verifying', completed, total: pack.files.length, module: file.module });
        if (sha256Utf8(response.text) !== file.sha256) {
          throw new MibPackServiceError('HASH_MISMATCH', `Pack file ${file.module} hash does not match its signed hash.`);
        }
        contents[index] = response.text;
        completed += 1;
      }
    };
    try {
      await Promise.all(
        Array.from({ length: Math.min(PACK_DOWNLOAD_CONCURRENCY, pack.files.length) }, () =>
          worker().catch((error: unknown) => {
            failure ??= error;
            controller.abort();
          }),
        ),
      );
    } finally {
      signal?.removeEventListener('abort', abort);
    }
    this.assertNotCancelled(signal);
    if (failure) throw failure;
    return new Map(pack.files.map((file, index) => [file.module, contents[index]!]));
  }

  private async activate(
    verified: VerifiedPackManifest,
    pack: Pack,
    snapshotId: string,
    downloaded: ReadonlyMap<string, string>,
    consent: PackInstallConsent,
    signal: AbortSignal | undefined,
    emit: (progress: Omit<PackInstallProgress, 'packId'>) => void,
  ): Promise<MibPackInstalled> {
    this.assertNotCancelled(signal);
    const packKey = `${verified.publisher}/${pack.id}`;
    const staged = await this.options.catalog?.stage(
      [...downloaded.entries()].map(([name, content]) => ({ name, content })),
      packKey,
    );
    this.assertNotCancelled(signal);
    emit({ stage: 'activating', completed: pack.files.length, total: pack.files.length });
    const records: MibPackFileRecord[] = [...downloaded.entries()].map(([module, content]) => ({
      module,
      sha256: sha256Utf8(content),
      contentKey: contentAddress(content),
      bytes: new TextEncoder().encode(content).byteLength,
    }));
    const cacheBefore = new Map<string, CachedMib | undefined>();
    let committed = false;
    try {
      for (const [module, content] of downloaded) {
        const manifestFile = pack.files.find((file) => file.module === module)!;
        cacheBefore.set(module, await this.options.cache.get(module));
        await this.options.cache.put({
          module,
          content,
          sourceId: `pack:${packKey}`,
          location: manifestFile.url,
          warnings: [],
          storedAt: this.now(),
        });
      }
      if (staged) {
        await staged.commit();
        committed = true;
      }
      const current = this.options.store.getInstalled(verified.publisher, pack.id);
      return this.options.store.install({
        publisher: verified.publisher,
        packId: pack.id,
        version: pack.version,
        manifestSnapshotId: snapshotId,
        files: records,
        now: this.now(),
        ...(consent.confirmDowngrade && current
          ? {
              downgradeConfirmation: {
                currentVersion: current.version,
                targetVersion: pack.version,
                confirmedAt: this.now(),
              },
            }
          : {}),
      });
    } catch (error) {
      try {
        if (committed) await staged!.rollback();
        for (const [module, previous] of cacheBefore) {
          if (previous) await this.options.cache.put(previous);
          else await this.options.cache.delete(module);
        }
      } catch (rollbackError) {
        throw new Error(
          `Pack rollback is uncertain: ${rollbackError instanceof Error ? rollbackError.message : String(rollbackError)}`,
          { cause: error },
        );
      }
      throw error;
    }
  }

  private matchesConsent(pack: Pack, consent: PackInstallConsent): boolean {
    return (
      consent.version === pack.version &&
      consent.licenseName === pack.license.name &&
      consent.licenseUrl === pack.license.url &&
      consent.downloadBytes === pack.downloadBytes &&
      consent.installedBytes === pack.installedBytes &&
      consent.licenseHash === sha256Utf8(JSON.stringify(pack.license))
    );
  }

  private assertNotCancelled(signal: AbortSignal | undefined): void {
    if (signal?.aborted) throw new MibPackServiceError('CANCELLED', 'MIB pack installation was cancelled.');
  }
}
