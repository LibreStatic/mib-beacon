import { describe, expect, it } from 'vitest';
import {
  actionCapabilityMessage,
  actionDefaults,
  addAction,
  applyActionSaveConflict,
  applyActionSaveSuccess,
  applyActionValidation,
  beginActionSave,
  createActionDraftState,
  isActionDraftDirty,
  mapActionValidationErrors,
  migrateLegacyActionIds,
  moveAction,
  reapplyActionDraft,
  reloadActionDraft,
  removeAction,
  validateAutomationAction,
} from './action-draft';

describe('automation action draft', () => {
  it('keeps per-kind defaults explicit and preserves stable IDs through reorder', () => {
    const kinds = ['notify', 'sound', 'email', 'forward-trap', 'command', 'shell'] as const;
    const defaults = kinds.map((kind, index) => actionDefaults(kind, `action-${index}`));
    expect(defaults).toMatchObject([
      { id: 'action-0', kind: 'notify', titleTemplate: 'MIB Beacon notification' },
      { id: 'action-1', kind: 'sound', soundId: 'default', repeat: 1 },
      { id: 'action-2', kind: 'email', profileId: '', to: [] },
      { id: 'action-3', kind: 'forward-trap', agentId: '', mode: 'trap' },
      { id: 'action-4', kind: 'command', templateId: '', arguments: {} },
      { id: 'action-5', kind: 'shell', scriptId: '', arguments: {} },
    ]);

    let state = createActionDraftState(defaults.slice(0, 2), 3);
    state = moveAction(state, 'action-0', 1);
    state = addAction(state, defaults[2]!);
    expect(state.draft.map((action) => action.id)).toEqual(['action-1', 'action-0', 'action-2']);
    expect(isActionDraftDirty(state)).toBe(true);
    state = removeAction(state, 'action-1');
    expect(state.draft.map((action) => action.id)).toEqual(['action-0', 'action-2']);
  });

  it('clones the confirmed snapshot and keeps confirmed/draft separate', () => {
    const original = actionDefaults('email', 'mail');
    original.to.push('ops@example.test');
    const state = createActionDraftState([original], 7);
    expect(state.confirmed).not.toBe(state.draft);
    expect(state.confirmed[0]).not.toBe(state.draft[0]);
    expect(state.confirmed[0]).toMatchObject({ to: ['ops@example.test'] });
    expect(
      (state.draft[0] as Extract<(typeof state.draft)[number], { kind: 'email' }>).to,
    ).not.toBe(original.to);
  });

  it('maps server validation by action ID and exposes per-kind local errors', () => {
    expect(
      mapActionValidationErrors([
        { actionId: 'mail', field: 'to', message: 'Recipient rejected.' },
        { id: 'mail', message: 'SMTP profile is disabled.' },
        { message: 'Rule is invalid.' },
      ]),
    ).toEqual({
      mail: ['to: Recipient rejected.', 'SMTP profile is disabled.'],
      _global: ['Rule is invalid.'],
    });
    expect(validateAutomationAction(actionDefaults('email', 'mail'))).toEqual([
      'An SMTP profile is required.',
      'At least one recipient is required.',
    ]);
    expect(validateAutomationAction(actionDefaults('command', 'cmd'))).toContain(
      'An allowlisted command template is required.',
    );
  });

  it('migrates missing legacy IDs once and preserves them across reorder', () => {
    const migrated = migrateLegacyActionIds(
      [
        { kind: 'notify', titleTemplate: 'Title', bodyTemplate: 'Body' },
        { id: 'legacy-sound', kind: 'sound', soundId: 'beep', repeat: 1 },
      ],
      (kind, index) => `migrated-${kind}-${index}`,
    );
    expect(migrated.map((action) => action.id)).toEqual(['migrated-notify-0', 'legacy-sound']);
    expect(
      migrateLegacyActionIds([...migrated].reverse(), (kind, index) => `new-${kind}-${index}`),
    ).toMatchObject([{ id: 'legacy-sound' }, { id: 'migrated-notify-0' }]);
    expect(() =>
      migrateLegacyActionIds(
        [
          { kind: 'notify', titleTemplate: 'A', bodyTemplate: 'B' },
          { kind: 'sound', soundId: 'beep', repeat: 1 },
        ],
        () => 'same',
      ),
    ).toThrow('Duplicate');
  });

  it('carries the CAS revision and rejects stale save responses', () => {
    const initial = createActionDraftState([actionDefaults('notify', 'a')], 4);
    const first = beginActionSave(initial);
    const second = beginActionSave(first.state);
    expect(first.expectedRevision).toBe(4);
    expect(
      applyActionSaveSuccess(second.state, [actionDefaults('notify', 'stale')], 5, first.requestId),
    ).toBe(second.state);
    const saved = applyActionSaveSuccess(
      second.state,
      [actionDefaults('notify', 'server')],
      5,
      second.requestId,
    );
    expect(saved).toMatchObject({ revision: 5, saveState: 'success', phase: 'success' });
    expect(saved.draft[0]?.id).toBe('server');
  });

  it('keeps newer local edits when an older save succeeds', () => {
    const initial = createActionDraftState([actionDefaults('notify', 'a')]);
    const request = beginActionSave(initial);
    const edited = {
      ...request.state,
      draft: [actionDefaults('notify', 'newer-local')],
    };
    const saved = applyActionSaveSuccess(
      edited,
      [actionDefaults('notify', 'server')],
      1,
      request.requestId,
    );
    expect(saved.draft[0]?.id).toBe('newer-local');
    expect(saved.confirmed[0]?.id).toBe('server');
    expect(isActionDraftDirty(saved)).toBe(true);
  });

  it('keeps both sides visible on CAS conflict and offers reload/reapply choices', () => {
    const initial = createActionDraftState([actionDefaults('notify', 'local')], 2);
    const conflict = applyActionSaveConflict(
      initial,
      [actionDefaults('notify', 'remote')],
      3,
      'Revision conflict.',
    );
    expect(conflict).toMatchObject({
      saveState: 'conflict',
      phase: 'conflict',
      error: 'Revision conflict.',
    });
    expect(conflict.confirmed[0]?.id).toBe('remote');
    expect(conflict.draft[0]?.id).toBe('local');
    expect(reloadActionDraft(conflict).draft[0]?.id).toBe('remote');
    expect(reapplyActionDraft(conflict).draft[0]?.id).toBe('local');
  });

  it('restores confirmed values for authoritative validation rejection', () => {
    const state = createActionDraftState([actionDefaults('notify', 'confirmed')]);
    const rejected = applyActionValidation(
      { ...state, draft: [actionDefaults('notify', 'draft')] },
      [{ actionId: 'draft', message: 'Invalid template.' }],
    );
    expect(rejected).toMatchObject({ saveState: 'error', phase: 'error' });
    expect(rejected.validation).toEqual({ draft: ['Invalid template.'] });
  });

  it('explains capability gates without treating them as ordinary validation errors', () => {
    expect(
      actionCapabilityMessage('email', {
        state: 'unavailable',
        reason: 'SMTP is appliance-only.',
        alternative: 'Use an appliance runtime.',
      }),
    ).toBe(
      'SMTP delivery unavailable: SMTP is appliance-only. Alternative: Use an appliance runtime.',
    );
    expect(
      actionCapabilityMessage('shell', {
        state: 'requires-configuration',
        reason: 'Enable shell actions.',
        settingsTarget: 'security',
      }),
    ).toBe('Shell actions needs configuration: Enable shell actions.');
    expect(actionCapabilityMessage('notify', { state: 'available' })).toBeUndefined();
  });
});
