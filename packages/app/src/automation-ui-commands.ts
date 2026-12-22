import { create } from 'zustand';

export type AutomationUiAction =
  | 'open-history'
  | 'test-profile'
  | 'retry-run'
  | 'cancel-run'
  | 'pause-queue'
  | 'resume-queue';

/** A rule or watch editor the Command Palette asked to open. */
export interface AutomationEditorRequest {
  target: 'rule' | 'watch';
  action: 'create' | 'edit';
}

interface AutomationUiCommandState {
  /** Command Palette request waiting for the automation settings to handle it. */
  pending: { action: AutomationUiAction; sequence: number } | null;
  request(action: AutomationUiAction): void;
  done(): void;
  /** Waiting for the screen that owns the editor to mount. */
  editor: AutomationEditorRequest | null;
  requestEditor(request: AutomationEditorRequest): void;
  editorDone(): void;
}

let sequence = 0;

export const useAutomationUiCommands = create<AutomationUiCommandState>((set) => ({
  pending: null,
  request: (action) => set({ pending: { action, sequence: ++sequence } }),
  done: () => set({ pending: null }),
  editor: null,
  requestEditor: (editor) => set({ editor }),
  editorDone: () => set({ editor: null }),
}));
