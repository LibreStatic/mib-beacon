import type { AutomationAction } from '@mibbeacon/core';

export type ActionDraftPhase = 'idle' | 'queued' | 'updating' | 'success' | 'error' | 'uncertain' | 'conflict';

export interface ActionDraftState {
  confirmed: AutomationAction[];
  draft: AutomationAction[];
  revision: number;
  phase: ActionDraftPhase;
  error?: string;
}

export function validateActionIds(actions: readonly AutomationAction[]): void {
  const ids = new Set<string>();
  for (const action of actions) {
    if (!action.id.trim()) throw new Error('Automation action IDs cannot be empty.');
    if (ids.has(action.id)) throw new Error(`Duplicate automation action ID: ${action.id}`);
    ids.add(action.id);
  }
}

export function createActionDraftState(actions: readonly AutomationAction[] = [], revision = 0): ActionDraftState {
  const confirmed = [...actions];
  validateActionIds(confirmed);
  return { confirmed, draft: [...confirmed], revision, phase: 'idle' };
}

export function actionDefaults(kind: AutomationAction['kind'], id: string): AutomationAction {
  switch (kind) {
    case 'notify': return { id, kind, titleTemplate: 'MIB Beacon notification', bodyTemplate: '{{trap.oid}}' };
    case 'sound': return { id, kind, soundId: 'default', repeat: 1 };
    case 'email': return { id, kind, profileId: '', to: [], subjectTemplate: '{{trap.name}}', bodyTemplate: '{{trap.oid}}' };
    case 'forward-trap': return { id, kind, agentId: '', mode: 'trap' };
    case 'command': return { id, kind, templateId: '', arguments: {} };
    case 'shell': return { id, kind, scriptId: '', arguments: {} };
  }
}

export function updateDraft(state: ActionDraftState, actions: readonly AutomationAction[]): ActionDraftState {
  validateActionIds(actions);
  return { ...state, draft: [...actions], phase: state.phase === 'success' ? 'idle' : state.phase, error: undefined };
}

export function addAction(state: ActionDraftState, action: AutomationAction, index = state.draft.length): ActionDraftState {
  if (state.draft.some((item) => item.id === action.id)) throw new Error(`Duplicate automation action ID: ${action.id}`);
  const draft = [...state.draft];
  draft.splice(Math.max(0, Math.min(index, draft.length)), 0, action);
  return updateDraft(state, draft);
}

export function removeAction(state: ActionDraftState, id: string): ActionDraftState {
  return updateDraft(state, state.draft.filter((action) => action.id !== id));
}

export function moveAction(state: ActionDraftState, id: string, toIndex: number): ActionDraftState {
  const fromIndex = state.draft.findIndex((action) => action.id === id);
  if (fromIndex < 0) return state;
  const draft = [...state.draft];
  const [action] = draft.splice(fromIndex, 1);
  draft.splice(Math.max(0, Math.min(toIndex, draft.length)), 0, action!);
  return updateDraft(state, draft);
}

export function isActionDraftDirty(state: ActionDraftState): boolean {
  return JSON.stringify(state.confirmed) !== JSON.stringify(state.draft);
}

export function markActionSaveQueued(state: ActionDraftState): ActionDraftState {
  return { ...state, phase: 'queued', error: undefined };
}

export function markActionSaveUpdating(state: ActionDraftState): ActionDraftState {
  return { ...state, phase: 'updating', error: undefined };
}

export function applyActionSaveSuccess(
  state: ActionDraftState,
  confirmed: readonly AutomationAction[],
  revision: number,
): ActionDraftState {
  if (revision < state.revision) return state;
  validateActionIds(confirmed);
  const next = [...confirmed];
  return { confirmed: next, draft: [...next], revision, phase: 'success' };
}

export function applyActionSaveError(state: ActionDraftState, error: string): ActionDraftState {
  return { ...state, phase: 'error', error };
}

export function markActionSaveUncertain(state: ActionDraftState, error = 'Save outcome is unknown.'): ActionDraftState {
  return { ...state, phase: 'uncertain', error };
}

export function reconcileActionDraft(state: ActionDraftState, confirmed: readonly AutomationAction[], revision: number): ActionDraftState {
  if (revision < state.revision) return state;
  validateActionIds(confirmed);
  const next = [...confirmed];
  return { confirmed: next, draft: [...next], revision, phase: 'idle' };
}
