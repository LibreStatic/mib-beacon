import type { AutomationAction, CapabilityAvailability } from '@mibbeacon/core/client';
import { translateNow } from '../i18n/runtime';

export type ActionDraftSaveState =
  'idle' | 'queued' | 'updating' | 'success' | 'error' | 'uncertain' | 'conflict';

/** Kept as a compatibility alias for callers that describe the state as a phase. */
export type ActionDraftPhase = ActionDraftSaveState;

export interface RemoteDraft<T> {
  confirmed: T;
  draft: T;
  revision: number;
  saveState: ActionDraftSaveState;
  error?: string;
}

export interface ActionValidationIssue {
  actionId?: string;
  /** Some engine adapters call the identifier simply `id`. */
  id?: string;
  field?: string;
  code?: string;
  message: string;
}

export type ActionValidationMessages = Record<string, string[]>;

export interface ActionDraftState extends RemoteDraft<AutomationAction[]> {
  /** Compatibility field used by the first draft model implementation. */
  phase: ActionDraftPhase;
  validation: ActionValidationMessages;
  /** Monotonic local request sequence; it is not the server revision. */
  requestId: number;
  activeRequestId?: number;
  /** Snapshot submitted by the active request, used to protect newer edits. */
  activeSubmitted?: AutomationAction[];
}

export type LegacyAutomationAction = {
  id?: string | null;
  kind: AutomationAction['kind'];
  [key: string]: unknown;
};

export type ActionIdFactory = (kind: AutomationAction['kind'], index: number) => string;

type ActionCapabilityKey =
  'notify' | 'sound' | 'smtp' | 'trapForward' | 'commandDirect' | 'commandShell';

const CAPABILITY_BY_KIND: Record<AutomationAction['kind'], ActionCapabilityKey> = {
  notify: 'notify',
  sound: 'sound',
  email: 'smtp',
  'forward-trap': 'trapForward',
  command: 'commandDirect',
  shell: 'commandShell',
};

const CAPABILITY_LABELS = {
  notify: 'automationUi.capNotifications',
  sound: 'automationUi.capSound',
  smtp: 'automationUi.capSmtp',
  trapForward: 'automationUi.capForward',
  commandDirect: 'automationUi.capDirect',
  commandShell: 'automationUi.capShell',
} as const satisfies Record<ActionCapabilityKey, string>;

function cloneAction(action: AutomationAction): AutomationAction {
  switch (action.kind) {
    case 'email':
      return { ...action, to: [...action.to] };
    case 'command':
    case 'shell':
      return { ...action, arguments: { ...action.arguments } };
    default:
      return { ...action };
  }
}

function cloneActions(actions: readonly AutomationAction[]): AutomationAction[] {
  return actions.map(cloneAction);
}

function equalActions(
  left: readonly AutomationAction[],
  right: readonly AutomationAction[],
): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function withSaveState(
  state: ActionDraftState,
  saveState: ActionDraftSaveState,
  extra: Partial<ActionDraftState> = {},
): ActionDraftState {
  return { ...state, ...extra, saveState, phase: saveState };
}

function defaultActionId(kind: AutomationAction['kind'], index: number): string {
  const random = globalThis.crypto?.randomUUID?.();
  return `automation-${kind}-${index + 1}-${random ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`;
}

export function validateActionIds(actions: readonly AutomationAction[]): void {
  const ids = new Set<string>();
  for (const action of actions) {
    if (!action.id.trim()) throw new Error(translateNow('automationUi.emptyIds'));
    if (ids.has(action.id))
      throw new Error(translateNow('automationUi.duplicateId', { id: action.id }));
    ids.add(action.id);
  }
}

/**
 * Adds stable IDs to actions loaded from a pre-v2 payload. Existing non-empty
 * IDs are retained, so reordering a migrated list cannot change its identity.
 */
export function migrateLegacyActionIds(
  actions: readonly LegacyAutomationAction[],
  idFactory: ActionIdFactory = defaultActionId,
): AutomationAction[] {
  const migrated = actions.map((action, index) => ({
    ...action,
    id:
      typeof action.id === 'string' && action.id.trim() ? action.id : idFactory(action.kind, index),
  })) as AutomationAction[];
  validateActionIds(migrated);
  return migrated.map(cloneAction);
}

/** Alias retained for callers that use the model's older terminology. */
export const normalizeActionIds = migrateLegacyActionIds;

export function createActionDraftState(
  actions: readonly AutomationAction[] = [],
  revision = 0,
): ActionDraftState {
  const confirmed = cloneActions(actions);
  validateActionIds(confirmed);
  return {
    confirmed,
    draft: cloneActions(confirmed),
    revision,
    saveState: 'idle',
    phase: 'idle',
    validation: {},
    requestId: 0,
  };
}

export function actionDefaults(
  kind: AutomationAction['kind'],
  id: string,
  trigger: 'trap' | 'watch' = 'trap',
): AutomationAction {
  const watch = trigger === 'watch';
  const subject = watch ? '{{watch.name}}' : '{{trap.name}}';
  const body = watch ? translateNow('automationUi.watchBody') : '{{trap.oid}}';
  switch (kind) {
    case 'notify':
      return {
        id,
        kind,
        titleTemplate: translateNow('automationUi.defaultNotifyTitle'),
        bodyTemplate: body,
      };
    case 'sound':
      return { id, kind, soundId: 'default', repeat: 1 };
    case 'email':
      return {
        id,
        kind,
        profileId: '',
        to: [],
        subjectTemplate: subject,
        bodyTemplate: body,
      };
    case 'forward-trap':
      return { id, kind, agentId: '', mode: 'trap' };
    case 'command':
      return { id, kind, templateId: '', arguments: {} };
    case 'shell':
      return { id, kind, scriptId: '', arguments: {} };
  }
}

export function validateAutomationAction(action: AutomationAction): string[] {
  const errors: string[] = [];
  if (!action.id.trim()) errors.push(translateNow('automationUi.errActionId'));
  switch (action.kind) {
    case 'notify':
      if (!action.titleTemplate.trim()) errors.push(translateNow('automationUi.errNotifyTitle'));
      if (!action.bodyTemplate.trim()) errors.push(translateNow('automationUi.errNotifyBody'));
      break;
    case 'sound':
      if (!action.soundId.trim()) errors.push(translateNow('automationUi.errSound'));
      if (![1, 2, 3].includes(action.repeat)) errors.push(translateNow('automationUi.errRepeat'));
      break;
    case 'email':
      if (!action.profileId.trim()) errors.push(translateNow('automationUi.errSmtp'));
      if (!action.to.length) errors.push(translateNow('automationUi.errRecipient'));
      if (action.to.some((address) => !/^\S+@\S+\.\S+$/.test(address)))
        errors.push(translateNow('automationUi.errEmails'));
      if (!action.subjectTemplate.trim()) errors.push(translateNow('automationUi.errSubject'));
      if (!action.bodyTemplate.trim()) errors.push(translateNow('automationUi.errEmailBody'));
      break;
    case 'forward-trap':
      if (!action.agentId.trim()) errors.push(translateNow('automationUi.errAgent'));
      break;
    case 'command':
      if (!action.templateId.trim()) errors.push(translateNow('automationUi.errTemplate'));
      break;
    case 'shell':
      if (!action.scriptId.trim()) errors.push(translateNow('automationUi.errScript'));
      break;
  }
  return errors;
}

/** True when an enabled action would be rejected on save. */
export function hasActionErrors(actions: readonly AutomationAction[]): boolean {
  return actions.some(
    (action) => action.enabled !== false && validateAutomationAction(action).length > 0,
  );
}

export function updateDraft(
  state: ActionDraftState,
  actions: readonly AutomationAction[],
): ActionDraftState {
  validateActionIds(actions);
  const draft = cloneActions(actions);
  const phase =
    state.saveState === 'success' || state.saveState === 'conflict' ? 'idle' : state.saveState;
  return {
    ...state,
    draft,
    phase,
    saveState: phase,
    validation: {},
    error: undefined,
  };
}

export function updateAction(
  state: ActionDraftState,
  id: string,
  update: (action: AutomationAction) => AutomationAction,
): ActionDraftState {
  const index = state.draft.findIndex((action) => action.id === id);
  if (index < 0) return state;
  const draft = cloneActions(state.draft);
  draft[index] = update(cloneAction(draft[index]!));
  return updateDraft(state, draft);
}

export function addAction(
  state: ActionDraftState,
  action: AutomationAction,
  index = state.draft.length,
): ActionDraftState {
  if (state.draft.some((item) => item.id === action.id))
    throw new Error(translateNow('automationUi.duplicateId', { id: action.id }));
  const draft = cloneActions(state.draft);
  draft.splice(Math.max(0, Math.min(index, draft.length)), 0, cloneAction(action));
  return updateDraft(state, draft);
}

export function removeAction(state: ActionDraftState, id: string): ActionDraftState {
  return updateDraft(
    state,
    state.draft.filter((action) => action.id !== id),
  );
}

export function moveAction(state: ActionDraftState, id: string, toIndex: number): ActionDraftState {
  const fromIndex = state.draft.findIndex((action) => action.id === id);
  if (fromIndex < 0) return state;
  const draft = cloneActions(state.draft);
  const [action] = draft.splice(fromIndex, 1);
  draft.splice(Math.max(0, Math.min(toIndex, draft.length)), 0, action!);
  return updateDraft(state, draft);
}

export function isActionDraftDirty(state: ActionDraftState): boolean {
  return !equalActions(state.confirmed, state.draft);
}

export function mapActionValidationErrors(
  issues: readonly ActionValidationIssue[],
): ActionValidationMessages {
  const mapped: ActionValidationMessages = {};
  for (const issue of issues) {
    const actionId = issue.actionId ?? issue.id ?? '_global';
    const message = issue.field ? `${issue.field}: ${issue.message}` : issue.message;
    (mapped[actionId] ??= []).push(message);
  }
  return mapped;
}

/** Alias for engine adapters that name the operation after its output shape. */
export const mapValidationErrorsByActionId = mapActionValidationErrors;

export function applyActionValidation(
  state: ActionDraftState,
  issues: readonly ActionValidationIssue[],
): ActionDraftState {
  const validation = mapActionValidationErrors(issues);
  return {
    ...state,
    validation,
    error: issues.length ? Object.values(validation).flat().join(' ') : undefined,
    saveState: issues.length ? 'error' : state.saveState,
    phase: issues.length ? 'error' : state.phase,
  };
}

export function beginActionSave(state: ActionDraftState): {
  state: ActionDraftState;
  requestId: number;
  expectedRevision: number;
  actions: AutomationAction[];
} {
  const requestId = state.requestId + 1;
  const actions = cloneActions(state.draft);
  return {
    state: withSaveState(state, 'updating', {
      requestId,
      activeRequestId: requestId,
      activeSubmitted: cloneActions(actions),
      error: undefined,
    }),
    requestId,
    expectedRevision: state.revision,
    actions,
  };
}

export function markActionSaveQueued(state: ActionDraftState): ActionDraftState {
  return withSaveState(state, 'queued', { error: undefined });
}

export function markActionSaveUpdating(state: ActionDraftState): ActionDraftState {
  return withSaveState(state, 'updating', { error: undefined });
}

function isStaleResponse(state: ActionDraftState, revision: number, requestId?: number): boolean {
  return (
    revision < state.revision || (requestId !== undefined && requestId !== state.activeRequestId)
  );
}

export function applyActionSaveSuccess(
  state: ActionDraftState,
  confirmed: readonly AutomationAction[],
  revision: number,
  requestId?: number,
): ActionDraftState {
  if (isStaleResponse(state, revision, requestId)) return state;
  validateActionIds(confirmed);
  const next = cloneActions(confirmed);
  const hasNewerDraft =
    state.activeSubmitted !== undefined && !equalActions(state.draft, state.activeSubmitted);
  return {
    ...state,
    confirmed: next,
    draft: hasNewerDraft ? cloneActions(state.draft) : cloneActions(next),
    revision,
    phase: hasNewerDraft ? 'idle' : 'success',
    saveState: hasNewerDraft ? 'idle' : 'success',
    validation: {},
    error: undefined,
    activeRequestId: undefined,
    activeSubmitted: undefined,
  };
}

export function applyActionSaveError(
  state: ActionDraftState,
  error: string,
  requestId?: number,
): ActionDraftState {
  if (requestId !== undefined && requestId !== state.activeRequestId) return state;
  const hasNewerDraft =
    state.activeSubmitted !== undefined && !equalActions(state.draft, state.activeSubmitted);
  return withSaveState(state, 'error', {
    draft: hasNewerDraft ? cloneActions(state.draft) : cloneActions(state.confirmed),
    error,
    activeRequestId: undefined,
    activeSubmitted: undefined,
  });
}

export function markActionSaveUncertain(
  state: ActionDraftState,
  error = translateNow('automationUi.saveOutcomeUnknown'),
): ActionDraftState {
  return withSaveState(state, 'uncertain', { error });
}

/** Keeps the server value and the local value side-by-side after a CAS conflict. */
export function applyActionSaveConflict(
  state: ActionDraftState,
  confirmed: readonly AutomationAction[],
  revision: number,
  error = translateNow('automationUi.actionsChanged'),
  requestId?: number,
): ActionDraftState {
  if (isStaleResponse(state, revision, requestId)) return state;
  validateActionIds(confirmed);
  return withSaveState(state, 'conflict', {
    confirmed: cloneActions(confirmed),
    draft: cloneActions(state.draft),
    revision,
    error,
    activeRequestId: undefined,
    activeSubmitted: undefined,
  });
}

/** Reload choice for a CAS conflict: discard local edits in favor of authority. */
export function reloadActionDraft(state: ActionDraftState): ActionDraftState {
  return {
    ...state,
    draft: cloneActions(state.confirmed),
    saveState: 'idle',
    phase: 'idle',
    error: undefined,
    validation: {},
  };
}

/** Reapply choice for a CAS conflict: keep local edits and submit them anew. */
export function reapplyActionDraft(state: ActionDraftState): ActionDraftState {
  return {
    ...state,
    draft: cloneActions(state.draft),
    saveState: 'idle',
    phase: 'idle',
    error: undefined,
    validation: {},
  };
}

export function reconcileActionDraft(
  state: ActionDraftState,
  confirmed: readonly AutomationAction[],
  revision: number,
): ActionDraftState {
  if (revision < state.revision) return state;
  validateActionIds(confirmed);
  const next = cloneActions(confirmed);
  return {
    ...state,
    confirmed: next,
    draft: cloneActions(next),
    revision,
    phase: 'idle',
    saveState: 'idle',
    error: undefined,
    validation: {},
    activeRequestId: undefined,
    activeSubmitted: undefined,
  };
}

export function actionCapability(kind: AutomationAction['kind']): ActionCapabilityKey | null {
  return CAPABILITY_BY_KIND[kind] ?? null;
}

export function actionCapabilityMessage(
  kind: AutomationAction['kind'],
  availability?: CapabilityAvailability,
): string | undefined {
  const capability = actionCapability(kind);
  if (!capability || !availability || availability.state === 'available') return undefined;
  const label = translateNow(CAPABILITY_LABELS[capability]);
  if (availability.state === 'requires-configuration')
    return translateNow('automationUi.needsConfig', { label, reason: availability.reason });
  const unavailable = translateNow('automationUi.capUnavailable', {
    label,
    reason: availability.reason,
  });
  return availability.alternative
    ? `${unavailable} ${translateNow('automationUi.alternative', { alternative: availability.alternative })}`
    : unavailable;
}
