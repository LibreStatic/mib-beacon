import type { MibWorkspaceDocument, MibWorkspaceRevision } from '@mibbeacon/core/client';

export const DEFAULT_MIB_AUTOSAVE_DELAY_MS = 750;
export const NATIVE_MIB_EDITOR_MAX_BYTES = 256 * 1024;

export type MibEditorSyncState =
  'confirmed' | 'dirty' | 'queued' | 'updating' | 'success' | 'error' | 'uncertain' | 'conflict';

export type MibEditorTone = 'ok' | 'error' | 'warn';

export function mibEditorStateTone(state: MibEditorSyncState): MibEditorTone {
  if (state === 'error' || state === 'conflict') return 'error';
  if (state === 'dirty' || state === 'queued' || state === 'updating' || state === 'uncertain')
    return 'warn';
  return 'ok';
}

export interface MibEditorSnapshot {
  confirmedText: string;
  confirmedRevision: number;
  draftText: string;
  draftRevision: number;
  state: MibEditorSyncState;
  error?: string;
}

export interface MibEditorSaveError extends Error {
  code?: string;
  current?: MibWorkspaceDocument;
}

export interface MibEditorTransport {
  saveDraft(
    text: string,
    expectedDraftRevision: number,
  ): Promise<Pick<MibWorkspaceDocument, 'draftRevision'>>;
}

export function editorSnapshotFromWorkspace(
  document: MibWorkspaceDocument,
  confirmed: MibWorkspaceRevision | null,
  draft: MibWorkspaceRevision,
): MibEditorSnapshot {
  const confirmedText = confirmed?.text ?? draft.text;
  return {
    confirmedText,
    confirmedRevision: confirmed?.revision ?? 0,
    draftText: draft.text,
    draftRevision: draft.revision,
    state: draft.text === confirmedText && !document.dirty ? 'confirmed' : 'dirty',
  };
}

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

export function canEditNatively(
  text: string,
  limitBytes = NATIVE_MIB_EDITOR_MAX_BYTES,
): { allowed: boolean; byteLength: number; limitBytes: number } {
  const safeLimit = Math.max(1, Math.min(NATIVE_MIB_EDITOR_MAX_BYTES, Math.trunc(limitBytes)));
  const byteLength = utf8ByteLength(text);
  return { allowed: byteLength <= safeLimit, byteLength, limitBytes: safeLimit };
}

export function isUncertainSaveError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return true;
  const code = 'code' in error ? String(error.code) : '';
  return !code || code === 'NETWORK_UNCERTAIN' || code === 'TIMEOUT' || code === 'UNKNOWN';
}

/**
 * Small platform-neutral controller for a remote MIB editor. It owns only the
 * draft lifecycle; server revision history remains in MibWorkspaceStore.
 */
export class MibEditorModel {
  private snapshotValue: MibEditorSnapshot;
  private readonly listeners = new Set<(snapshot: MibEditorSnapshot) => void>();
  private readonly undoStack: string[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private requestSequence = 0;
  private activeRequest: { id: number; text: string; expectedRevision: number } | undefined;
  private lastSubmittedRequest: { id: number; text: string; expectedRevision: number } | undefined;

  constructor(
    initial: MibEditorSnapshot,
    private readonly transport: MibEditorTransport,
    private readonly autosaveDelayMs = DEFAULT_MIB_AUTOSAVE_DELAY_MS,
  ) {
    this.snapshotValue = { ...initial };
  }

  snapshot(): MibEditorSnapshot {
    return { ...this.snapshotValue };
  }

  subscribe(listener: (snapshot: MibEditorSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  edit(text: string): MibEditorSnapshot {
    if (this.snapshotValue.state === 'uncertain' || this.snapshotValue.state === 'conflict')
      return this.snapshot();
    if (text !== this.snapshotValue.draftText) this.undoStack.push(this.snapshotValue.draftText);
    const state = text === this.snapshotValue.confirmedText ? 'confirmed' : 'queued';
    this.update({ draftText: text, state, error: undefined });
    this.queueSave();
    return this.snapshot();
  }

  undoLocal(): MibEditorSnapshot {
    const previous = this.undoStack.pop();
    if (previous === undefined) return this.snapshot();
    return this.edit(previous);
  }

  discardDraft(): MibEditorSnapshot {
    this.undoStack.length = 0;
    this.clearTimer();
    this.update({
      draftText: this.snapshotValue.confirmedText,
      state: this.activeRequest ? 'queued' : 'confirmed',
      error: undefined,
    });
    if (this.activeRequest) this.queueSave();
    return this.snapshot();
  }

  markUncertain(message: string): MibEditorSnapshot {
    this.clearTimer();
    this.update({ state: 'uncertain', error: message });
    return this.snapshot();
  }

  reconcile(
    remote: Pick<MibWorkspaceDocument, 'draftRevision'>,
    remoteText: string,
  ): MibEditorSnapshot {
    if (this.snapshotValue.state !== 'uncertain') return this.snapshot();
    if (remoteText !== this.lastSubmittedRequest?.text) {
      this.update({
        state: 'conflict',
        draftRevision: remote.draftRevision,
        error: 'Remote draft differs.',
      });
      return this.snapshot();
    }
    this.update({
      draftRevision: remote.draftRevision,
      state:
        this.snapshotValue.draftText === this.snapshotValue.confirmedText ? 'confirmed' : 'success',
      error: undefined,
    });
    return this.snapshot();
  }

  async flush(): Promise<MibEditorSnapshot> {
    this.clearTimer();
    if (
      this.activeRequest ||
      this.snapshotValue.state === 'uncertain' ||
      this.snapshotValue.state === 'conflict'
    )
      return this.snapshot();
    if (this.snapshotValue.draftText === this.snapshotValue.confirmedText) {
      this.update({ state: 'confirmed', error: undefined });
      return this.snapshot();
    }
    const request = {
      id: ++this.requestSequence,
      text: this.snapshotValue.draftText,
      expectedRevision: this.snapshotValue.draftRevision,
    };
    this.activeRequest = request;
    this.lastSubmittedRequest = request;
    this.update({ state: 'updating', error: undefined });
    try {
      const saved = await this.transport.saveDraft(request.text, request.expectedRevision);
      if (this.activeRequest?.id !== request.id) return this.snapshot();
      this.activeRequest = undefined;
      const newerDraft = this.snapshotValue.draftText !== request.text;
      this.update({
        draftRevision: saved.draftRevision,
        state: newerDraft ? 'queued' : 'success',
        error: undefined,
      });
      if (newerDraft) this.queueSave();
    } catch (cause) {
      if (this.activeRequest?.id !== request.id) return this.snapshot();
      this.activeRequest = undefined;
      const error = cause as MibEditorSaveError;
      const message = cause instanceof Error ? cause.message : String(cause);
      if (error.code === 'WORKSPACE_REVISION_CONFLICT') {
        this.update({ state: 'conflict', error: message });
      } else if (isUncertainSaveError(error)) {
        this.update({ state: 'uncertain', error: message });
      } else if (this.snapshotValue.draftText !== request.text) {
        this.update({ state: 'queued', error: message });
        this.queueSave();
      } else {
        this.update({
          draftText: this.snapshotValue.confirmedText,
          state: 'error',
          error: message,
        });
      }
    }
    return this.snapshot();
  }

  dispose(): void {
    this.clearTimer();
    this.listeners.clear();
  }

  private queueSave(): void {
    this.clearTimer();
    if (this.activeRequest) return;
    this.timer = setTimeout(
      () => {
        this.timer = undefined;
        void this.flush();
      },
      Math.max(0, this.autosaveDelayMs),
    );
  }

  private clearTimer(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
  }

  private update(patch: Partial<MibEditorSnapshot>): void {
    this.snapshotValue = { ...this.snapshotValue, ...patch };
    for (const listener of this.listeners) listener(this.snapshot());
  }
}
