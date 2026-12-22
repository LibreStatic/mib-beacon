import type { HttpClient } from '@mibbeacon/transport';
import type { CachedMib, MibCache, VerifiedPackManifest } from '@mibbeacon/resolver';
import { contentAddress } from './db/content-address';
import type { MibPackFileRecord, MibPackInstalled, MibPackStore } from './db/mib-pack-store';
import { sha256Utf8 } from './db/mib-workspace-store';
import { parseModules, type ParsedBatch } from '@mibbeacon/smi';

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
}

export interface MibPackServiceOptions {
  store: MibPackStore;
  cache: MibCache;
  http: HttpClient;
  now?: () => number;
  /** The manifest verifier owns the publisher trust decision; this identifies its key lineage. */
  lineageId?: string;
  parse?: (files: Array<{ name: string; content: string }>) => ParsedBatch | Promise<ParsedBatch>;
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

export class MibPackService {
  private readonly now: () => number;
  private readonly parse: NonNullable<MibPackServiceOptions['parse']>;

  constructor(private readonly options: MibPackServiceOptions) {
    this.now = options.now ?? Date.now;
    this.parse = options.parse ?? ((files) => parseModules(files));
  }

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

    const manifestHash = sha256Utf8(new TextDecoder().decode(verified.canonicalBytes));
    const publisher = this.options.store.registerPublisher({
      publisher: verified.publisher,
      keyId: verified.keyId,
      keyFingerprint: verified.keyFingerprint,
      lineageId: this.options.lineageId ?? verified.publisher,
      now: this.now(),
    });
    const snapshot = this.options.store.saveManifest({
      publisher: verified.publisher,
      keyId: verified.keyId,
      keyFingerprint: verified.keyFingerprint,
      lineageId: publisher.lineageId,
      generatedAt: Date.parse(verified.manifest.generatedAt),
      expiresAt: Date.parse(verified.manifest.expiresAt),
      manifestHash,
      manifestJson: JSON.stringify(verified.manifest),
      now: this.now(),
    });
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

    const downloaded = new Map<string, string>();
    const cacheBefore = new Map<string, CachedMib | undefined>();
    let totalBytes = 0;
    try {
      for (const [index, file] of pack.files.entries()) {
        this.assertNotCancelled(signal);
        emit({ stage: 'downloading', completed: index, total: pack.files.length, module: file.module });
        const response = await this.options.http.fetch({
          url: file.url,
          method: 'GET',
          signal,
          maxBytes: file.bytes,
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
        emit({ stage: 'verifying', completed: index, total: pack.files.length, module: file.module });
        if (sha256Utf8(response.text) !== file.sha256) {
          throw new MibPackServiceError('HASH_MISMATCH', `Pack file ${file.module} hash does not match its signed hash.`);
        }
        downloaded.set(file.module, response.text);
      }
      this.assertNotCancelled(signal);
      emit({ stage: 'parsing', completed: pack.files.length, total: pack.files.length });
      const parsed = await this.parse(
        [...downloaded.entries()].map(([name, content]) => ({ name, content })),
      );
      if (parsed.files.some((file) => file.status === 'failed') || parsed.loaded.length === 0) {
        throw new MibPackServiceError('PARSER_REJECTED', `Pack ${pack.id} was rejected by the parser.`);
      }
      this.assertNotCancelled(signal);
      emit({ stage: 'activating', completed: pack.files.length, total: pack.files.length });
      const records: MibPackFileRecord[] = [...downloaded.entries()].map(([module, content]) => ({
        module,
        sha256: sha256Utf8(content),
        contentKey: contentAddress(content),
        bytes: new TextEncoder().encode(content).byteLength,
      }));
      for (const [module, content] of downloaded) {
        const manifestFile = pack.files.find((file) => file.module === module)!;
        cacheBefore.set(module, await this.options.cache.get(module));
        await this.options.cache.put({
          module,
          content,
          sourceId: `pack:${verified.publisher}/${pack.id}`,
          location: manifestFile.url,
          warnings: [],
          storedAt: this.now(),
        });
      }
      const installed = this.options.store.install({
        publisher: verified.publisher,
        packId,
        version: pack.version,
        manifestSnapshotId: snapshot.id,
        files: records,
        now: this.now(),
      });
      emit({ stage: 'completed', completed: pack.files.length, total: pack.files.length });
      return installed;
    } catch (error) {
      let normalizedError: unknown = error;
      if (cacheBefore.size > 0) {
        try {
          for (const [module, previous] of cacheBefore) {
            if (previous) await this.options.cache.put(previous);
            else await this.options.cache.delete(module);
          }
        } catch (rollbackError) {
          normalizedError = new Error(
            `Pack cache rollback is uncertain: ${rollbackError instanceof Error ? rollbackError.message : String(rollbackError)}`,
            { cause: error },
          );
        }
      }
      const serviceError = normalizedError instanceof MibPackServiceError
        ? normalizedError
        : signal?.aborted
          ? new MibPackServiceError('CANCELLED', 'MIB pack installation was cancelled.')
          : new MibPackServiceError('ACTIVATION_FAILED', normalizedError instanceof Error ? normalizedError.message : String(normalizedError));
      emit({
        stage: serviceError.code === 'CANCELLED' ? 'cancelled' : 'failed',
        completed: downloaded.size,
        total: pack.files.length,
        error: serviceError.message,
      });
      throw serviceError;
    }
  }

  private matchesConsent(
    pack: VerifiedPackManifest['manifest']['packs'][number],
    consent: PackInstallConsent,
  ): boolean {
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
