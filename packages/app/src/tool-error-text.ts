import { translateNow } from './i18n/runtime';
import type { MessageKey } from './i18n';

/** Errors of the discovery and reachability engine; the captured part stays as sent. */
const KNOWN: readonly [RegExp, MessageKey, readonly string[]][] = [
  [/^Invalid IPv4 CIDR: (.*)$/, 'toolScreens.invalidCidr', ['target']],
  [/^Invalid IPv4 range: (.*)$/, 'toolScreens.invalidRange', ['target']],
  [/^Invalid or empty IPv4 target: (.*)$/, 'toolScreens.emptyTarget', ['target']],
  [/^Invalid IPv4 address: (.*)$/, 'toolScreens.invalidAddress', ['target']],
  [
    /^Discovery target has (\d+) hosts and exceeds the (\d+) host limit$/,
    'toolScreens.tooManyHosts',
    ['total', 'limit'],
  ],
  [/^Reachability target contains invalid characters$/, 'toolScreens.invalidReachTarget', []],
];

/** Translated sentence for a known engine error; anything else is returned unchanged. */
export function toolErrorText(message: string): string {
  for (const [pattern, key, names] of KNOWN) {
    const match = pattern.exec(message);
    if (match) {
      return translateNow(
        key,
        Object.fromEntries(names.map((name, index) => [name, match[index + 1]!])),
      );
    }
  }
  return message;
}
