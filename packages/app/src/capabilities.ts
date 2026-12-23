import type { CapabilityAvailability, EngineCapabilities } from '@mibbeacon/core/client';

import { shellUiEn } from './i18n/locales/shell-ui';
import { translateNow } from './i18n/runtime';

export type CapabilityKey = Exclude<keyof EngineCapabilities, 'host'>;

/** Engine reasons (packages/core engine-api.ts) that have a translation; others show as sent. */
const ENGINE_REASON_KEYS = Object.keys(shellUiEn.capabilityReason) as Array<
  keyof typeof shellUiEn.capabilityReason
>;

export function capabilityReason(reason: string): string {
  const key = ENGINE_REASON_KEYS.find((name) => shellUiEn.capabilityReason[name] === reason);
  return key ? translateNow(`shellUi.capabilityReason.${key}`) : reason;
}

export interface CapabilityGateModel {
  key: CapabilityKey;
  label: string;
  state: CapabilityAvailability['state'];
  title: string;
  explanation: string;
  settingsTarget?: string;
  alternative?: string;
}

export function capabilityLabel(key: CapabilityKey): string {
  return translateNow(`shellUi.capability.${key}`);
}

export function capabilityGateModel(
  key: CapabilityKey,
  availability: CapabilityAvailability,
): CapabilityGateModel {
  const label = capabilityLabel(key);
  if (availability.state === 'available') {
    return {
      key,
      label,
      state: availability.state,
      title: translateNow('shellUi.capability.availableTitle', { name: label }),
      explanation: translateNow('shellUi.capability.availableBody', { name: label }),
    };
  }
  if (availability.state === 'requires-configuration') {
    return {
      key,
      label,
      state: availability.state,
      title: translateNow('shellUi.capability.configurationTitle', { name: label }),
      explanation: capabilityReason(availability.reason),
      settingsTarget: availability.settingsTarget,
    };
  }
  return {
    key,
    label,
    state: availability.state,
    title: translateNow('shellUi.capability.unavailableTitle', { name: label }),
    explanation: capabilityReason(availability.reason),
    alternative: availability.alternative && capabilityReason(availability.alternative),
  };
}

export interface EngineInfoSnapshot<T> {
  confirmed: T | null;
  draft: T | null;
  phase: 'idle' | 'updating' | 'confirmed' | 'error' | 'uncertain';
  error?: string;
  revision: number;
}

/** What the last host information refresh reported. */
export interface EngineInfoStatus {
  phase: 'idle' | 'updating' | 'confirmed' | 'error' | 'uncertain';
  error?: string;
}

/**
 * Keeps the last authoritative value visible while an info refresh is in
 * flight. Responses are revisioned so a slow request cannot replace a newer
 * confirmed value.
 */
/**
 * True when a failed request says nothing about the host: the connection dropped
 * or timed out, so the engine may still answer and the app has to ask again.
 */
export function isUncertainFailure(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
  return (
    code === 'TIMEOUT' ||
    code === 'SOCKET_ERROR' ||
    code === 'HOST_UNREACHABLE' ||
    /disconnect|connection (closed|lost|reset)|failed to fetch|network|timed out/i.test(
      String(message ?? error),
    )
  );
}

export function createEngineInfoSnapshot<T>(initial: T | null = null): {
  snapshot(): EngineInfoSnapshot<T>;
  begin(): number;
  confirm(revision: number, value: T): boolean;
  reject(revision: number, error: unknown): boolean;
  uncertain(revision: number, error?: unknown): boolean;
} {
  let state: EngineInfoSnapshot<T> = {
    confirmed: initial,
    draft: initial,
    phase: initial === null ? 'idle' : 'confirmed',
    revision: 0,
  };
  const errorMessage = (error: unknown): string =>
    error instanceof Error ? error.message : String(error);
  const current = (revision: number): boolean => revision === state.revision;
  return {
    snapshot: () => ({ ...state }),
    begin: () => {
      const revision = state.revision + 1;
      state = { ...state, draft: state.confirmed, phase: 'updating', error: undefined, revision };
      return revision;
    },
    confirm: (revision, value) => {
      if (!current(revision)) return false;
      state = { confirmed: value, draft: value, phase: 'confirmed', revision };
      return true;
    },
    reject: (revision, error) => {
      if (!current(revision)) return false;
      state = {
        ...state,
        draft: state.confirmed,
        phase: 'error',
        error: errorMessage(error),
      };
      return true;
    },
    uncertain: (revision, error) => {
      if (!current(revision)) return false;
      state = {
        ...state,
        draft: state.confirmed,
        phase: 'uncertain',
        ...(error === undefined ? {} : { error: errorMessage(error) }),
      };
      return true;
    },
  };
}
