import type { TrapRule, TrapRuleActions, TrapRuleCondition } from '../api/engine-api';
import type { AutomationRunInput } from '../automation/types';
import { renderAction } from '../automation/templates';
import type { TrapRecord } from '../snmp/receiver';

export interface TrapRuleEvaluation {
  matchedRuleIds: string[];
  actions: TrapRuleActions;
  notifyRules: TrapRule[];
  matchedRules: TrapRule[];
}

export function matchesTrapRule(condition: TrapRuleCondition, trap: TrapRecord): boolean {
  if (condition.trapOidGlob && !globMatches(condition.trapOidGlob, trap.trapOid ?? '')) return false;
  if (
    condition.sourcePrefixes?.length &&
    !condition.sourcePrefixes.some((prefix) => addressMatchesPrefix(trap.sourceAddress, prefix))
  ) {
    return false;
  }
  if (condition.varbindSubstrings?.length) {
    const haystack = trap.varbinds
      .map((varbind) => `${varbind.name ?? ''} ${varbind.oid} ${String(varbind.value)}`)
      .join('\n')
      .toLocaleLowerCase();
    if (!condition.varbindSubstrings.every((needle) => haystack.includes(needle.toLocaleLowerCase()))) {
      return false;
    }
  }
  return true;
}

export function evaluateTrapRules(rules: readonly TrapRule[], trap: TrapRecord): TrapRuleEvaluation {
  const matched = rules
    .filter((rule) => rule.enabled && matchesTrapRule(rule.condition, trap))
    .sort((left, right) => left.priority - right.priority || left.name.localeCompare(right.name));
  const actions: TrapRuleActions = {};
  for (const rule of matched) {
    if (rule.actions.severity !== undefined) actions.severity = rule.actions.severity;
    if (rule.actions.color !== undefined) actions.color = rule.actions.color;
    if (
      rule.actions.notify ||
      rule.actions.actions?.some((action) => action.enabled !== false && action.kind === 'notify')
    ) {
      actions.notify = true;
    }
  }
  return {
    matchedRuleIds: matched.map(({ id }) => id),
    actions,
    notifyRules: matched.filter((rule) => rule.actions.notify),
    matchedRules: matched,
  };
}

export interface TrapAutomationBuildResult {
  runs: AutomationRunInput[];
  /** `run` lets a render failure be recorded in the run history. */
  errors: { ruleId: string; actionId: string; message: string; run: AutomationRunInput }[];
}

/**
 * Builds durable trap-action work without carrying raw varbind values or
 * credentials into the queue. Template failures are isolated per action so a
 * malformed action cannot prevent the trap from being stored or other actions
 * from running.
 */
export function buildTrapAutomationRuns(
  record: TrapRecord,
  evaluation: Pick<TrapRuleEvaluation, 'matchedRules'>,
): TrapAutomationBuildResult {
  const context = {
    trap: {
      id: record.id,
      oid: record.trapOid ?? '',
      name: record.trapName ?? '',
      sourceAddress: record.sourceAddress,
      sourcePort: record.sourcePort,
      // The protocol number (0, 1, 3) means nothing in a message, so templates get the name.
      version: record.version === 0 ? 'v1' : record.version === 1 ? 'v2c' : record.version === 3 ? 'v3' : 'raw',
      receivedAt: record.receivedAt,
      severity: record.severity ?? '',
      sysUpTime: record.sysUpTime ?? '',
    },
  };
  const runs: AutomationRunInput[] = [];
  const errors: TrapAutomationBuildResult['errors'] = [];
  for (const rule of evaluation.matchedRules) {
    for (const [actionOrdinal, action] of (rule.actions.actions ?? []).entries()) {
      if (action.enabled === false || action.importRequired === true) continue;
      const run: AutomationRunInput = {
        trigger: { kind: 'trap-rule', trapId: record.id, ruleId: rule.id },
        actionId: action.id,
        actionKind: action.kind,
        actionOrdinal,
        snapshot: {},
      };
      try {
        const snapshot = renderAction(action, context);
        // Forwarding needs the notification itself, not only the action settings.
        if (action.kind === 'forward-trap') {
          snapshot.trap = {
            trapOid: record.trapOid,
            upTime: record.sysUpTime,
            varbinds: record.varbinds.map(({ oid, typeName, value, rawValue, rawHex }) => ({
              oid,
              typeName,
              value,
              rawValue,
              rawHex,
            })),
          };
        }
        runs.push({ ...run, snapshot });
      } catch (error) {
        errors.push({
          ruleId: rule.id,
          actionId: action.id,
          message: error instanceof Error ? error.message : String(error),
          run,
        });
      }
    }
  }
  return { runs, errors };
}

function globMatches(pattern: string, value: string): boolean {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`, 'i').test(value);
}

function addressMatchesPrefix(address: string, prefix: string): boolean {
  const [network, bitsText] = prefix.split('/');
  if (bitsText === undefined) return address.toLocaleLowerCase().startsWith(prefix.toLocaleLowerCase());
  const bits = Number(bitsText);
  const addressV4 = ipv4(address);
  const networkV4 = ipv4(network ?? '');
  if (addressV4 === null || networkV4 === null || !Number.isInteger(bits) || bits < 0 || bits > 32) {
    return address.toLocaleLowerCase().startsWith((network ?? '').toLocaleLowerCase());
  }
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (addressV4 & mask) === (networkV4 & mask);
}

function ipv4(value: string): number | null {
  const parts = value.split('.');
  if (parts.length !== 4) return null;
  const octets = parts.map(Number);
  if (octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return null;
  return (((octets[0]! << 24) | (octets[1]! << 16) | (octets[2]! << 8) | octets[3]!) >>> 0);
}
