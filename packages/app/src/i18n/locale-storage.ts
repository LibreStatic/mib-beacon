import type { LocalePreference, SupportedLocale } from './types';

export const LOCALE_STORAGE_KEY = 'mibbeacon:locale:v1';

export interface LocaleStorageAdapter {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
}

export type LocalePersistencePhase =
  'idle' | 'queued' | 'updating' | 'success' | 'error' | 'uncertain';

export interface LocalePreferenceSnapshot {
  confirmed: LocalePreference;
  draft: LocalePreference;
  phase: LocalePersistencePhase;
  revision: number;
  error?: string;
}

export function defaultLocalePreference(): LocalePreference {
  return { mode: 'system' };
}

function isSupportedLocale(value: unknown): value is SupportedLocale {
  return value === 'en' || value === 'es' || value === 'pt' || value === 'fr' || value === 'ar';
}

export function parseLocalePreference(value: string | null): LocalePreference {
  if (!value || value.length > 256) return defaultLocalePreference();
  try {
    const parsed = JSON.parse(value) as { mode?: unknown; locale?: unknown };
    if (parsed.mode === 'explicit' && isSupportedLocale(parsed.locale)) {
      return { mode: 'explicit', locale: parsed.locale };
    }
  } catch {
    // Invalid persisted preferences fall back to the OS/browser locale.
  }
  return defaultLocalePreference();
}

export function serializeLocalePreference(preference: LocalePreference): string {
  return JSON.stringify(preference.mode === 'explicit' ? preference : { mode: 'system' });
}

export async function readLocalePreference(
  storage?: LocaleStorageAdapter,
): Promise<LocalePreference> {
  try {
    return parseLocalePreference((await storage?.getItem(LOCALE_STORAGE_KEY)) ?? null);
  } catch {
    return defaultLocalePreference();
  }
}

/**
 * Persists an editable locale preference while guarding the confirmed value
 * against stale completions from an older write.
 */
export function createLocalePreferenceController(
  storage: LocaleStorageAdapter,
  initial: LocalePreference = defaultLocalePreference(),
) {
  let state: LocalePreferenceSnapshot = {
    confirmed: initial,
    draft: initial,
    phase: 'idle',
    revision: 0,
  };
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

  return {
    snapshot: () => ({ ...state }),
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set: (draft: LocalePreference) => {
      const revision = state.revision + 1;
      state = { ...state, draft, phase: 'queued', error: undefined, revision };
      notify();
      state = { ...state, phase: 'updating' };
      notify();
      let write: Promise<void>;
      try {
        write = Promise.resolve(
          storage.setItem(LOCALE_STORAGE_KEY, serializeLocalePreference(draft)),
        );
      } catch (error) {
        write = Promise.reject(error);
      }
      void write
        .then(() => {
          if (revision !== state.revision) return;
          state = { confirmed: draft, draft, phase: 'success', revision };
          notify();
        })
        .catch((error: unknown) => {
          if (revision !== state.revision) return;
          state = {
            ...state,
            draft: state.confirmed,
            phase: 'error',
            error: errorText(error),
          };
          notify();
        });
      return revision;
    },
    markUncertain: (revision: number, error?: unknown) => {
      if (revision !== state.revision) return false;
      state = {
        ...state,
        draft: state.confirmed,
        phase: 'uncertain',
        ...(error === undefined ? {} : { error: errorText(error) }),
      };
      notify();
      return true;
    },
  };
}
