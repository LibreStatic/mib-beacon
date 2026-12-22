import type { CapabilityAvailability, EngineCapabilities } from '@mibbeacon/core/client';

export type CapabilityKey = Exclude<keyof EngineCapabilities, 'host'>;

const CAPABILITY_LABELS: Record<CapabilityKey, string> = {
  trapReceive: 'Trap receiving',
  notify: 'Notifications',
  sound: 'Sound playback',
  backgroundRuntime: 'Background runtime',
  commandDirect: 'Direct commands',
  commandShell: 'Shell actions',
  smtp: 'SMTP delivery',
  trapForward: 'Trap forwarding',
  resolverSsh: 'SSH resolver sources',
  resolverWebDav: 'WebDAV resolver sources',
  localFileWorkspace: 'Local MIB workspace',
  applianceApi: 'Appliance API',
  diagnosticsExport: 'Diagnostics export',
};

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
  return CAPABILITY_LABELS[key];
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
      title: `${label} available`,
      explanation: `${label} is available on this host.`,
    };
  }
  if (availability.state === 'requires-configuration') {
    return {
      key,
      label,
      state: availability.state,
      title: `${label} needs configuration`,
      explanation: availability.reason,
      settingsTarget: availability.settingsTarget,
    };
  }
  return {
    key,
    label,
    state: availability.state,
    title: `${label} unavailable`,
    explanation: availability.reason,
    alternative: availability.alternative,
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
