import { describe, expect, it } from 'vitest';
import type { TrapRule } from '@mibbeacon/core/client';
import { trapRuleActions, trapRulePatchMatchesDraft } from './trap-rule-actions';

const rule = (patch: Partial<TrapRule> = {}): TrapRule => ({
  id: 'rule-1',
  name: 'CPU',
  enabled: true,
  priority: 10,
  condition: { trapOidGlob: '*' },
  actions: {
    severity: 'warning',
    color: '#f59e0b',
    notify: true,
    version: 2,
    actions: [
      {
        id: 'notify-1',
        kind: 'notify',
        titleTemplate: 'Trap',
        bodyTemplate: '{{trap.oid}}',
      },
    ],
  },
  createdAt: 1,
  updatedAt: 2,
  ...patch,
});

describe('trap rule action draft helpers', () => {
  it('clones nested action data before editing', () => {
    const source = rule();
    const actions = trapRuleActions(source);
    expect(actions).toEqual(source.actions.actions);
    expect(actions).not.toBe(source.actions.actions);
  });

  it('uses the authoritative update timestamp as the edit guard', () => {
    const draft = rule({ actions: { ...rule().actions, actions: trapRuleActions(rule()) } });
    expect(trapRulePatchMatchesDraft(rule(), draft)).toBe(true);
    expect(
      trapRulePatchMatchesDraft(
        rule({ updatedAt: 3 }),
        draft,
      ),
    ).toBe(false);
    expect(
      trapRulePatchMatchesDraft(
        rule(),
        rule({
          actions: {
            ...rule().actions,
            actions: [
              {
                id: 'notify-1',
                kind: 'notify',
                titleTemplate: 'Changed',
                bodyTemplate: '{{trap.oid}}',
              },
            ],
          },
        }),
      ),
    ).toBe(false);
  });
});
