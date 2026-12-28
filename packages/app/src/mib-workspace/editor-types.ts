import type { MibWorkspaceDocument, MibWorkspaceRevision } from '@mibbeacon/core/client';
import { translateNow } from '../i18n/runtime';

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
  /** The text the server holds as the latest draft, which may not be the activated one. */
  savedText: string;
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
    savedText: draft.text,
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
  // SOCKET_ERROR is the appliance client losing its connection with a call in flight.
  const uncertain = ['NETWORK_UNCERTAIN', 'TIMEOUT', 'UNKNOWN', 'SOCKET_ERROR'];
  return !code || uncertain.includes(code);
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
  private saving: Promise<unknown> = Promise.resolve();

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
    const state = this.isSettled(text) ? 'confirmed' : 'queued';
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
    // The server may still hold the discarded text: saving the confirmed one is
    // what makes the discard real.
    const settled = this.isSettled(this.snapshotValue.confirmedText);
    this.update({
      draftText: this.snapshotValue.confirmedText,
      state: settled ? 'confirmed' : 'queued',
      error: undefined,
    });
    if (!settled) this.queueSave();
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
        error: translateNow('mibEditor.remoteDraftDiffers'),
      });
      return this.snapshot();
    }
    this.update({
      draftRevision: remote.draftRevision,
      savedText: remoteText,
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
    if (this.snapshotValue.draftText === this.snapshotValue.savedText) {
      this.update({
        state:
          this.snapshotValue.confirmedRevision > 0 &&
          this.snapshotValue.savedText === this.snapshotValue.confirmedText
            ? 'confirmed'
            : 'success',
        error: undefined,
      });
      return this.snapshot();
    }
    const saved = this.save();
    this.saving = saved;
    return saved;
  }

  private async save(): Promise<MibEditorSnapshot> {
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
        savedText: request.text,
        state: newerDraft
          ? 'queued'
          : request.text === this.snapshotValue.confirmedText
            ? 'confirmed'
            : 'success',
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
          draftText: this.snapshotValue.savedText,
          state: 'error',
          error: message,
        });
      }
    }
    return this.snapshot();
  }

  /**
   * Leaves the document without losing text that autosave has not sent yet. Resolves to whether the
   * server has all of it; a problem that was already on screen does not count as a new loss.
   */
  async close(): Promise<boolean> {
    this.dispose();
    const { state } = this.snapshotValue;
    if (state !== 'queued' && state !== 'updating') return true;
    await this.saving;
    // A rejected save goes back to the last saved text, which would then look complete.
    if (this.snapshotValue.state === 'error') return false;
    // A save that just ended may have queued newer text again.
    const { state: last } = await this.flush();
    return last === 'confirmed' || last === 'success';
  }

  /** Drops the document and any text that was not sent. */
  dispose(): void {
    this.clearTimer();
    this.listeners.clear();
  }

  private isSettled(text: string): boolean {
    return (
      !this.activeRequest &&
      text === this.snapshotValue.savedText &&
      text === this.snapshotValue.confirmedText
    );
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
