import { create } from 'zustand';

export type AutomationUiAction = 'open-history' | 'test-profile' | 'retry-run' | 'cancel-run';

interface AutomationUiCommandState {
  /** Command Palette request waiting for the automation settings to handle it. */
  pending: { action: AutomationUiAction; sequence: number } | null;
  request(action: AutomationUiAction): void;
  done(): void;
}

let sequence = 0;

export const useAutomationUiCommands = create<AutomationUiCommandState>((set) => ({
  pending: null,
  request: (action) => set({ pending: { action, sequence: ++sequence } }),
  done: () => set({ pending: null }),
}));
