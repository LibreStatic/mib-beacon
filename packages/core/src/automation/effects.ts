import type { CommandRunner } from '@mibbeacon/transport';
import type {
  AgentSpec,
  DecodedVarbind,
  NotificationPayload,
  SnmpVarbindInput,
} from '../snmp/types';
import { inferWireType } from '../snmp/wire-types';
import {
  createDirectInvocation,
  createShellInvocation,
  type CommandPolicyOptions,
} from './command-policy';
import { AutomationActionError } from './executors';
import type { AutomationProfile, AutomationSettings } from './types';

const SYS_UPTIME_OID = '1.3.6.1.2.1.1.3.0';
const SNMP_TRAP_OID = '1.3.6.1.6.3.1.1.4.1.0';
export const COMMAND_TIMEOUT_MS = 30_000;

/** The parts of a received trap that forwarding needs; kept in the run snapshot. */
export interface ForwardTrapSource {
  trapOid?: string;
  upTime?: number;
  varbinds: Pick<DecodedVarbind, 'oid' | 'typeName' | 'value' | 'rawValue' | 'rawHex'>[];
}

export function forwardPayload(
  source: ForwardTrapSource,
  kind: 'trap' | 'inform',
): NotificationPayload {
  return {
    kind,
    trapOid: source.trapOid || '1.3.6.1.6.3.1.1.5.1',
    ...(source.upTime === undefined ? {} : { upTime: source.upTime }),
    varbinds: source.varbinds
      .filter(({ oid }) => oid !== SYS_UPTIME_OID && oid !== SNMP_TRAP_OID)
      .map((varbind): SnmpVarbindInput => {
        const type = inferWireType(varbind.typeName);
        return varbind.rawHex && /octet|string/i.test(varbind.typeName)
          ? { oid: varbind.oid, type, value: varbind.rawHex.replace(/\s+/g, ''), encoding: 'hex' }
          : { oid: varbind.oid, type, value: String(varbind.rawValue ?? varbind.value) };
      }),
  };
}

export function createTrapForwarder(dependencies: {
  resolveAgent: (agentId: string) => Promise<AgentSpec>;
  send: (target: AgentSpec, payload: NotificationPayload) => Promise<unknown>;
}): (snapshot: Record<string, unknown>) => Promise<void> {
  return async (snapshot) => {
    const trap = snapshot.trap as ForwardTrapSource | undefined;
    if (!trap) throw new AutomationActionError('FORWARD_SOURCE', 'No received trap to forward.');
    let target: AgentSpec;
    try {
      target = await dependencies.resolveAgent(String(snapshot.agentId ?? ''));
    } catch (error) {
      throw new AutomationActionError(
        'FORWARD_TARGET',
        error instanceof Error ? error.message : String(error),
      );
    }
    // A send error is ambiguous (an inform may have arrived), so it is not retried.
    await dependencies.send(
      target,
      forwardPayload(trap, snapshot.mode === 'inform' ? 'inform' : 'trap'),
    );
  };
}

export function createCommandEffect(dependencies: {
  commands: CommandRunner;
  host: CommandPolicyOptions['host'];
  workspace: string;
  settings: () => AutomationSettings;
  profile: (id: string) => AutomationProfile | null;
}): (kind: 'command' | 'shell', snapshot: Record<string, unknown>) => Promise<void> {
  return async (kind, snapshot) => {
    const settings = dependencies.settings();
    const options: CommandPolicyOptions = {
      host: dependencies.host,
      workspace: dependencies.workspace,
      directActionsEnabled: settings.commandActionsEnabled,
      shellActionsEnabled: settings.shellActionsEnabled,
      applianceAdmin: dependencies.host === 'appliance',
    };
    let invocation;
    try {
      if (kind === 'command') {
        const profile = dependencies.profile(String(snapshot.templateId ?? ''));
        const config = profile?.kind === 'command-template' ? profile.config : undefined;
        invocation = createDirectInvocation(
          profile?.id ?? '',
          (snapshot.arguments ?? {}) as Record<string, string>,
          {
            ...options,
            allowedTemplates:
              profile && typeof config?.executable === 'string'
                ? [
                    {
                      id: profile.id,
                      executable: config.executable,
                      fixedArgs: Array.isArray(config.fixedArgs) ? config.fixedArgs.map(String) : [],
                      enabled: profile.enabled,
                    },
                  ]
                : [],
          },
        );
      } else {
        const profile = dependencies.profile(String(snapshot.scriptId ?? ''));
        const script = profile?.config.script;
        invocation = createShellInvocation(
          String(snapshot.scriptId ?? ''),
          (snapshot.environment ?? {}) as Record<string, string>,
          options,
        );
        if (profile?.kind !== 'shell-script' || !profile.enabled || typeof script !== 'string') {
          throw new Error('Shell script profile does not exist or is disabled.');
        }
        invocation = { ...invocation, command: script };
      }
    } catch (error) {
      throw new AutomationActionError(
        'COMMAND_REFUSED',
        error instanceof Error ? error.message : String(error),
      );
    }
    let result;
    try {
      result = await dependencies.commands.run(invocation.command, invocation.args, {
        kind: invocation.kind,
        cwd: invocation.cwd,
        env: invocation.env,
        timeoutMs: COMMAND_TIMEOUT_MS,
        maxOutputBytes: 16 * 1024,
      });
    } catch (error) {
      throw new AutomationActionError(
        'COMMAND_SPAWN',
        error instanceof Error ? error.message : String(error),
      );
    }
    // Not a definite failure: the command may have done its work before it was stopped.
    if (result.timedOut) throw new Error('Command exceeded its time limit; its outcome is unknown.');
    if (result.signal) throw new Error(`Command was terminated by ${result.signal}.`);
    if (result.exitCode !== 0) {
      throw new AutomationActionError('COMMAND_FAILED', `Command exited with ${result.exitCode}.`);
    }
  };
}
