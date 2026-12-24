import type { CommandKind } from '@mibbeacon/transport';

export interface CommandTemplate {
  id: string;
  executable: string;
  fixedArgs: string[];
  enabled: boolean;
}

export interface CommandPolicyOptions {
  host:
    | 'desktop-embedded'
    | 'desktop-daemon'
    | 'android'
    | 'ios'
    | 'appliance'
    | 'cli-local'
    | 'cli-remote';
  directActionsEnabled?: boolean;
  shellActionsEnabled?: boolean;
  applianceAdmin?: boolean;
  allowedTemplates?: readonly CommandTemplate[];
  workspace: string;
}

export interface CommandInvocation {
  kind: CommandKind;
  command: string;
  args: string[];
  cwd: string;
  env: Record<string, string>;
}

const safeKey = /^[A-Za-z_][A-Za-z0-9_]*$/;
const secretKey = /(secret|password|token|community|authkey|privkey|credential)/i;

/** Variables that change how the process or the shell loads and runs code. */
const reservedKey = /^(PATH|HOME|SHELL|IFS|ENV|BASH_ENV|SHELLOPTS|BASHOPTS|LD_.*|DYLD_.*|NODE_.*)$/i;

function assertSafeArguments(values: Record<string, string>): void {
  for (const [key, value] of Object.entries(values)) {
    if (
      !safeKey.test(key) ||
      reservedKey.test(key) ||
      secretKey.test(key) ||
      secretKey.test(value) ||
      /[\r\n\0]/.test(value)
    ) {
      throw new Error(`Unsafe command argument: ${key}`);
    }
  }
}

export function createDirectInvocation(
  templateId: string,
  values: Record<string, string>,
  options: CommandPolicyOptions,
): CommandInvocation {
  if (!options.directActionsEnabled) throw new Error('Direct command actions are disabled.');
  if (options.host === 'android' || options.host === 'ios' || options.host === 'cli-remote') {
    throw new Error('Direct command actions are unavailable on this host.');
  }
  assertSafeArguments(values);
  // Values come from received data: they must not be read as options.
  for (const [key, value] of Object.entries(values)) {
    if (value.startsWith('-')) throw new Error(`Unsafe command argument: ${key}`);
  }
  const template = options.allowedTemplates?.find((candidate) => candidate.id === templateId);
  if (!template || !template.enabled)
    throw new Error(`Command template is not allowlisted: ${templateId}`);
  return {
    kind: 'direct',
    command: template.executable,
    args: [...template.fixedArgs, ...Object.values(values)],
    cwd: options.workspace,
    env: {},
  };
}

export function createShellInvocation(
  scriptId: string,
  environment: Record<string, string>,
  options: CommandPolicyOptions,
): CommandInvocation {
  if (!options.shellActionsEnabled || !options.applianceAdmin || options.host !== 'appliance') {
    throw new Error('Shell script actions require an appliance administrator switch.');
  }
  assertSafeArguments(environment);
  if (!scriptId || scriptId.includes('/') || scriptId.includes('\\')) {
    throw new Error('Shell script must be selected by ID.');
  }
  return {
    kind: 'shell',
    command: scriptId,
    args: [],
    cwd: options.workspace,
    env: { ...environment },
  };
}
