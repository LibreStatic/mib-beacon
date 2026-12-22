import { strToU8, zipSync } from 'fflate';
import type { StorageAdapter, Transport } from '@mibbeacon/transport';
import type {
  MonitoringExportArtifact,
  MonitoringExportPreview,
  MonitoringExportRecord,
  MonitoringExportRenderRequest,
  MonitoringExportSaveInput,
} from '../api/engine-api';
import {
  buildMonitoringExportModel,
  type MonitoringExportDraft,
  type MonitoringExportModel,
  type MonitoringExportValidation,
} from '../exports/monitoring-model';
import { redactDiagnostics } from '../diagnostics/redaction';
import { renderPrometheusGenerator } from '../exports/prometheus';
import { renderZabbixTemplate } from '../exports/zabbix';

interface MonitoringExportRow {
  id: string;
  name: string;
  revision: number;
  format: MonitoringExportRecord['format'];
  version: MonitoringExportRecord['version'];
  draft_json: string;
  validation_json: string;
  created_at: number;
  updated_at: number;
}

interface StoredArtifact {
  bytes: Uint8Array;
  path: string;
}

const SECRET_KEY = /(community|password|secret|token|credential|authkey|privkey|privatekey)/i;
const SECRET_ASSIGNMENT =
  /\b(?:community|password|secret|token|credential|authKey|privKey)\b\s*[:=]\s*["']?(?!\$\{[^}]+\}|\{\$[^}]+\}|<SET_IN_ZABBIX>)[^\s,"'}]+/i;
const AUTHENTICATED_URL = /https?:\/\/[^\s/@:]+(?::[^\s/@]*)?@/i;

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function conflict(messageText: string): Error & { code: string } {
  const error = new Error(messageText) as Error & { code: string };
  error.code = 'MONITORING_EXPORT_REVISION_CONFLICT';
  return error;
}

function parseJson<T>(source: string, field: string): T {
  try {
    return JSON.parse(source) as T;
  } catch (error) {
    throw new Error(`Stored monitoring export ${field} is invalid: ${message(error)}`);
  }
}

function record(row: MonitoringExportRow): MonitoringExportRecord {
  return {
    id: row.id,
    name: row.name,
    revision: row.revision,
    format: row.format,
    version: row.version,
    draft: parseJson<MonitoringExportDraft>(row.draft_json, 'draft'),
    validation: parseJson<MonitoringExportValidation>(row.validation_json, 'validation'),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Loaded MIB metadata is published text; only what the user typed can name a deployment. */
const MIB_METADATA = /^draft\.selectedNodes\[\d+\]\.node\./;
const OID_VALUE = /\.(?:oid|source|target)$|^draft\.walkRoots\[\d+\]$/;

/** IPv4, IPv6, MAC addresses and qualified host names, using the diagnostics patterns. */
function namesNetworkTarget(value: string): boolean {
  return redactDiagnostics(value).counts.network > 0;
}

function assertSafeValue(value: unknown, path = 'draft'): void {
  if (typeof value === 'string') {
    if (
      SECRET_ASSIGNMENT.test(value) ||
      AUTHENTICATED_URL.test(value) ||
      (!MIB_METADATA.test(path) && !OID_VALUE.test(path) && namesNetworkTarget(value))
    ) {
      throw new Error(`Monitoring export contains deployment-sensitive value at ${path}.`);
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertSafeValue(item, `${path}[${index}]`));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (
        SECRET_KEY.test(key) &&
        typeof child === 'string' &&
        !/^\$\{[^}]+\}$|^\{\$[^}]+\}$|^<SET_IN_ZABBIX>$/.test(child)
      ) {
        throw new Error(`Monitoring export contains credential field at ${path}.${key}.`);
      }
      assertSafeValue(child, `${path}.${key}`);
    }
  }
}

function assertSafeRenderedText(value: string, path: string): void {
  if (SECRET_ASSIGNMENT.test(value) || AUTHENTICATED_URL.test(value)) {
    throw new Error(`Monitoring export contains deployment-sensitive value at ${path}.`);
  }
}

function base64(bytes: Uint8Array): string {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.slice(offset, offset + 0x8000));
  }
  return btoa(binary);
}

function renderFiles(model: MonitoringExportModel): { name: string; content: string }[] {
  if (model.format === 'zabbix')
    return [{ name: 'template.yaml', content: renderZabbixTemplate(model).yaml }];
  const rendered = renderPrometheusGenerator(model);
  return [
    { name: 'generator.yml', content: rendered.yaml },
    { name: 'README.md', content: rendered.readme },
  ];
}

export class MonitoringExportStore {
  private readonly artifacts = new Map<string, StoredArtifact>();

  constructor(
    private readonly db: StorageAdapter,
    private readonly transport: Transport,
    private readonly now: () => number = Date.now,
  ) {}

  list(): MonitoringExportRecord[] {
    return this.db
      .all<MonitoringExportRow>(
        'SELECT * FROM monitoring_exports ORDER BY updated_at DESC, id DESC',
      )
      .map(record);
  }

  get(id: string): MonitoringExportRecord | null {
    const row = this.db.get<MonitoringExportRow>('SELECT * FROM monitoring_exports WHERE id = ?', [
      id,
    ]);
    return row ? record(row) : null;
  }

  save(input: MonitoringExportSaveInput): MonitoringExportRecord {
    const serialized = JSON.stringify(input.draft);
    if (!serialized) throw new Error('Monitoring export draft must be JSON-serializable.');
    assertSafeValue(input.draft);
    const built = buildMonitoringExportModel(input.draft);
    if (built.validation.errors.length) throw new Error(built.validation.errors.join(' '));
    const timestamp = this.now();
    const existing = input.id
      ? this.db.get<MonitoringExportRow>('SELECT * FROM monitoring_exports WHERE id = ?', [
          input.id,
        ])
      : undefined;
    if (
      existing &&
      input.expectedRevision !== undefined &&
      existing.revision !== input.expectedRevision
    ) {
      throw conflict(
        `Monitoring export changed from revision ${input.expectedRevision} to ${existing.revision}.`,
      );
    }
    if (
      !existing &&
      input.id &&
      input.expectedRevision !== undefined &&
      input.expectedRevision !== 0
    ) {
      throw conflict('Monitoring export no longer exists.');
    }
    const id = existing?.id ?? input.id ?? this.id();
    const revision = (existing?.revision ?? 0) + 1;
    const validation = built.validation;
    this.db.run(
      `INSERT INTO monitoring_exports
       (id, name, revision, format, version, draft_json, validation_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         revision = excluded.revision,
         format = excluded.format,
         version = excluded.version,
         draft_json = excluded.draft_json,
         validation_json = excluded.validation_json,
         updated_at = excluded.updated_at`,
      [
        id,
        input.draft.name.trim(),
        revision,
        input.draft.format,
        input.draft.version,
        serialized,
        JSON.stringify(validation),
        existing?.created_at ?? timestamp,
        timestamp,
      ],
    );
    return this.get(id)!;
  }

  remove(id: string): void {
    this.db.run('DELETE FROM monitoring_exports WHERE id = ?', [id]);
  }

  validate(draft: MonitoringExportDraft): MonitoringExportValidation {
    return buildMonitoringExportModel(draft).validation;
  }

  preview(draft: MonitoringExportDraft): MonitoringExportPreview {
    assertSafeValue(draft);
    const built = buildMonitoringExportModel(draft);
    const files = built.model ? renderFiles(built.model) : [];
    for (const file of files) assertSafeRenderedText(file.content, file.name);
    return {
      validation: built.validation,
      files,
    };
  }

  async render(request: MonitoringExportRenderRequest): Promise<MonitoringExportArtifact> {
    const stored = this.get(request.id);
    if (!stored) throw new Error('Monitoring export not found.');
    if (stored.revision !== request.revision) {
      throw conflict(`Render requires latest confirmed revision ${stored.revision}.`);
    }
    if (!request.acknowledgeWarnings && stored.validation.warnings.length) {
      throw new Error('Render requires explicit acknowledgement of export warnings.');
    }
    const built = buildMonitoringExportModel(stored.draft);
    if (!built.model || built.validation.errors.length) {
      throw new Error(built.validation.errors.join(' ') || 'Monitoring export draft is invalid.');
    }
    const files = renderFiles(built.model);
    for (const file of files) assertSafeRenderedText(file.content, file.name);
    const artifactId = this.id('artifact');
    const root = `mib-beacon-monitoring-export-${artifactId}`;
    const archiveEntries = Object.fromEntries(
      files.map((file) => [`${root}/${file.name}`, strToU8(file.content)]),
    );
    const bytes = zipSync(archiveEntries, { level: 6 });
    const fileName = `${root}.zip`;
    const directory = this.transport.files.join(
      this.transport.files.dataDir(),
      'monitoring-exports',
    );
    const path = this.transport.files.join(directory, fileName);
    await this.transport.files.ensureDir(directory);
    await this.transport.files.writeBytes(path, bytes);
    this.artifacts.set(artifactId, { bytes, path });
    return {
      id: artifactId,
      fileName,
      byteLength: bytes.length,
      revision: stored.revision,
      files: files.map((file) => ({ name: file.name, byteLength: strToU8(file.content).length })),
    };
  }

  readChunk(
    id: string,
    offset: number,
    limit = 256 * 1024,
  ): { base64: string; nextOffset: number; done: boolean } {
    const artifact = this.artifacts.get(id);
    if (!artifact) throw new Error('Monitoring export artifact expired.');
    const start = Math.max(0, Math.trunc(offset));
    const end = Math.min(
      artifact.bytes.length,
      start + Math.max(1, Math.min(1024 * 1024, Math.trunc(limit))),
    );
    return {
      base64: base64(artifact.bytes.slice(start, end)),
      nextOffset: end,
      done: end >= artifact.bytes.length,
    };
  }

  async dispose(id: string): Promise<void> {
    const artifact = this.artifacts.get(id);
    if (!artifact) return;
    this.artifacts.delete(id);
    await this.transport.files.remove(artifact.path);
  }

  private id(prefix = 'export'): string {
    return `${prefix}-${[...this.transport.crypto.randomBytes(12)]
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('')}`;
  }
}
