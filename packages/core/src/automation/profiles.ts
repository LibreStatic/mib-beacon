import type { AutomationAction, EngineCapabilities } from '../api/engine-api';
import { renderAction } from './templates';
import type { AutomationProfile, AutomationProfileDraft, AutomationRunInput } from './types';

type ProfileInput = Pick<AutomationProfile | AutomationProfileDraft, 'kind' | 'config'>;

function requireText(value: unknown, message: string): void {
  if (typeof value !== 'string' || !value.trim()) throw new Error(message);
}

/** Refuses a profile that could not run on this host, or has its switch off. */
export function checkAutomationProfile(
  profile: ProfileInput,
  capabilities: EngineCapabilities,
): void {
  const config = profile.config ?? {};
  const requireCapability = (key: 'smtp' | 'commandDirect' | 'commandShell') => {
    const capability = capabilities[key];
    if (capability.state !== 'available') throw new Error(capability.reason);
  };
  switch (profile.kind) {
    case 'smtp': {
      requireCapability('smtp');
      const message = 'SMTP host, port, username, and password are required.';
      requireText(config.host, message);
      requireText(config.username, message);
      const port = config.port;
      if (typeof port !== 'number' || !Number.isInteger(port) || port < 1 || port > 65_535) {
        throw new Error(message);
      }
      if (typeof config.secure !== 'boolean') throw new Error('SMTP TLS mode is required.');
      if (config.ca !== undefined && typeof config.ca !== 'string') {
        throw new Error('The SMTP CA certificate must be PEM text.');
      }
      return;
    }
    case 'command-template':
      requireCapability('commandDirect');
      requireText(config.executable, 'A command template needs an executable path.');
      if (!/^(\/|[A-Za-z]:\\)/.test(config.executable as string)) {
        throw new Error('The executable must be an absolute path.');
      }
      if (
        config.fixedArgs !== undefined &&
        (!Array.isArray(config.fixedArgs) ||
          config.fixedArgs.some((arg) => typeof arg !== 'string'))
      ) {
        throw new Error('Fixed arguments must be a list of strings.');
      }
      return;
    case 'shell-script':
      requireCapability('commandShell');
      requireText(config.script, 'A shell script profile needs a script.');
      return;
    default:
  }
}

const SAMPLE = {
  trap: {
    id: 'test',
    oid: '1.3.6.1.6.3.1.1.5.3',
    name: 'linkDown',
    sourceAddress: '192.0.2.10',
    sourcePort: 162,
    version: 'v2c',
    receivedAt: 0,
    severity: 'warning',
    sysUpTime: 100,
  },
  watch: {
    id: 'test',
    name: 'Test watch',
    seriesId: 'test',
    operator: '>',
    threshold: 1,
    transition: 'entered',
    sampledAt: 0,
    rawValue: '2',
    value: 2,
  },
};

/** A run for the "test action" button, built from a synthetic trigger. */
export function buildTestRun(
  action: AutomationAction,
  trigger: 'trap' | 'watch',
): AutomationRunInput {
  const snapshot = renderAction({ ...action, enabled: true }, { [trigger]: SAMPLE[trigger] });
  return {
    trigger:
      trigger === 'trap'
        ? { kind: 'trap-rule', trapId: 'test', ruleId: 'test' }
        : { kind: 'watch-transition', watchId: 'test', transition: 'entered' },
    actionId: action.id,
    actionKind: action.kind,
    actionOrdinal: 0,
    snapshot:
      action.kind === 'forward-trap'
        ? {
            ...snapshot,
            trap: { trapOid: SAMPLE.trap.oid, upTime: SAMPLE.trap.sysUpTime, varbinds: [] },
          }
        : snapshot,
  };
}
