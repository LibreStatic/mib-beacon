import type { AutomationAction, TrapRule } from '@mibbeacon/core/client';

export function trapRuleActions(rule: Pick<TrapRule, 'actions'>): AutomationAction[] {
  return (rule.actions.actions ?? []).map((action) => ({
    ...action,
    ...(action.kind === 'email' ? { to: [...action.to] } : {}),
    ...(action.kind === 'command' || action.kind === 'shell'
      ? { arguments: { ...action.arguments } }
      : {}),
  }));
}

export function trapRulePatchMatchesDraft(rule: TrapRule, draft: TrapRule): boolean {
  return (
    rule.updatedAt === draft.updatedAt &&
    JSON.stringify({ ...rule, updatedAt: undefined }) ===
      JSON.stringify({ ...draft, updatedAt: undefined })
  );
}
