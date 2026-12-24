import type { StorageAdapter } from '@mibbeacon/transport';

export const MIN_REVISION_RETENTION = 5;
export const MAX_REVISION_RETENTION = 30;

export type MibWorkspaceSource = 'catalog-clone' | 'upload' | 'blank';

export type MibWorkspaceRevisionOperation = 'create' | 'clone' | 'autosave' | 'undo' | 'restore';

export type MibWorkspaceMetadata = Record<string, unknown>;

export interface MibWorkspaceDocument {
  id: string;
  moduleName?: string;
  title: string;
  source: MibWorkspaceSource;
  baseModuleHash?: string;
  confirmedRevision: number;
  draftRevision: number;
  dirty: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface MibWorkspaceRevision {
  documentId: string;
  revision: number;
  /** The exact UTF-8 text supplied by the user, without line-ending normalization. */
  text: string;
  /** Alias useful to callers that name the persisted field explicitly. */
  textUtf8: string;
  sha256: string;
  origin: MibWorkspaceMetadata;
  parse: MibWorkspaceMetadata;
  operation: MibWorkspaceRevisionOperation;
  createdAt: number;
}

export interface MibWorkspaceCreateInput {
  title: string;
  source: MibWorkspaceSource;
  moduleName?: string;
  text?: string;
  content?: string;
  baseModuleHash?: string;
  /** Metadata such as the upload name; never used as a filesystem path. */
  origin?: MibWorkspaceMetadata;
  originMetadata?: MibWorkspaceMetadata;
  parse?: MibWorkspaceMetadata;
  parseMetadata?: MibWorkspaceMetadata;
}

export interface MibWorkspaceCloneInput {
  title?: string;
  moduleName?: string;
  text?: string;
  content?: string;
  baseModuleHash?: string;
  origin?: MibWorkspaceMetadata;
  originMetadata?: MibWorkspaceMetadata;
  parse?: MibWorkspaceMetadata;
  parseMetadata?: MibWorkspaceMetadata;
  /** Clone an existing workspace document when no source text is supplied. */
  documentId?: string;
}

export interface MibWorkspaceDraftInput {
  text?: string;
  content?: string;
  expectedDraftRevision?: number;
  /** Accepted as a convenient spelling for the CAS token. */
  draftRevision?: number;
  origin?: MibWorkspaceMetadata;
  originMetadata?: MibWorkspaceMetadata;
  parse?: MibWorkspaceMetadata;
  parseMetadata?: MibWorkspaceMetadata;
  /** Server revisions to keep for this document, between 5 and 30. */
  revisionRetention?: number;
}

export interface MibWorkspaceRestoreInput {
  revision: number;
  expectedDraftRevision: number;
  origin?: MibWorkspaceMetadata;
  originMetadata?: MibWorkspaceMetadata;
  parse?: MibWorkspaceMetadata;
  parseMetadata?: MibWorkspaceMetadata;
}

export interface MibWorkspaceRecovery {
  document: MibWorkspaceDocument;
  draft: MibWorkspaceRevision | null;
}

interface WorkspaceDocumentRow {
  id: string;
  module_name: string | null;
  title: string;
  source: MibWorkspaceSource;
  base_module_hash: string | null;
  confirmed_revision: number;
  draft_revision: number;
  dirty: number;
  created_at: number;
  updated_at: number;
}

interface WorkspaceRevisionRow {
  document_id: string;
  revision: number;
  text_utf8: string;
  sha256: string;
  origin_json: string;
  parse_json: string;
  operation: MibWorkspaceRevisionOperation;
  created_at: number;
}

type SaveDraftOptions = Omit<
  MibWorkspaceDraftInput,
  'text' | 'content' | 'expectedDraftRevision' | 'draftRevision'
>;
type ExpectedRevision =
  number | Pick<MibWorkspaceDraftInput, 'expectedDraftRevision' | 'draftRevision'>;
type RevisionToInsert = Omit<MibWorkspaceRevision, 'textUtf8'>;

export class MibWorkspaceRevisionConflictError extends Error {
  readonly code = 'WORKSPACE_REVISION_CONFLICT' as const;
  readonly current: MibWorkspaceDocument;
  readonly currentDraftRevision: number;

  constructor(current: MibWorkspaceDocument) {
    super(
      `MIB workspace document ${current.id} changed from the expected draft revision; current revision is ${current.draftRevision}.`,
    );
    this.name = 'MibWorkspaceRevisionConflictError';
    this.current = current;
    this.currentDraftRevision = current.draftRevision;
  }
}

export class MibWorkspaceStore {
  private readonly makeId: (prefix: string) => string;

  constructor(
    private readonly db: StorageAdapter,
    private readonly now: () => number = Date.now,
    makeId?: (prefix: string) => string,
  ) {
    let sequence = 0;
    this.makeId =
      makeId ??
      ((prefix) => {
        sequence += 1;
        const random = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
        return `${prefix}-${Date.now().toString(36)}-${sequence.toString(36)}-${random}`;
      });
  }

  list(): MibWorkspaceDocument[] {
    return this.db
      .all<WorkspaceDocumentRow>(
        'SELECT * FROM mib_workspace_documents ORDER BY updated_at DESC, id DESC',
      )
      .map(documentFromRow);
  }

  get(id: string): MibWorkspaceDocument | null {
    const row = this.db.get<WorkspaceDocumentRow>(
      'SELECT * FROM mib_workspace_documents WHERE id = ?',
      [id],
    );
    return row ? documentFromRow(row) : null;
  }

  getRevision(documentId: string, revision: number): MibWorkspaceRevision | null {
    const row = this.db.get<WorkspaceRevisionRow>(
      `SELECT * FROM mib_workspace_revisions
       WHERE document_id = ? AND revision = ?`,
      [documentId, revision],
    );
    return row ? revisionFromRow(row) : null;
  }

  getDraft(documentId: string): MibWorkspaceRevision | null {
    const document = this.get(documentId);
    return document ? this.getRevision(documentId, document.draftRevision) : null;
  }

  getConfirmed(documentId: string): MibWorkspaceRevision | null {
    const document = this.get(documentId);
    return document && document.confirmedRevision > 0
      ? this.getRevision(documentId, document.confirmedRevision)
      : null;
  }

  history(documentId: string): MibWorkspaceRevision[] {
    return this.db
      .all<WorkspaceRevisionRow>(
        `SELECT * FROM mib_workspace_revisions
         WHERE document_id = ? ORDER BY revision ASC`,
        [documentId],
      )
      .map(revisionFromRow);
  }

  revisions(documentId: string): MibWorkspaceRevision[] {
    return this.history(documentId);
  }

  create(input: MibWorkspaceCreateInput): MibWorkspaceDocument {
    return this.createDocument(input, 'create');
  }

  clone(
    documentId: string,
    overrides?: Omit<MibWorkspaceCloneInput, 'documentId'>,
  ): MibWorkspaceDocument;
  clone(input: MibWorkspaceCloneInput): MibWorkspaceDocument;
  clone(
    documentOrInput: string | MibWorkspaceCloneInput,
    overrides: Omit<MibWorkspaceCloneInput, 'documentId'> = {},
  ): MibWorkspaceDocument {
    const input =
      typeof documentOrInput === 'string'
        ? { ...overrides, documentId: documentOrInput }
        : documentOrInput;
    const sourceDocument = input.documentId ? this.requireDocument(input.documentId) : undefined;
    const sourceRevision = sourceDocument ? this.getDraft(input.documentId!) : undefined;
    const text = input.text ?? input.content ?? sourceRevision?.text;
    if (text === undefined) {
      throw new Error('A catalog clone requires source text or an existing workspace document.');
    }
    const sourceMetadata = sourceRevision?.origin ?? {};
    const parseMetadata = input.parse ?? input.parseMetadata ?? sourceRevision?.parse;
    const origin = {
      ...sourceMetadata,
      ...(input.origin ?? input.originMetadata ?? {}),
      ...(input.documentId ? { clonedFrom: input.documentId } : {}),
    };
    return this.createDocument(
      {
        title: input.title ?? (sourceDocument ? `Copy of ${sourceDocument.title}` : 'MIB clone'),
        source: 'catalog-clone',
        moduleName: input.moduleName ?? sourceDocument?.moduleName,
        text,
        baseModuleHash: input.baseModuleHash ?? sourceDocument?.baseModuleHash,
        origin,
        parse: parseMetadata,
      },
      'clone',
    );
  }

  saveDraft(
    documentId: string,
    text: string,
    expectedRevision: ExpectedRevision,
    options?: SaveDraftOptions,
  ): MibWorkspaceDocument;
  saveDraft(documentId: string, input: MibWorkspaceDraftInput): MibWorkspaceDocument;
  saveDraft(
    documentId: string,
    draftOrText: string | MibWorkspaceDraftInput,
    expectedRevision?: ExpectedRevision,
    options: SaveDraftOptions = {},
  ): MibWorkspaceDocument {
    const input: MibWorkspaceDraftInput =
      typeof draftOrText === 'string'
        ? {
            ...options,
            text: draftOrText,
            expectedDraftRevision:
              typeof expectedRevision === 'number'
                ? expectedRevision
                : (expectedRevision?.expectedDraftRevision ?? expectedRevision?.draftRevision),
          }
        : draftOrText;
    const text = input.text ?? input.content;
    if (typeof text !== 'string') throw new Error('MIB workspace draft text is required.');
    const expected = requireExpectedDraftRevision(
      input.expectedDraftRevision ?? input.draftRevision,
    );
    return this.appendDraft(documentId, text, expected, 'autosave', input);
  }

  autosaveDraft(
    documentId: string,
    text: string,
    expectedRevision: ExpectedRevision,
    options?: SaveDraftOptions,
  ): MibWorkspaceDocument;
  autosaveDraft(documentId: string, input: MibWorkspaceDraftInput): MibWorkspaceDocument;
  autosaveDraft(
    documentId: string,
    draftOrText: string | MibWorkspaceDraftInput,
    expectedRevision?: ExpectedRevision,
    options: SaveDraftOptions = {},
  ): MibWorkspaceDocument {
    return typeof draftOrText === 'string'
      ? this.saveDraft(documentId, draftOrText, expectedRevision!, options)
      : this.saveDraft(documentId, draftOrText);
  }

  undo(documentId: string, expectedDraftRevision: number): MibWorkspaceDocument {
    const expected = requireExpectedDraftRevision(expectedDraftRevision);
    const document = this.requireDocument(documentId);
    const previous = this.getRevision(documentId, document.draftRevision - 1);
    if (!previous)
      throw new Error(`Workspace document ${documentId} has no previous revision to undo.`);
    return this.appendDraft(documentId, previous.text, expected, 'undo', {
      origin: previous.origin,
      parse: previous.parse,
    });
  }

  restore(
    documentId: string,
    revision: number,
    expectedDraftRevision: number,
  ): MibWorkspaceDocument;
  restore(documentId: string, input: MibWorkspaceRestoreInput): MibWorkspaceDocument;
  restore(
    documentId: string,
    revisionOrInput: number | MibWorkspaceRestoreInput,
    expectedDraftRevision?: number,
  ): MibWorkspaceDocument {
    const input: MibWorkspaceRestoreInput =
      typeof revisionOrInput === 'number'
        ? { revision: revisionOrInput, expectedDraftRevision: expectedDraftRevision! }
        : revisionOrInput;
    const target = this.getRevision(documentId, input.revision);
    if (!target) throw new Error(`Workspace revision ${input.revision} does not exist.`);
    const expected = requireExpectedDraftRevision(input.expectedDraftRevision);
    return this.appendDraft(documentId, target.text, expected, 'restore', {
      origin: input.origin ?? input.originMetadata ?? target.origin,
      parse: input.parse ?? input.parseMetadata ?? target.parse,
    });
  }

  restoreRevision(
    documentId: string,
    revision: number,
    expectedDraftRevision: number,
  ): MibWorkspaceDocument {
    return this.restore(documentId, revision, expectedDraftRevision);
  }

  delete(documentId: string): void {
    this.db.transaction(() => {
      // Delete explicitly as well as relying on ON DELETE CASCADE. This keeps
      // the invariant true for StorageAdapter implementations that do not
      // enable SQLite foreign keys by default.
      this.db.run('DELETE FROM mib_workspace_revisions WHERE document_id = ?', [documentId]);
      this.db.run('DELETE FROM mib_workspace_documents WHERE id = ?', [documentId]);
    });
  }

  recover(): MibWorkspaceRecovery[];
  recover(documentId: string): MibWorkspaceRecovery | null;
  recover(documentId?: string): MibWorkspaceRecovery[] | MibWorkspaceRecovery | null {
    if (documentId !== undefined) {
      const document = this.get(documentId);
      return document ? { document, draft: this.getDraft(documentId) } : null;
    }
    return this.list().map((document) => ({
      document,
      draft: this.getRevision(document.id, document.draftRevision),
    }));
  }

  recoverDraft(documentId: string): MibWorkspaceRevision | null {
    return this.getDraft(documentId);
  }

  /** Mark the current draft as confirmed only after external activation succeeds. */
  confirm(
    documentId: string,
    expectedDraftRevision: number,
    baseModuleHash?: string,
  ): MibWorkspaceDocument {
    const current = this.requireDocument(documentId);
    if (current.draftRevision !== expectedDraftRevision) {
      throw new MibWorkspaceRevisionConflictError(current);
    }
    const updatedAt = this.now();
    const result = this.db.run(
      `UPDATE mib_workspace_documents
       SET confirmed_revision = draft_revision, dirty = 0, base_module_hash = ?, updated_at = ?
       WHERE id = ? AND draft_revision = ?`,
      [
        baseModuleHash ?? current.baseModuleHash ?? null,
        updatedAt,
        documentId,
        expectedDraftRevision,
      ],
    );
    if (result.changes !== 1)
      throw new MibWorkspaceRevisionConflictError(this.requireDocument(documentId));
    return this.get(documentId)!;
  }

  /**
   * Record that `revision` is what the catalog now runs. Unlike `confirm`, this
   * accepts a draft that moved on while the activation was being persisted.
   */
  confirmActivation(
    documentId: string,
    revision: number,
    baseModuleHash: string,
  ): MibWorkspaceDocument {
    const activated = this.getRevision(documentId, revision);
    if (!activated) throw new Error(`Workspace revision ${revision} does not exist.`);
    const draft = this.getDraft(documentId);
    this.db.run(
      `UPDATE mib_workspace_documents
       SET confirmed_revision = ?, dirty = ?, base_module_hash = ?, updated_at = ?
       WHERE id = ?`,
      [
        revision,
        draft?.sha256 === activated.sha256 ? 0 : 1,
        baseModuleHash,
        this.now(),
        documentId,
      ],
    );
    return this.requireDocument(documentId);
  }

  private createDocument(
    input: MibWorkspaceCreateInput,
    operation: Extract<MibWorkspaceRevisionOperation, 'create' | 'clone'>,
  ): MibWorkspaceDocument {
    const title = requireTitle(input.title);
    const source = requireSource(input.source);
    const text = input.text ?? input.content ?? '';
    if (typeof text !== 'string') throw new Error('MIB workspace text must be a string.');
    const moduleName = normalizeOptional(input.moduleName);
    const origin = withSource(input.origin ?? input.originMetadata, source);
    const parse = input.parse ?? input.parseMetadata ?? { state: 'unknown' };
    const timestamp = this.now();
    const id = this.makeId('workspace');
    const hash = sha256Utf8(text);
    const document: MibWorkspaceDocument = {
      id,
      ...(moduleName ? { moduleName } : {}),
      title,
      source,
      ...(input.baseModuleHash ? { baseModuleHash: input.baseModuleHash } : {}),
      confirmedRevision: 0,
      draftRevision: 1,
      dirty: true,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.db.transaction(() => {
      this.db.run(
        `INSERT INTO mib_workspace_documents
         (id, module_name, title, source, base_module_hash, confirmed_revision,
          draft_revision, dirty, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          document.id,
          document.moduleName ?? null,
          document.title,
          document.source,
          document.baseModuleHash ?? null,
          document.confirmedRevision,
          document.draftRevision,
          document.dirty ? 1 : 0,
          document.createdAt,
          document.updatedAt,
        ],
      );
      this.insertRevision({
        documentId: id,
        revision: 1,
        text,
        sha256: hash,
        origin,
        parse,
        operation,
        createdAt: timestamp,
      });
    });
    return document;
  }

  private appendDraft(
    documentId: string,
    text: string,
    expected: number,
    operation: Extract<MibWorkspaceRevisionOperation, 'autosave' | 'undo' | 'restore'>,
    metadata: MibWorkspaceDraftInput,
  ): MibWorkspaceDocument {
    const current = this.requireDocument(documentId);
    if (current.draftRevision !== expected) throw new MibWorkspaceRevisionConflictError(current);
    const timestamp = this.now();
    const nextRevision = current.draftRevision + 1;
    const previous = this.getRevision(documentId, current.draftRevision);
    const origin = metadata.origin ??
      metadata.originMetadata ??
      previous?.origin ?? { source: current.source };
    const parse = metadata.parse ??
      metadata.parseMetadata ??
      previous?.parse ?? { state: 'unknown' };
    const hash = sha256Utf8(text);
    // Returning to the activated text leaves nothing pending.
    const dirty =
      current.confirmedRevision === 0 ||
      this.getRevision(documentId, current.confirmedRevision)?.sha256 !== hash;
    let result = current;
    this.db.transaction(() => {
      const update = this.db.run(
        `UPDATE mib_workspace_documents
         SET draft_revision = ?, dirty = ?, updated_at = ?
         WHERE id = ? AND draft_revision = ?`,
        [nextRevision, dirty ? 1 : 0, timestamp, documentId, expected],
      );
      if (update.changes !== 1) {
        const latest = this.requireDocument(documentId);
        throw new MibWorkspaceRevisionConflictError(latest);
      }
      this.insertRevision({
        documentId,
        revision: nextRevision,
        text,
        sha256: hash,
        origin,
        parse,
        operation,
        createdAt: timestamp,
      });
      this.prune(documentId, metadata.revisionRetention);
      result = {
        ...current,
        draftRevision: nextRevision,
        dirty,
        updatedAt: timestamp,
      };
    });
    return result;
  }

  private insertRevision(revision: RevisionToInsert): void {
    this.db.run(
      `INSERT INTO mib_workspace_revisions
       (document_id, revision, text_utf8, sha256, origin_json, parse_json, operation, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        revision.documentId,
        revision.revision,
        revision.text,
        revision.sha256,
        serializeMetadata(revision.origin, 'origin'),
        serializeMetadata(revision.parse, 'parse'),
        revision.operation,
        revision.createdAt,
      ],
    );
  }

  private prune(documentId: string, retention = MAX_REVISION_RETENTION): void {
    const keep = Number.isFinite(retention)
      ? Math.min(MAX_REVISION_RETENTION, Math.max(MIN_REVISION_RETENTION, Math.trunc(retention)))
      : MAX_REVISION_RETENTION;
    this.db.run(
      `DELETE FROM mib_workspace_revisions
       WHERE document_id = ?
         AND revision NOT IN (
           SELECT revision FROM mib_workspace_revisions
           WHERE document_id = ? ORDER BY revision DESC LIMIT ?
         )
         AND revision <> COALESCE(
           (SELECT confirmed_revision FROM mib_workspace_documents WHERE id = ?),
           0
         )`,
      [documentId, documentId, keep, documentId],
    );
  }

  private requireDocument(id: string): MibWorkspaceDocument {
    const document = this.get(id);
    if (!document) throw new Error(`Workspace document ${id} does not exist.`);
    return document;
  }
}

function documentFromRow(row: WorkspaceDocumentRow): MibWorkspaceDocument {
  return {
    id: row.id,
    ...(row.module_name === null ? {} : { moduleName: row.module_name }),
    title: row.title,
    source: row.source,
    ...(row.base_module_hash === null ? {} : { baseModuleHash: row.base_module_hash }),
    confirmedRevision: row.confirmed_revision,
    draftRevision: row.draft_revision,
    dirty: row.dirty === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function revisionFromRow(row: WorkspaceRevisionRow): MibWorkspaceRevision {
  return {
    documentId: row.document_id,
    revision: row.revision,
    text: row.text_utf8,
    textUtf8: row.text_utf8,
    sha256: row.sha256,
    origin: parseMetadata(row.origin_json, 'origin'),
    parse: parseMetadata(row.parse_json, 'parse'),
    operation: row.operation,
    createdAt: row.created_at,
  };
}

function requireTitle(title: string): string {
  if (typeof title !== 'string' || !title.trim())
    throw new Error('MIB workspace title is required.');
  return title.trim();
}

function requireSource(source: MibWorkspaceSource): MibWorkspaceSource {
  if (source !== 'catalog-clone' && source !== 'upload' && source !== 'blank') {
    throw new Error(`Unsupported MIB workspace source: ${String(source)}.`);
  }
  return source;
}

function normalizeOptional(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const normalized = value.trim();
  return normalized || undefined;
}

function withSource(
  metadata: MibWorkspaceMetadata | undefined,
  source: MibWorkspaceSource,
): MibWorkspaceMetadata {
  return { ...(metadata ?? {}), source };
}

function requireExpectedDraftRevision(value: number | undefined): number {
  if (value === undefined || !Number.isInteger(value) || value < 0) {
    throw new Error('A valid expected draftRevision is required for every workspace draft write.');
  }
  return value;
}

function serializeMetadata(value: MibWorkspaceMetadata, field: string): string {
  try {
    const serialized = JSON.stringify(value);
    if (serialized === undefined) throw new Error('value is not JSON-serializable');
    return serialized;
  } catch (cause) {
    throw new Error(`MIB workspace ${field} metadata must be JSON-serializable.`, { cause });
  }
}

function parseMetadata(serialized: string, field: string): MibWorkspaceMetadata {
  try {
    const value = JSON.parse(serialized) as unknown;
    if (!value || typeof value !== 'object' || Array.isArray(value))
      throw new Error('expected an object');
    return value as MibWorkspaceMetadata;
  } catch (cause) {
    throw new Error(`Stored MIB workspace ${field} metadata is invalid.`, { cause });
  }
}

/** Synchronous, platform-neutral SHA-256 over the exact UTF-8 source text. */
export function sha256Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const bitLength = bytes.length * 8;
  const paddedLength = ((bytes.length + 9 + 63) >> 6) << 6;
  const padded = new Uint8Array(paddedLength);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bitLength / 0x100000000));
  view.setUint32(padded.length - 4, bitLength >>> 0);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const k = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];

  for (let offset = 0; offset < padded.length; offset += 64) {
    const words = new Uint32Array(64);
    for (let index = 0; index < 16; index += 1) words[index] = view.getUint32(offset + index * 4);
    for (let index = 16; index < 64; index += 1) {
      const value = words[index - 15]!;
      const s0 = rotateRight(value, 7) ^ rotateRight(value, 18) ^ (value >>> 3);
      const previous = words[index - 2]!;
      const s1 = rotateRight(previous, 17) ^ rotateRight(previous, 19) ^ (previous >>> 10);
      words[index] = (words[index - 16]! + s0 + words[index - 7]! + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;
    for (let index = 0; index < 64; index += 1) {
      const s1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
      const choose = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + choose + k[index]! + words[index]!) >>> 0;
      const s0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + majority) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((value) => value.toString(16).padStart(8, '0'))
    .join('');
}

function rotateRight(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}
