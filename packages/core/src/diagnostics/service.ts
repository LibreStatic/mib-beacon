import { strFromU8, strToU8, zipSync } from 'fflate';
import type { FileStore } from '@mibbeacon/transport';
import type {
  DiagnosticsArtifact,
  DiagnosticsCreateRequest,
  DiagnosticsManifest,
  DiagnosticsPreview,
  DiagnosticsPreviewRequest,
} from '../api/engine-api';
import {
  collectDiagnostics,
  type DiagnosticCollectionResult,
  type DiagnosticSectionId,
  type DiagnosticSnapshot,
} from './collectors';
import {
  assertNoKnownValues,
  redactDiagnostics,
  type KnownSensitiveValues,
  type RedactionContext,
} from './redaction';

/** Local bundles are deleted on dispose and, failing that, after this long. */
export const DIAGNOSTICS_RETENTION_MS = 24 * 60 * 60 * 1000;
const MAX_PREVIEWS = 4;
const INDEX_FILE = 'diagnostics-bundles.json';

/** The redacted content the user was shown. create() exports exactly this. */
interface StoredPreview {
  context: RedactionContext;
  files: Map<DiagnosticSectionId, { bytes: Uint8Array; counts: Record<string, number> }>;
  userNote: string | undefined;
}

interface IndexedBundle {
  fileName: string;
  createdAt: number;
}

export interface DiagnosticsServiceOptions {
  files: FileStore;
  sha256: (data: Uint8Array) => Uint8Array;
  /** Stored secrets, hosts and accounts to redact literally. */
  knownValues?: () => Promise<KnownSensitiveValues>;
  snapshot: () => Promise<DiagnosticSnapshot>;
  now?: () => number;
  maxBundleBytes?: number;
}

const SECTION_FILES: Record<DiagnosticSectionId, string> = {
  system: 'system.json',
  capabilities: 'capabilities.json',
  'settings-redacted': 'settings-redacted.json',
  'database-summary': 'database-summary.json',
  'runtime-history': 'runtime-history.json',
  'logs-redacted': 'logs-redacted.ndjson',
};

function hex(bytes: Uint8Array): string {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function jsonBytes(value: unknown): Uint8Array {
  return strToU8(`${JSON.stringify(value, null, 2)}\n`);
}

function sectionBytes(id: DiagnosticSectionId, value: unknown): Uint8Array {
  if (id === 'logs-redacted' && Array.isArray(value)) {
    return strToU8(
      value.map((entry) => JSON.stringify(entry)).join('\n') + (value.length ? '\n' : ''),
    );
  }
  return jsonBytes(value);
}

function uniqueSections(values: readonly DiagnosticSectionId[]): DiagnosticSectionId[] {
  return [...new Set(values)];
}

export class DiagnosticsService {
  private readonly previews = new Map<string, StoredPreview>();
  private readonly artifacts = new Map<string, { bytes: Uint8Array; fileName: string }>();
  private sequence = 0;
  private indexQueue: Promise<unknown> = Promise.resolve();

  constructor(private readonly options: DiagnosticsServiceOptions) {
    // Remove bundles that an earlier session left behind.
    void this.updateIndex((bundles) => bundles).catch(() => undefined);
  }

  async preview(request: DiagnosticsPreviewRequest = {}): Promise<DiagnosticsPreview> {
    const known = (await this.options.knownValues?.()) ?? {};
    const context: RedactionContext = { ...request.redaction, known };
    const collected = await this.collect(request, known);
    const revision = `diagnostics-preview-${this.now()}-${this.sequence++}`;
    const warnings = collected.sections.flatMap((section) => [
      ...(section.error ? [`${section.id}: ${section.error}`] : []),
      ...(section.truncated ? [`${section.id}: section exceeded its byte limit`] : []),
    ]);
    const files: StoredPreview['files'] = new Map();
    const sections = collected.sections.map((section) => {
      const { id, redactionCounts, error, truncated } = section;
      const bytes = section.value === undefined ? undefined : sectionBytes(id, section.value);
      if (bytes) files.set(id, { bytes, counts: redactionCounts });
      return {
        id,
        fileName: SECTION_FILES[id],
        byteLength: bytes?.length ?? 0,
        content: bytes ? strFromU8(bytes) : '',
        redactionCounts,
        ...(error ? { error } : {}),
        truncated,
      };
    });
    const note = request.userNote?.trim();
    const userNote = note ? redactDiagnostics(note, context).value : undefined;
    this.previews.set(revision, { context, files, userNote });
    for (const stale of [...this.previews.keys()].slice(0, -MAX_PREVIEWS))
      this.previews.delete(stale);
    return { revision, sections, warnings, ...(userNote ? { userNote } : {}) };
  }

  async create(request: DiagnosticsCreateRequest): Promise<DiagnosticsArtifact> {
    const stored = this.previews.get(request.previewRevision);
    if (!stored) throw new Error('Diagnostic preview expired; preview the bundle again.');
    const include = uniqueSections(request.include);
    if (include.some((id) => !Object.hasOwn(SECTION_FILES, id)))
      throw new Error('Diagnostic selection does not match the preview.');
    const note = request.userNote?.trim();
    if (note && redactDiagnostics(note, stored.context).value !== stored.userNote)
      throw new Error('The note changed after the preview; preview the bundle again.');
    const timestamp = this.now();
    const root = `mib-beacon-diagnostics-${timestamp}`;
    const contents = new Map<string, Uint8Array>();
    const redactionCounts: Record<string, number> = {};
    for (const [id, file] of stored.files) {
      if (!include.includes(id)) continue;
      contents.set(`${root}/${SECTION_FILES[id]}`, file.bytes);
      for (const [category, count] of Object.entries(file.counts))
        redactionCounts[category] = (redactionCounts[category] ?? 0) + count;
    }
    if (stored.userNote) contents.set(`${root}/user-note.txt`, strToU8(`${stored.userNote}\n`));
    // Fail closed if any stored value survived in user-derived content.
    for (const content of contents.values())
      assertNoKnownValues(strFromU8(content), stored.context);
    const describe = (name: string, bytes: Uint8Array) => ({
      name,
      byteLength: bytes.length,
      sha256: hex(this.options.sha256(bytes)),
    });
    const manifestFiles: DiagnosticsManifest['files'] = [...contents].map(([name, bytes]) =>
      describe(name.slice(root.length + 1), bytes),
    );
    const summary =
      [
        '# MIB Beacon diagnostic bundle',
        '',
        'This bundle was created locally after preview and explicit section selection.',
        'No automatic telemetry or upload is performed.',
        '',
        `Included files: ${manifestFiles.length}`,
      ].join('\n') + '\n';
    contents.set(`${root}/summary.md`, strToU8(summary));
    const manifest: DiagnosticsManifest = {
      schemaVersion: 1,
      generatedAt: timestamp,
      previewRevision: request.previewRevision,
      files: [...manifestFiles, describe('summary.md', strToU8(summary))].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
      redactionCounts,
    };
    contents.set(`${root}/manifest.json`, jsonBytes(manifest));
    const archiveEntries = Object.fromEntries([...contents].sort(([a], [b]) => a.localeCompare(b)));
    // A fixed ZIP timestamp keeps identical previews/creates byte-for-byte
    // reproducible; the bundle's authoritative timestamp is in manifest.json.
    // Use Jan 2 UTC so local time zones cannot shift the DOS year below 1980.
    const bytes = zipSync(archiveEntries, { level: 6, mtime: 315619200000 });
    const maxBytes = this.options.maxBundleBytes ?? 10 * 1024 * 1024;
    if (bytes.length > maxBytes)
      throw new Error(`Diagnostic bundle exceeds the ${maxBytes}-byte limit.`);
    const id = `diagnostics-${timestamp}-${this.sequence++}`;
    const fileName = `${root}.zip`;
    await this.options.files.writeBytes(this.path(fileName), bytes);
    this.artifacts.set(id, { bytes, fileName });
    await this.updateIndex((bundles) => [
      ...bundles.filter((bundle) => bundle.fileName !== fileName),
      { fileName, createdAt: timestamp },
    ]);
    return {
      id,
      fileName,
      byteLength: bytes.length,
      sha256: hex(this.options.sha256(bytes)),
      expiresAt: timestamp + DIAGNOSTICS_RETENTION_MS,
      manifest,
      files: manifest.files.map(({ name, byteLength }) => ({ name, byteLength })),
    };
  }

  readChunk(
    id: string,
    offset: number,
    limit = 256 * 1024,
  ): { base64: string; nextOffset: number; done: boolean } {
    const bytes = this.artifacts.get(id)?.bytes;
    if (!bytes) throw new Error('Diagnostic artifact expired.');
    const start = Math.max(0, Math.trunc(offset));
    const end = Math.min(
      bytes.length,
      start + Math.max(1, Math.min(1024 * 1024, Math.trunc(limit))),
    );
    let binary = '';
    for (let cursor = start; cursor < end; cursor += 0x8000)
      binary += String.fromCharCode(...bytes.slice(cursor, Math.min(end, cursor + 0x8000)));
    return { base64: btoa(binary), nextOffset: end, done: end >= bytes.length };
  }

  /** Forgets the artifact and deletes its file from the engine data directory. */
  async dispose(id: string): Promise<void> {
    const artifact = this.artifacts.get(id);
    if (!artifact) return;
    this.artifacts.delete(id);
    const { fileName } = artifact;
    if ([...this.artifacts.values()].some((other) => other.fileName === fileName)) return;
    await this.options.files.remove(this.path(fileName));
    await this.updateIndex((bundles) => bundles.filter((bundle) => bundle.fileName !== fileName));
  }

  private now(): number {
    return this.options.now?.() ?? Date.now();
  }

  private path(fileName: string): string {
    return this.options.files.join(this.options.files.dataDir(), fileName);
  }

  /** FileStore cannot list directories, so written bundles are tracked in a small index. */
  private updateIndex(change: (bundles: IndexedBundle[]) => IndexedBundle[]): Promise<void> {
    const run = this.indexQueue.then(async () => {
      const { files } = this.options;
      const index = this.path(INDEX_FILE);
      let bundles: IndexedBundle[] = [];
      try {
        if (await files.exists(index))
          bundles = JSON.parse(await files.readText(index)) as IndexedBundle[];
      } catch {
        bundles = [];
      }
      const next = change(bundles);
      const oldest = this.now() - DIAGNOSTICS_RETENTION_MS;
      const kept: IndexedBundle[] = [];
      for (const bundle of next) {
        if (bundle.createdAt > oldest) kept.push(bundle);
        else if (/^mib-beacon-diagnostics-\d+\.zip$/.test(bundle.fileName))
          await files.remove(this.path(bundle.fileName)).catch(() => undefined);
      }
      if (kept.length || bundles.length) await files.writeText(index, JSON.stringify(kept));
    });
    this.indexQueue = run.catch(() => undefined);
    return run;
  }

  private async collect(
    request: DiagnosticsPreviewRequest,
    known: KnownSensitiveValues,
  ): Promise<DiagnosticCollectionResult> {
    const snapshot = await this.options.snapshot();
    return collectDiagnostics(
      { snapshot: { ...snapshot, appSettings: request.appSettings } },
      { timeoutMs: request.timeoutMs, redaction: request.redaction, known },
    );
  }
}
