import {
  defaultMotionPreference,
  isMotionPreference,
  resolveMotion,
  type MotionEnvironment,
  type MotionPreference,
  type MotionResolution,
} from '@mibbeacon/ui/motion';

export const MOTION_STORAGE_KEY = 'mibbeacon:motion:v1';

export interface MotionStorageAdapter {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
}

export type MotionPersistencePhase =
  'idle' | 'queued' | 'updating' | 'success' | 'error' | 'uncertain';

export interface MotionPreferenceSnapshot {
  confirmed: MotionPreference;
  draft: MotionPreference;
  phase: MotionPersistencePhase;
  revision: number;
  systemReducedMotion: boolean;
  capture: boolean;
  visualRegression: boolean;
  resolved: MotionResolution;
  error?: string;
}

export function parseMotionPreference(value: string | null): MotionPreference {
  if (!value || value.length > 256) return defaultMotionPreference();
  try {
    const parsed = JSON.parse(value) as { mode?: unknown } | null;
    return isMotionPreference(parsed?.mode) ? parsed.mode : defaultMotionPreference();
  } catch {
    return defaultMotionPreference();
  }
}

export function serializeMotionPreference(preference: MotionPreference): string {
  return JSON.stringify({ mode: isMotionPreference(preference) ? preference : 'system' });
}

export async function readMotionPreference(
  storage?: MotionStorageAdapter,
): Promise<MotionPreference> {
  try {
    return parseMotionPreference((await storage?.getItem(MOTION_STORAGE_KEY)) ?? null);
  } catch {
    return defaultMotionPreference();
  }
}

export function readSystemReducedMotion(): boolean {
  try {
    const matchMedia = (
      globalThis as typeof globalThis & {
        matchMedia?: (query: string) => { matches?: boolean };
      }
    ).matchMedia;
    return Boolean(matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

export function createMotionPreferenceController(
  storage: MotionStorageAdapter,
  initial: MotionPreference = defaultMotionPreference(),
  initialEnvironment: MotionEnvironment = { systemReducedMotion: readSystemReducedMotion() },
) {
  const confirmed = isMotionPreference(initial) ? initial : defaultMotionPreference();
  let state: MotionPreferenceSnapshot = {
    confirmed,
    draft: confirmed,
    phase: 'idle',
    revision: 0,
    systemReducedMotion: initialEnvironment.systemReducedMotion,
    capture: Boolean(initialEnvironment.capture),
    visualRegression: Boolean(initialEnvironment.visualRegression),
    resolved: resolveMotion(confirmed, initialEnvironment),
  };
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  const refresh = () => {
    state = { ...state, resolved: resolveMotion(state.draft, state) };
  };
  const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

  return {
    snapshot: () => ({ ...state }),
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set: (draft: MotionPreference) => {
      const nextDraft = isMotionPreference(draft) ? draft : defaultMotionPreference();
      const revision = state.revision + 1;
      state = { ...state, draft: nextDraft, phase: 'queued', error: undefined, revision };
      refresh();
      notify();
      state = { ...state, phase: 'updating' };
      notify();
      let write: Promise<void>;
      try {
        write = Promise.resolve(
          storage.setItem(MOTION_STORAGE_KEY, serializeMotionPreference(nextDraft)),
        );
      } catch (error) {
        write = Promise.reject(error);
      }
      void write
        .then(() => {
          if (revision !== state.revision) return;
          state = { ...state, confirmed: nextDraft, draft: nextDraft, phase: 'success' };
          notify();
        })
        .catch((error: unknown) => {
          if (revision !== state.revision) return;
          state = { ...state, draft: state.confirmed, phase: 'error', error: errorText(error) };
          refresh();
          notify();
        });
      return revision;
    },
    setSystemReducedMotion: (systemReducedMotion: boolean) => {
      state = { ...state, systemReducedMotion };
      refresh();
      notify();
    },
    setCaptureMode: (capture: boolean) => {
      state = { ...state, capture };
      refresh();
      notify();
    },
    setVisualRegressionMode: (visualRegression: boolean) => {
      state = { ...state, visualRegression };
      refresh();
      notify();
    },
    markUncertain: (revision: number, error?: unknown) => {
      if (revision !== state.revision) return false;
      state = {
        ...state,
        draft: state.confirmed,
        phase: 'uncertain',
        ...(error === undefined ? {} : { error: errorText(error) }),
      };
      refresh();
      notify();
      return true;
    },
  };
}
