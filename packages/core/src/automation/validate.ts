import type { AutomationAction, EngineCapabilities } from '../api/engine-api';
import { validateTemplate } from './templates';

export type AutomationTriggerKind = 'trap' | 'watch';

/** The fields each trigger provides to templates; anything else cannot render. */
export const TEMPLATE_FIELDS: Record<AutomationTriggerKind, readonly string[]> = {
  trap: [
    'trap.id',
    'trap.oid',
    'trap.name',
    'trap.sourceAddress',
    'trap.sourcePort',
    'trap.version',
    'trap.receivedAt',
    'trap.severity',
    'trap.sysUpTime',
  ],
  watch: [
    'watch.id',
    'watch.name',
    'watch.seriesId',
    'watch.operator',
    'watch.threshold',
    'watch.transition',
    'watch.sampledAt',
    'watch.rawValue',
    'watch.value',
  ],
};

function templatesOf(action: AutomationAction): string[] {
  switch (action.kind) {
    case 'notify':
      return [action.titleTemplate, action.bodyTemplate];
    case 'email':
      return [...action.to, action.subjectTemplate, action.bodyTemplate];
    case 'command':
    case 'shell':
      return Object.values(action.arguments);
    default:
      return [];
  }
}

const CAPABILITY = {
  notify: 'notify',
  sound: 'sound',
  email: 'smtp',
  'forward-trap': 'trapForward',
  command: 'commandDirect',
  shell: 'commandShell',
} as const;

export interface ActionValidationContext {
  trigger: AutomationTriggerKind;
  capabilities?: EngineCapabilities;
  /** Returns the kind of an existing, enabled profile. */
  profileKind?: (id: string) => string | undefined;
}

/** Throws on the first action that could never run, so it is refused at save time. */
export function validateActions(
  actions: readonly AutomationAction[],
  context: ActionValidationContext,
): void {
  const fields = new Set(TEMPLATE_FIELDS[context.trigger]);
  for (const action of actions) {
    if (action.enabled === false || action.importRequired === true) continue;
    const fail = (reason: string): never => {
      throw new Error(`Invalid ${action.kind} action: ${reason}`);
    };
    if (!(action.kind in CAPABILITY)) fail('unknown action kind.');
    for (const template of templatesOf(action)) {
      for (const field of validateTemplate(template)) {
        if (!fields.has(field)) fail(`unknown field {{${field}}} for a ${context.trigger} trigger.`);
      }
    }
    if (action.kind === 'email') {
      if (!action.profileId) fail('an SMTP profile is required.');
      if (!action.to.length) fail('a recipient is required.');
    }
    if (action.kind === 'forward-trap') {
      if (context.trigger !== 'trap') fail('only received traps can be forwarded.');
      if (!action.agentId) fail('a destination agent is required.');
    }
    const capability = context.capabilities?.[CAPABILITY[action.kind]];
    if (capability && capability.state !== 'available') fail(capability.reason);
    if (context.profileKind) {
      const expected =
        action.kind === 'email'
          ? ['smtp', action.profileId]
          : action.kind === 'command'
            ? ['command-template', action.templateId]
            : action.kind === 'shell'
              ? ['shell-script', action.scriptId]
              : null;
      if (expected && context.profileKind(expected[1]!) !== expected[0]) {
        fail(`the selected ${expected[0]} profile does not exist or is disabled.`);
      }
    }
  }
}
