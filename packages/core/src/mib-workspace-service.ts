import type { ParseDiagnostic } from '@mibbeacon/smi';
import {
  diffMibSources,
  previewMibSource,
  type MibSemanticDiff,
  type MibSemanticPreview,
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
}

/** Coordinates persisted drafts with isolated SMI previews; it never activates a draft. */
export class MibWorkspaceService {
  private readonly successfulPreviews = new Map<string, MibSemanticPreview>();

  constructor(private readonly store: MibWorkspaceStore) {}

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
    const result = {
      document,
      revision,
      state: preview.valid ? ('success' as const) : ('error' as const),
      preview,
      diagnostics: preview.diagnostics,
      ...(lastSuccessfulPreview ? { lastSuccessfulPreview } : {}),
    };
    if (beforeText === undefined || !preview.valid) return result;
    const diff = diffMibSources(beforeText, revision.text, {
      beforeName: 'active-catalog.mib',
      afterName: `${document.id}-r${revision.revision}.mib`,
      ...(lastSuccessfulPreview ? { lastSuccessfulPreview } : {}),
    }).diff;
    return diff ? { ...result, diff } : result;
  }

  clearPreview(documentId: string): void {
    this.successfulPreviews.delete(documentId);
  }
}
