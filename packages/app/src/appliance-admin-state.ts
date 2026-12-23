/**
 * Confirmed state of the server administration screens. Nothing is updated optimistically:
 * a screen shows the last values the server confirmed, loads can never overwrite newer
 * ones, and changes run one at a time with a visible queued, updating, or final state.
 */
import { ApplianceApiError } from '@mibbeacon/appliance-client';
import type { MessageKey } from './i18n';

export interface ResourceState<T> {
  readonly status: 'loading' | 'ready' | 'error';
  /** The last confirmed value; kept while reloading and after a failed reload. */
  readonly data: T | undefined;
  readonly error: MessageKey | null;
  /** The load was refused because the session ended. */
  readonly expired?: boolean;
}

export interface Resource<T> {
  state(): ResourceState<T>;
  reload(): Promise<void>;
  subscribe(listener: () => void): () => void;
}

export function createResource<T>(load: () => Promise<T>): Resource<T> {
  let state: ResourceState<T> = { status: 'loading', data: undefined, error: null };
  let latest = 0;
  const listeners = new Set<() => void>();
  const publish = (next: ResourceState<T>) => {
    state = next;
    for (const listener of listeners) listener();
  };
  return {
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    async reload() {
      const request = ++latest;
      publish({ ...state, status: 'loading', error: null });
      try {
        const data = await load();
        if (request === latest) publish({ status: 'ready', data, error: null });
      } catch (error) {
        if (request === latest)
          publish({
            status: 'error',
            data: state.data,
            error: errorKey(error, 'load'),
            expired: error instanceof ApplianceApiError && error.status === 401,
          });
      }
    },
  };
}

export type MutationPhase = 'idle' | 'queued' | 'updating' | 'success' | 'error' | 'uncertain';
export interface MutationState {
  readonly phase: MutationPhase;
  readonly message: MessageKey | null;
}
export const IDLE: MutationState = { phase: 'idle', message: null };

export interface MutationQueue {
  state(): MutationState;
  /** Resolves true when the server confirmed the change. */
  run(change: () => Promise<unknown>): Promise<boolean>;
  subscribe(listener: () => void): () => void;
  /** An expired session sends the person back to sign in. */
  readonly pending: () => number;
}

export function createMutationQueue(options: {
  /** Reads the confirmed state again after every outcome. */
  reconcile: () => Promise<unknown>;
  onSessionExpired?: () => void;
}): MutationQueue {
  let state = IDLE;
  let tail: Promise<unknown> = Promise.resolve();
  let pending = 0;
  const listeners = new Set<() => void>();
  const publish = (next: MutationState) => {
    state = next;
    for (const listener of listeners) listener();
  };
  return {
    state: () => state,
    pending: () => pending,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    run(change) {
      pending += 1;
      if (pending > 1) publish({ phase: 'queued', message: 'appliance.admin.queued' });
      const result = tail.then(async () => {
        publish({ phase: 'updating', message: 'appliance.admin.updating' });
        let next: MutationState = { phase: 'success', message: 'appliance.admin.saved' };
        try {
          await change();
        } catch (error) {
          if (error instanceof ApplianceApiError && error.status === 401)
            options.onSessionExpired?.();
          next = {
            phase: error instanceof ApplianceApiError && !error.uncertain ? 'error' : 'uncertain',
            message: errorKey(error, 'change'),
          };
        }
        // Also after success: the server is the source of the confirmed values.
        await options.reconcile().catch(() => undefined);
        pending -= 1;
        publish(next);
        return next.phase === 'success';
      });
      tail = result;
      return result;
    },
  };
}

const ERROR_KEYS: Readonly<Record<string, MessageKey>> = {
  revision_conflict: 'appliance.admin.errorConflict',
  conflict: 'appliance.admin.errorConflict',
  uncertain: 'appliance.admin.errorUncertain',
  forbidden: 'appliance.admin.errorForbidden',
  rate_limited: 'appliance.admin.errorRateLimited',
  duplicate: 'appliance.admin.errorDuplicate',
  not_found: 'appliance.admin.errorNotFound',
  weak_password: 'appliance.admin.errorWeakPassword',
  invalid_password: 'appliance.admin.errorPassword',
  invalid_code: 'appliance.admin.errorCode',
  no_space: 'appliance.admin.errorNoSpace',
  backup_conflict: 'appliance.admin.errorBackupRunning',
  invalid_input: 'appliance.admin.errorRecipient',
  last_admin: 'appliance.admin.errorLastAdmin',
  last_tenant_admin: 'appliance.admin.errorLastAdmin',
  break_glass: 'appliance.admin.errorBreakGlass',
  not_tested: 'appliance.admin.errorNotTested',
  discovery_failed: 'appliance.admin.errorDiscovery',
  discovery_incomplete: 'appliance.admin.errorDiscovery',
  invalid_provider: 'appliance.admin.errorInvalid',
  invalid_request: 'appliance.admin.errorInvalid',
  issuer_immutable: 'appliance.admin.errorInvalid',
};

export function errorKey(error: unknown, during: 'load' | 'change'): MessageKey {
  const fallback: MessageKey =
    during === 'load' ? 'appliance.admin.loadFailed' : 'appliance.admin.errorGeneric';
  if (!(error instanceof ApplianceApiError))
    return during === 'load' ? fallback : 'appliance.admin.errorUncertain';
  return (
    ERROR_KEYS[error.code] ??
    (error.uncertain && during === 'change' ? 'appliance.admin.errorUncertain' : fallback)
  );
}

export const ADMIN_SECTIONS = [
  'account',
  'status',
  'backups',
  'tenants',
  'users',
  'members',
  'serviceAccounts',
  'providers',
  'sessions',
  'audit',
  'security',
] as const;
export type AdminSection = (typeof ADMIN_SECTIONS)[number];

/** What each role may open; the server enforces the same matrix. */
export function adminSections(viewer: {
  applianceAdmin: boolean;
  tenants: readonly { role?: string }[];
}): AdminSection[] {
  if (viewer.applianceAdmin) return [...ADMIN_SECTIONS];
  const tenantAdmin = viewer.tenants.some((tenant) => tenant.role === 'tenant-admin');
  return tenantAdmin
    ? ['account', 'members', 'serviceAccounts', 'audit', 'security']
    : ['account', 'security'];
}
