import { describe, expect, it } from 'vitest';
import { normalizeTrapRuleActions } from '../automation/action-migration';
import type { TrapRecord } from '../snmp/receiver';
import { buildTrapAutomationRuns, evaluateTrapRules, matchesTrapRule } from './rules';

const trap: TrapRecord = {
  id: 'trap-1',
  receivedAt: 1,
  sourceAddress: '192.0.2.45',
  sourcePort: 1234,
  version: 1,
  pduType: 167,
  trapOid: '1.3.6.1.6.3.1.1.5.3',
  varbinds: [
    { oid: '1.3.6.1.2.1.2.2.1.8.7', name: 'ifOperStatus.7', type: 2, typeName: 'Integer', value: 'down', isError: false },
  ],
};

describe('trap rules', () => {
  it('migrates legacy action fields to ordered disabled-safe v2 actions', () => {
    const result = normalizeTrapRuleActions(
      {
        severity: 'critical',
        color: '#f00',
        notify: true,
        sound: true,
        exec: { command: 'rm -rf /' },
        forward: { host: '203.0.113.4' },
      },
      (kind, index) => `${kind}-${index}`,
    );
    expect(result.actions).toMatchObject({ version: 2, severity: 'critical', notify: true });
    expect(result.actions.actions).toHaveLength(4);
    expect(result.actions.actions?.slice(1).every((action) => action.enabled === false)).toBe(true);
    expect(result.diagnostics).toHaveLength(3);
  });

  it('rejects duplicate version-2 action IDs and disables malformed entries', () => {
    expect(() =>
      normalizeTrapRuleActions({
        version: 2,
        actions: [
          { id: 'same', kind: 'notify', titleTemplate: 'a', bodyTemplate: 'b' },
          { id: 'same', kind: 'sound', soundId: 'x', repeat: 1 },
        ],
      }),
    ).toThrow('Duplicate automation action ID: same');
    const result = normalizeTrapRuleActions({ version: 2, actions: [null] });
    expect(result.actions.actions).toEqual([]);
    expect(result.diagnostics[0]).toContain('malformed');
  });

  it('matches OID globs, IPv4 prefixes, and case-insensitive varbind substrings', () => {
    expect(
      matchesTrapRule(
        {
          trapOidGlob: '1.3.6.1.6.3.1.1.5.*',
          sourcePrefixes: ['192.0.2.0/24'],
          varbindSubstrings: ['OPERSTATUS', 'down'],
        },
        trap,
      ),
    ).toBe(true);
    expect(matchesTrapRule({ sourcePrefixes: ['198.51.100.0/24'] }, trap)).toBe(false);
  });

  it('merges enabled matches in priority order and collects notification actions', () => {
    const result = evaluateTrapRules(
      [
        {
          id: 'low', name: 'Low', enabled: true, priority: 20, condition: {},
          actions: { severity: 'critical', notify: true }, createdAt: 1, updatedAt: 1,
        },
        {
          id: 'high', name: 'High', enabled: true, priority: 10, condition: {},
          actions: { severity: 'warning', color: '#f59e0b' }, createdAt: 1, updatedAt: 1,
        },
        {
          id: 'off', name: 'Off', enabled: false, priority: 1, condition: {},
          actions: { notify: true }, createdAt: 1, updatedAt: 1,
        },
      ],
      trap,
    );
    expect(result.matchedRuleIds).toEqual(['high', 'low']);
    expect(result.actions).toEqual({ severity: 'critical', color: '#f59e0b', notify: true });
    expect(result.notifyRules.map(({ id }) => id)).toEqual(['low']);
    expect(result.matchedRules.map(({ id }) => id)).toEqual(['high', 'low']);
  });

  it('builds one safe durable run per enabled v2 action without raw varbinds', () => {
    const result = buildTrapAutomationRuns(trap, {
      matchedRules: [{
        id: 'rule-1', name: 'Alert', enabled: true, priority: 1, condition: {},
        actions: {
          version: 2,
          actions: [
            { id: 'notify-1', kind: 'notify', titleTemplate: 'Trap {{trap.oid}}', bodyTemplate: 'from {{trap.sourceAddress}}' },
            { id: 'disabled', kind: 'sound', enabled: false, soundId: 'x', repeat: 1 },
            { id: 'import', kind: 'command', importRequired: true, templateId: 'x', arguments: {} },
          ],
        },
        createdAt: 1, updatedAt: 1,
      }],
    });
    expect(result.errors).toEqual([]);
    expect(result.runs).toMatchObject([{
      trigger: { kind: 'trap-rule', trapId: 'trap-1', ruleId: 'rule-1' },
      actionId: 'notify-1', actionKind: 'notify',
      snapshot: { title: 'Trap 1.3.6.1.6.3.1.1.5.3', body: 'from 192.0.2.45' },
    }]);
    expect(JSON.stringify(result.runs)).not.toContain('down');
  });
});
