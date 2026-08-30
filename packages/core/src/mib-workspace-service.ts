import { diffMibSources, previewMibSource } from '@mibbeacon/smi';
import type {
  MibSemanticDiff,
  MibSemanticPreview,
  MibStore,
  ParseDiagnostic,
} from '@mibbeacon/smi';
import type {
  MibWorkspaceDocument,
  MibWorkspaceDraftInput,
  MibWorkspaceRevision,
  MibWorkspaceStore,
} from './db/mib-workspace-store';

export interface MibWorkspacePreviewResult {
  document: MibWorkspaceDocument;
  revision: MibWorkspaceRevision;
  state: 'success' | 'error';
  preview: MibSemanticPreview;
  diagnostics: ParseDiagnostic[];
  diff?: MibSemanticDiff;
  lastSuccessfulPreview?: MibSemanticPreview;
  activationToken?: string;
}

export interface MibWorkspaceExport {
  fileName: string;
  revision: number;
  text: string;
  byteLength: number;
}

export interface MibWorkspaceServiceOptions {
  activeStore?: MibStore;
  persistCatalog?: (candidate: MibStore) => Promise<void>;
  makeToken?: () => string;
}

/** Coordinates persisted drafts with isolated SMI previews; it never activates a draft. */
export class MibWorkspaceService {
  private readonly successfulPreviews = new Map<string, MibSemanticPreview>();
  private readonly activationTokens = new Map<string, string>();
  private readonly options: MibWorkspaceServiceOptions;

  constructor(
    private readonly store: MibWorkspaceStore,
    options: MibWorkspaceServiceOptions = {},
  ) {
    this.options = options;
  }

  list(): MibWorkspaceDocument[] {
    return this.store.list();
  }

  getRecord(documentId: string): {
    document: MibWorkspaceDocument;
    draft: MibWorkspaceRevision | null;
  } | null {
    const document = this.store.get(documentId);
    return document ? { document, draft: this.store.getDraft(documentId) } : null;
  }

  create(input: Parameters<MibWorkspaceStore['create']>[0]): MibWorkspaceDocument {
    return this.store.create(input);
  }

  clone(input: Parameters<MibWorkspaceStore['clone']>[0]): MibWorkspaceDocument {
    return this.store.clone(input as never);
  }

  saveDraft(documentId: string, input: MibWorkspaceDraftInput): MibWorkspaceDocument {
    return this.store.saveDraft(documentId, input);
  }

  get(documentId: string): { document: MibWorkspaceDocument; revision: MibWorkspaceRevision } {
    const document = this.store.get(documentId);
    if (!document) throw new Error(`Workspace document ${documentId} does not exist.`);
    const revision = this.store.getDraft(documentId);
    if (!revision) throw new Error(`Workspace document ${documentId} has no draft revision.`);
    return { document, revision };
  }

  preview(documentId: string, beforeText?: string): MibWorkspacePreviewResult {
    const { document, revision } = this.get(documentId);
    const preview = previewMibSource(revision.text, `${document.id}-r${revision.revision}.mib`);
    const previous = this.successfulPreviews.get(documentId);
    if (preview.valid) this.successfulPreviews.set(documentId, preview);
    const lastSuccessfulPreview = preview.valid ? preview : previous;
    const activationToken = preview.valid ? this.activationToken(documentId, revision) : undefined;
    const result = {
      document,
      revision,
      state: preview.valid ? ('success' as const) : ('error' as const),
      preview,
      diagnostics: preview.diagnostics,
      ...(lastSuccessfulPreview ? { lastSuccessfulPreview } : {}),
      ...(activationToken ? { activationToken } : {}),
    };
    if (beforeText === undefined || !preview.valid) return result;
    const diff = diffMibSources(beforeText, revision.text, {
      beforeName: 'active-catalog.mib',
      afterName: `${document.id}-r${revision.revision}.mib`,
      ...(lastSuccessfulPreview ? { lastSuccessfulPreview } : {}),
    }).diff;
    return diff ? { ...result, diff } : result;
  }

  /** Compare the current draft with caller-supplied source without mutating state. */
  diff(documentId: string, beforeText: string): MibWorkspacePreviewResult {
    return this.preview(documentId, beforeText);
  }

  clearPreview(documentId: string): void {
    this.successfulPreviews.delete(documentId);
    for (const key of this.activationTokens.keys())
      if (key.startsWith(`${documentId}:`)) this.activationTokens.delete(key);
  }

  history(documentId: string): MibWorkspaceRevision[] {
    return this.store.history(documentId);
  }

  restore(
    documentId: string,
    revision: number,
    expectedDraftRevision: number,
  ): MibWorkspaceDocument {
    this.clearPreview(documentId);
    return this.store.restore(documentId, revision, expectedDraftRevision);
  }

  remove(documentId: string): void {
    this.clearPreview(documentId);
    this.store.delete(documentId);
  }

  export(documentId: string, revision?: number): MibWorkspaceExport {
    const { document, revision: draft } = this.get(documentId);
    if (revision !== undefined && revision !== draft.revision)
      throw new Error(`Workspace export requires latest draft revision ${draft.revision}.`);
    const bytes = new TextEncoder().encode(draft.text);
    const stem = safeFileStem(document.moduleName ?? document.title);
    return {
      fileName: `${stem}.mib`,
      revision: draft.revision,
      text: draft.text,
      byteLength: bytes.byteLength,
    };
  }

  async activate(
    documentId: string,
    expectedDraftRevision: number,
    confirmationToken: string,
  ): Promise<MibWorkspaceDocument> {
    const { document, revision } = this.get(documentId);
    if (revision.revision !== expectedDraftRevision)
      throw new Error(`Activation requires latest draft revision ${revision.revision}.`);
    if (this.activationTokens.get(`${documentId}:${revision.revision}`) !== confirmationToken)
      throw new Error(
        'Activation requires explicit confirmation of the latest successful preview.',
      );
    const activeStore = this.options.activeStore;
    const persistCatalog = this.options.persistCatalog;
    if (!activeStore || !persistCatalog)
      throw new Error('MIB workspace activation is unavailable on this host.');
    const preview = this.successfulPreviews.get(documentId);
    if (
      !preview ||
      !preview.valid ||
      preview.diagnostics.some(({ severity }) => severity === 'error')
    )
      throw new Error('Activation requires a successful preview without errors.');
    const candidate = activeStore.fork();
    // Only user modules are replaceable. Base modules are always present in a
    // fresh MibStore and must never be passed to replaceTexts.
    const existing = new Set(candidate.userModuleNames());
    const replace = preview.modules.filter((module) => existing.has(module));
    const result = replace.length
      ? candidate.replaceTexts([{ name: `${document.id}.mib`, content: revision.text }], replace)
      : candidate.importTexts([{ name: `${document.id}.mib`, content: revision.text }]);
    if (result.errors.length > 0 || result.loaded.length === 0)
      throw new Error(result.errors[0]?.message ?? 'MIB workspace activation produced no modules.');
    await persistCatalog(candidate);
    activeStore.adopt(candidate);
    const baseModuleHash = revision.sha256;
    const confirmed = this.store.confirm(documentId, expectedDraftRevision, baseModuleHash);
    this.clearPreview(documentId);
    return confirmed;
  }

  private activationToken(documentId: string, revision: MibWorkspaceRevision): string {
    const key = `${documentId}:${revision.revision}`;
    const existing = this.activationTokens.get(key);
    if (existing) return existing;
    const token = this.options.makeToken?.() ?? `${key}:${revision.sha256}`;
    this.activationTokens.set(key, token);
    return token;
  }
}

function safeFileStem(value: string): string {
  const stem = value.replace(/[^A-Za-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
  return stem || 'mib-workspace';
}
