import {
  applyMibSource,
  compareMibSymbols,
  diffMibSources,
  loadedMibSymbols,
  previewMibSource,
} from '@mibbeacon/smi';
import type {
  MibSemanticDiff,
  MibSemanticPreview,
  MibStore,
  ParseDiagnostic,
} from '@mibbeacon/smi';
import type {
  MibWorkspaceCloneInput,
  MibWorkspaceDocument,
  MibWorkspaceDraftInput,
  MibWorkspaceRevision,
  MibWorkspaceStore,
} from './db/mib-workspace-store';
import { sha256Utf8 } from './db/mib-workspace-store';
import { MibBeaconError } from './errors';

export interface MibWorkspacePreviewResult {
  document: MibWorkspaceDocument;
  revision: MibWorkspaceRevision;
  state: 'success' | 'error';
  preview: MibSemanticPreview;
  diagnostics: ParseDiagnostic[];
  diff?: MibSemanticDiff;
  lastSuccessfulPreview?: MibSemanticPreview;
  activationToken?: string;
  /** Loaded user modules that activating this draft would replace. */
  replacedModules: string[];
  /** The active source of those modules is not the one this draft started from. */
  activeChanged: boolean;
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
  /** The queue shared by every catalog writer; activation must not overlap them. */
  mutateCatalog?: <T>(task: () => Promise<T>) => Promise<T>;
  makeToken?: () => string;
}

/** Coordinates persisted drafts with isolated SMI previews; it never activates a draft. */
export class MibWorkspaceService {
  private readonly successfulPreviews = new Map<string, MibSemanticPreview>();
  private readonly activationTokens = new Map<string, { token: string; activeHash: string }>();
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
    const request = input as unknown as MibWorkspaceCloneInput;
    const group =
      request.moduleName && !request.baseModuleHash
        ? this.options.activeStore?.replacementGroup(request.moduleName)
        : null;
    return this.store.clone(
      (group ? { ...request, baseModuleHash: this.activeHash(group) } : request) as never,
    );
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
    const catalog = this.options.activeStore;
    const afterName = `${document.id}-r${revision.revision}.mib`;
    const preview = previewMibSource(revision.text, afterName, catalog ? { catalog } : {});
    const previous = this.successfulPreviews.get(documentId);
    if (preview.valid) this.successfulPreviews.set(documentId, preview);
    const lastSuccessfulPreview = preview.valid ? preview : previous;
    const replacedModules = this.userModules(preview.modules);
    const activeHash = this.activeHash(preview.modules);
    const activationToken = preview.valid
      ? this.activationToken(documentId, revision, activeHash)
      : undefined;
    const result = {
      document,
      revision,
      state: preview.valid ? ('success' as const) : ('error' as const),
      preview,
      diagnostics: preview.diagnostics,
      replacedModules,
      activeChanged:
        document.baseModuleHash !== undefined && document.baseModuleHash !== activeHash,
      ...(lastSuccessfulPreview ? { lastSuccessfulPreview } : {}),
      ...(activationToken ? { activationToken } : {}),
    };
    if (!preview.valid) return result;
    if (beforeText === undefined) {
      if (!catalog) return result;
      // Compare with what is loaded now, not with this document's own history.
      return {
        ...result,
        diff: compareMibSymbols(loadedMibSymbols(catalog, preview.modules), preview),
      };
    }
    const diff = diffMibSources(beforeText, revision.text, {
      beforeName: 'active-catalog.mib',
      afterName,
      ...(catalog ? { catalog } : {}),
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

  activate(
    documentId: string,
    expectedDraftRevision: number,
    confirmationToken: string,
  ): Promise<MibWorkspaceDocument> {
    // Fork, persist and adopt must not interleave with imports or unloads:
    // adopting a fork taken before them would erase their modules.
    const mutate = this.options.mutateCatalog ?? ((task) => task());
    return mutate(async () => {
      // A coded rejection tells clients the catalog was left as it was.
      const state = { adopted: false };
      try {
        return await this.activateNow(documentId, expectedDraftRevision, confirmationToken, state);
      } catch (cause) {
        if (state.adopted || !(cause instanceof Error)) throw cause;
        throw new MibBeaconError('CONTENT_VALIDATION_FAILED', cause.message, { cause });
      }
    });
  }

  private async activateNow(
    documentId: string,
    expectedDraftRevision: number,
    confirmationToken: string,
    state: { adopted: boolean },
  ): Promise<MibWorkspaceDocument> {
    const { revision } = this.get(documentId);
    if (revision.revision !== expectedDraftRevision)
      throw new Error(`Activation requires latest draft revision ${revision.revision}.`);
    const issued = this.activationTokens.get(`${documentId}:${revision.revision}`);
    if (!issued || issued.token !== confirmationToken)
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
    if (this.activeHash(preview.modules) !== issued.activeHash)
      throw new Error(
        'The active module changed after validation. Validate again to review the differences.',
      );
    const candidate = activeStore.fork();
    const result = applyMibSource(candidate, {
      name: `${documentId}.mib`,
      content: revision.text,
    });
    if (result.errors.length > 0 || result.loaded.length === 0)
      throw new Error(result.errors[0]?.message ?? 'MIB workspace activation produced no modules.');
    await persistCatalog(candidate);
    activeStore.adopt(candidate);
    state.adopted = true;
    const confirmed = this.store.confirmActivation(
      documentId,
      expectedDraftRevision,
      this.activeHash(preview.modules),
    );
    this.clearPreview(documentId);
    return confirmed;
  }

  private userModules(modules: string[]): string[] {
    const loaded = new Set(this.options.activeStore?.userModuleNames() ?? []);
    return modules.filter((module) => loaded.has(module));
  }

  /** Hash of the loaded sources behind `modules`; empty when none is loaded. */
  private activeHash(modules: string[]): string {
    const sources = new Set(
      this.userModules(modules).map((module) => this.options.activeStore!.getSource(module)!),
    );
    return sources.size ? sha256Utf8([...sources].sort().join('\n')) : '';
  }

  private activationToken(
    documentId: string,
    revision: MibWorkspaceRevision,
    activeHash: string,
  ): string {
    const key = `${documentId}:${revision.revision}`;
    const existing = this.activationTokens.get(key);
    if (existing?.activeHash === activeHash) return existing.token;
    const token = this.options.makeToken?.() ?? `${key}:${revision.sha256}:${activeHash}`;
    this.activationTokens.set(key, { token, activeHash });
    return token;
  }
}

function safeFileStem(value: string): string {
  const stem = value.replace(/[^A-Za-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
  return stem || 'mib-workspace';
}
