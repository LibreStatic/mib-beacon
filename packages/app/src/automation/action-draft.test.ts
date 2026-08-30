import { describe, expect, it } from 'vitest';
import { actionDefaults, addAction, applyActionSaveSuccess, createActionDraftState, isActionDraftDirty, markActionSaveUncertain, moveAction, removeAction } from './action-draft';

describe('automation action draft', () => {
  it('preserves stable IDs through add/remove/reorder and dirty state', () => {
    let state = createActionDraftState([actionDefaults('notify', 'a'), actionDefaults('sound', 'b')], 3);
    state = moveAction(state, 'a', 1);
    expect(state.draft.map((action) => action.id)).toEqual(['b', 'a']);
    state = addAction(state, actionDefaults('command', 'c'));
    expect(state.draft.map((action) => action.id)).toEqual(['b', 'a', 'c']);
    expect(isActionDraftDirty(state)).toBe(true);
    state = removeAction(state, 'b');
    expect(state.draft.map((action) => action.id)).toEqual(['a', 'c']);
  });

  it('ignores stale save responses and keeps uncertainty visible', () => {
    const state = createActionDraftState([actionDefaults('notify', 'a')], 4);
    const dirty = addAction(state, actionDefaults('sound', 'b'));
    expect(applyActionSaveSuccess(dirty, [actionDefaults('notify', 'server')], 3)).toBe(dirty);
    expect(markActionSaveUncertain(dirty).phase).toBe('uncertain');
    expect(applyActionSaveSuccess(dirty, [actionDefaults('notify', 'server')], 5)).toMatchObject({ phase: 'success', revision: 5 });
  });

  it('rejects duplicate IDs', () => {
    expect(() => createActionDraftState([actionDefaults('notify', 'same'), actionDefaults('sound', 'same')])).toThrow('Duplicate');
  });
});
