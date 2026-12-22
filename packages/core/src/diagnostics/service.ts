import { strToU8, zipSync } from 'fflate';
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
import { DIAGNOSTIC_CANARIES } from './canary-fixtures';
import { assertNoCanaries, redactDiagnostics } from './redaction';

interface StoredPreview {
  request: DiagnosticsPreviewRequest;
  value: DiagnosticsPreview;
}

export interface DiagnosticsServiceOptions {
  files: FileStore;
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

function hex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function sha256(bytes: Uint8Array): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('Web Crypto SHA-256 is unavailable');
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return hex(await globalThis.crypto.subtle.digest('SHA-256', buffer));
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
  private readonly artifacts = new Map<string, Uint8Array>();
  private sequence = 0;

  constructor(private readonly options: DiagnosticsServiceOptions) {}

  async preview(request: DiagnosticsPreviewRequest = {}): Promise<DiagnosticsPreview> {
    const collected = await this.collect(request);
    const revision = `diagnostics-preview-${this.options.now?.() ?? Date.now()}-${this.sequence++}`;
    const warnings = collected.sections.flatMap((section) => [
      ...(section.error ? [`${section.id}: ${section.error}`] : []),
      ...(section.truncated ? [`${section.id}: section exceeded its byte limit`] : []),
    ]);
    const value: DiagnosticsPreview = {
      revision,
      sections: collected.sections.map(({ id, byteLength, redactionCounts, error, truncated }) => ({
        id,
        byteLength,
        redactionCounts,
        ...(error ? { error } : {}),
        truncated,
      })),
      warnings,
    };
    this.previews.set(revision, { request, value });
    return value;
  }

  async create(request: DiagnosticsCreateRequest): Promise<DiagnosticsArtifact> {
    const stored = this.previews.get(request.previewRevision);
    if (!stored) throw new Error('Diagnostic preview expired; preview the bundle again.');
    const include = uniqueSections(request.include);
    const available = new Set(stored.value.sections.map(({ id }) => id));
    if (include.some((id) => !available.has(id)))
      throw new Error('Diagnostic selection does not match the preview.');
    const collected = await this.collect(stored.request);
    const sections = collected.sections.filter(
      (section) => include.includes(section.id) && section.value !== undefined,
    );
    const timestamp = this.options.now?.() ?? Date.now();
    const root = `mib-beacon-diagnostics-${timestamp}`;
    const contents = new Map<string, Uint8Array>();
    for (const section of sections)
      contents.set(`${root}/${SECTION_FILES[section.id]}`, sectionBytes(section.id, section.value));
    if (request.userNote?.trim()) {
      const note = JSON.stringify(
        redactDiagnostics(request.userNote.trim(), stored.request.redaction).value,
      ).slice(1, -1);
      contents.set(`${root}/user-note.txt`, strToU8(`${note}\n`));
    }
    const manifestFiles: DiagnosticsManifest['files'] = [];
    const redactionCounts: Record<string, number> = {};
    for (const [name, bytes] of contents) {
      const sectionId = Object.entries(SECTION_FILES).find(([, file]) =>
        name.endsWith(`/${file}`),
      )?.[0];
      if (sectionId) {
        const section = collected.sections.find(({ id }) => id === sectionId);
        for (const [category, count] of Object.entries(section?.redactionCounts ?? {}))
          redactionCounts[category] = (redactionCounts[category] ?? 0) + count;
      }
      manifestFiles.push({
        name: name.slice(root.length + 1),
        byteLength: bytes.length,
        sha256: await sha256(bytes),
      });
    }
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
      files: [
        ...manifestFiles,
        {
          name: 'summary.md',
          byteLength: strToU8(summary).length,
          sha256: await sha256(strToU8(summary)),
        },
      ].sort((a, b) => a.name.localeCompare(b.name)),
      redactionCounts,
    };
    const manifestBytes = jsonBytes(manifest);
    contents.set(`${root}/manifest.json`, manifestBytes);
    const archiveEntries = Object.fromEntries([...contents].sort(([a], [b]) => a.localeCompare(b)));
    // A fixed ZIP timestamp keeps identical previews/creates byte-for-byte
    // reproducible; the bundle's authoritative timestamp is in manifest.json.
    // Use Jan 2 UTC so local time zones cannot shift the DOS year below 1980.
    const bytes = zipSync(archiveEntries, { level: 6, mtime: 315619200000 });
    const maxBytes = this.options.maxBundleBytes ?? 10 * 1024 * 1024;
    if (bytes.length > maxBytes)
      throw new Error(`Diagnostic bundle exceeds the ${maxBytes}-byte limit.`);
    for (const content of contents.values())
      assertNoCanaries(new TextDecoder().decode(content), DIAGNOSTIC_CANARIES);
    const id = `diagnostics-${timestamp}-${this.sequence++}`;
    const fileName = `${root}.zip`;
    await this.options.files.writeBytes(
      this.options.files.join(this.options.files.dataDir(), fileName),
      bytes,
    );
    this.artifacts.set(id, bytes);
    return {
      id,
      fileName,
      byteLength: bytes.length,
      manifest,
      files: manifest.files.map(({ name, byteLength }) => ({ name, byteLength })),
    };
  }

  readChunk(
    id: string,
    offset: number,
    limit = 256 * 1024,
  ): { base64: string; nextOffset: number; done: boolean } {
    const bytes = this.artifacts.get(id);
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

  dispose(id: string): void {
    this.artifacts.delete(id);
  }

  private async collect(request: DiagnosticsPreviewRequest): Promise<DiagnosticCollectionResult> {
    return collectDiagnostics(
      { snapshot: await this.options.snapshot() },
      { timeoutMs: request.timeoutMs, redaction: request.redaction },
    );
  }
}
