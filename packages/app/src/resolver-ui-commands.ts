import { create } from 'zustand';
import type { RemoteSourceBrowserCommands } from './components/RemoteSourceBrowser';

export interface ResolverHealthCommands {
  /** The source the single-source commands act on. */
  sourceName: string;
  checkSource: () => void;
  checkAll: () => void;
  cancel?: () => void;
  openHistory: () => void;
  toggleSchedule?: () => void;
}

export interface MibPackCommands {
  checkPublishers: () => void;
  /** Each is absent until a pack is selected and the action applies to it. */
  install?: () => void;
  update?: () => void;
  remove?: () => void;
  cancel?: () => void;
  copyFingerprint?: () => void;
  packName?: string;
}

export interface ResolverUiCommandPanels {
  browser: RemoteSourceBrowserCommands & { test?: () => void };
  health: ResolverHealthCommands;
  packs: MibPackCommands;
}

interface ResolverUiCommandState {
  browser: ResolverUiCommandPanels['browser'] | null;
  health: ResolverUiCommandPanels['health'] | null;
  packs: ResolverUiCommandPanels['packs'] | null;
  /** A command chosen while its panel was not mounted; it runs once the panel is. */
  pending: PendingResolverCommand | null;
  /** The Settings section the pending command wants in view. */
  reveal: 'sources' | null;
  publish: <K extends keyof ResolverUiCommandPanels>(
    panel: K,
    commands: ResolverUiCommandPanels[K] | null,
  ) => void;
  request: (pending: PendingResolverCommand | null) => void;
  revealed: () => void;
}

export type PendingResolverCommand =
  | { panel: 'health'; command: 'checkAll' | 'toggleSchedule' | 'openHistory' | 'checkSource' }
  | { panel: 'packs'; command: 'checkPublishers' };

export const useResolverUiCommands = create<ResolverUiCommandState>((set) => ({
  browser: null,
  health: null,
  packs: null,
  pending: null,
  reveal: null,
  publish: (panel, commands) => set({ [panel]: commands } as Partial<ResolverUiCommandState>),
  request: (pending) => set({ pending, reveal: 'sources' }),
  revealed: () => set({ reveal: null }),
}));
