import type { AutomationAction, TrapRuleActions } from '../api/engine-api';

export interface ActionMigrationResult {
  actions: TrapRuleActions;
  diagnostics: string[];
}

type ActionIdFactory = (kind: string, index: number) => string;

function defaultActionId(kind: string): string {
  const random = globalThis.crypto?.randomUUID?.();
  return `automation-${kind}-${random ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`;
}

function validAction(value: unknown): value is AutomationAction {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const action = value as Record<string, unknown>;
  return typeof action.id === 'string' && typeof action.kind === 'string';
}

/** Converts legacy v1 trap-rule action fields into a safe, ordered v2 list. */
export function normalizeTrapRuleActions(
  value: unknown,
  idFactory: ActionIdFactory = (kind) => defaultActionId(kind),
): ActionMigrationResult {
  const raw = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const diagnostics: string[] = [];
  const severity = raw.severity === 'info' || raw.severity === 'warning' || raw.severity === 'critical' ? raw.severity : undefined;
  const color = typeof raw.color === 'string' ? raw.color : undefined;
  // An action list is version 2 even when the caller omits the marker; reading it
  // as a legacy shape would silently drop every action.
  if (raw.version === 2 || (raw.version === undefined && Array.isArray(raw.actions))) {
    const actions: AutomationAction[] = [];
    const seen = new Set<string>();
    if (!Array.isArray(raw.actions)) diagnostics.push('Version-2 action list is malformed.');
    const candidates = Array.isArray(raw.actions) ? raw.actions : [];
    for (const [index, candidate] of candidates.entries()) {
      if (!validAction(candidate)) {
        diagnostics.push(`Action ${index + 1} is malformed and was disabled.`);
        continue;
      }
      if (seen.has(candidate.id)) throw new Error(`Duplicate automation action ID: ${candidate.id}`);
      seen.add(candidate.id);
      actions.push(candidate);
    }
    return {
      actions: {
        ...(severity ? { severity } : {}),
        ...(color ? { color } : {}),
        version: 2,
        actions,
        notify: actions.some((action) => action.enabled !== false && action.kind === 'notify'),
      },
      diagnostics,
    };
  }

  const actions: AutomationAction[] = [];
  const addDisabled = (kind: AutomationAction['kind'], index: number, extra: Record<string, unknown>) => {
    actions.push({
      id: idFactory(kind, index),
      kind,
      enabled: false,
      importRequired: true,
      ...extra,
    } as AutomationAction);
    diagnostics.push(`Legacy ${kind} action requires import/configuration and remains disabled.`);
  };
  if (raw.notify === true) {
    actions.push({
      id: idFactory('notify', actions.length),
      kind: 'notify',
      titleTemplate: 'MIB Beacon notification',
      bodyTemplate: '{{trap.oid}}',
    });
  }
  if (raw.sound === true) addDisabled('sound', actions.length, { soundId: 'legacy', repeat: 1 });
  if (raw.exec && typeof raw.exec === 'object') {
    addDisabled('command', actions.length, { templateId: 'legacy', arguments: {} });
  }
  if (raw.forward && typeof raw.forward === 'object') {
    addDisabled('forward-trap', actions.length, { agentId: 'legacy', mode: 'trap' });
  }
  return {
    actions: {
      ...(severity ? { severity } : {}),
      ...(color ? { color } : {}),
      version: 2,
      actions,
      notify: actions.some((action) => action.enabled !== false && action.kind === 'notify'),
    },
    diagnostics,
  };
}
