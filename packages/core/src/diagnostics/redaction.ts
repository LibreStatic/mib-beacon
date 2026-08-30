export type RedactionCategory = 'secret' | 'network' | 'filesystem' | 'identity' | 'command';

export interface RedactionOptions {
  /** Explicitly preserve identifiers only when the user opts in per category. */
  preserve?: Partial<Record<RedactionCategory, boolean>>;
}

export interface RedactionResult<T> {
  value: T;
  counts: Record<RedactionCategory, number>;
}

const SENSITIVE_KEY = /(secret|password|token|cookie|authorization|community|authkey|privkey|privatekey|credential)/i;
const COMMAND_KEY = /(command|script|executable|argv|argument)/i;
const NETWORK_KEY = /(ip|address|hostname|host|mac|source|destination|endpoint|url)/i;
const FILESYSTEM_KEY = /(path|file|directory|cwd|workspace|home)/i;
const IDENTITY_KEY = /(username|user|email|account|tenant|owner)/i;

function emptyCounts(): Record<RedactionCategory, number> {
  return { secret: 0, network: 0, filesystem: 0, identity: 0, command: 0 };
}

function marker(category: RedactionCategory): string {
  return `[REDACTED:${category}]`;
}

function shouldPreserve(options: RedactionOptions, category: RedactionCategory): boolean {
  return options.preserve?.[category] === true;
}

function classifyKey(key: string): RedactionCategory | undefined {
  if (SENSITIVE_KEY.test(key)) return 'secret';
  if (COMMAND_KEY.test(key)) return 'command';
  if (NETWORK_KEY.test(key)) return 'network';
  if (FILESYSTEM_KEY.test(key)) return 'filesystem';
  if (IDENTITY_KEY.test(key)) return 'identity';
  return undefined;
}

function redactedString(
  input: string,
  key: string | undefined,
  options: RedactionOptions,
  counts: Record<RedactionCategory, number>,
): string {
  const category = key ? classifyKey(key) : undefined;
  if (category && !shouldPreserve(options, category)) {
    counts[category]++;
    return marker(category);
  }
  let value = input;
  if (!shouldPreserve(options, 'secret')) {
    const before = value;
    value = value
      .replace(
        /\b(?:community|authKey|privKey|password|token|cookie|secret|credential)\b\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;}]+)/gi,
        (match) => match.replace(/(?:"[^"]*"|'[^']*'|[^\s,;}]+)$/, marker('secret')),
      )
      .replace(/([?&](?:token|password|secret|key|community|auth)=[^&\s]+)/gi, (_match) => marker('secret'))
      .replace(/(https?:\/\/)([^\s/@:]+)(?::[^\s/@]*)?@/gi, `$1${marker('secret')}@`)
      .replace(/\b(?:Bearer|Basic)\s+[A-Za-z0-9+/=_-]+/gi, (match) => `${match.split(/\s+/, 1)[0]} ${marker('secret')}`);
    if (value !== before) counts.secret++;
  }
  if (!shouldPreserve(options, 'network')) {
    const before = value;
    value = value
      .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, marker('network'))
      .replace(/\b[0-9a-f]{2}(?::[0-9a-f]{2}){5}\b/gi, marker('network'))
      .replace(/\b(?:[0-9a-f]{1,4}:){1,7}(?::[0-9a-f]{1,4})?\b/gi, marker('network'));
    if (value !== before) counts.network++;
  }
  if (!shouldPreserve(options, 'filesystem')) {
    const before = value;
    value = value.replace(/(?:\/home\/|\/Users\/|[A-Za-z]:\\Users\\)[^\s/`"']+/g, marker('filesystem'));
    if (value !== before) counts.filesystem++;
  }
  if (!shouldPreserve(options, 'identity')) {
    const before = value;
    value = value.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, marker('identity'));
    if (value !== before) counts.identity++;
  }
  return value;
}

function walk(
  value: unknown,
  key: string | undefined,
  options: RedactionOptions,
  counts: Record<RedactionCategory, number>,
): unknown {
  if (typeof value === 'string') return redactedString(value, key, options, counts);
  if (Array.isArray(value)) return value.map((item) => walk(item, undefined, options, counts));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([childKey, child]) => [childKey, walk(child, childKey, options, counts)]),
    );
  }
  return value;
}

export function redactDiagnostics<T>(value: T, options: RedactionOptions = {}): RedactionResult<T> {
  const counts = emptyCounts();
  return { value: walk(value, undefined, options, counts) as T, counts };
}

export function scanForCanaries(serialized: string, canaries: readonly string[]): string[] {
  return canaries.filter((canary) => canary.length > 0 && serialized.includes(canary));
}

export function assertNoCanaries(serialized: string, canaries: readonly string[]): void {
  const leaked = scanForCanaries(serialized, canaries);
  if (leaked.length) throw new Error(`Diagnostic redaction canary survived: ${leaked.join(', ')}`);
}
