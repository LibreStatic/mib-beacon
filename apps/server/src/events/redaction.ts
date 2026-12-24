/**
 * What a reader who may not manage agents receives. Device data stays; the credentials
 * inside it are masked. Applied to socket results and events, API responses, and exports.
 */
import { MASKED_EXPORT_PREFIX, maskSnmpCommunityHex } from '@mibbeacon/core';

export const MASK = '********';
/** snmpTrapCommunity.0, which proxies add to forwarded notifications. */
const TRAP_COMMUNITY_OID = '1.3.6.1.6.3.18.1.4.0';
const SECRET_KEY =
  /^(community|communities|authkey|privkey|password|passphrase|secret|secretref|clientsecret|privatekey|token|apikey|authorization|cookie|headers)$/i;
const EXPORT_HANDLE_METHODS = new Set(['packets.export.readChunk', 'packets.export.dispose']);

function maskAll(value: unknown): unknown {
  if (typeof value === 'string') return value ? MASK : value;
  if (Array.isArray(value)) return value.map(maskAll);
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, maskAll(item)]));
  return value;
}

/** A deep copy of an engine value with credentials masked. */
export function maskSecrets<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item) => maskSecrets(item)) as T;
  if (!value || typeof value !== 'object') return value;
  const record = value as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(record))
    result[key] = SECRET_KEY.test(key) ? maskAll(item) : maskSecrets(item);
  // A trap's security name is its community, except for SNMPv3 (version 3).
  if (typeof record.securityName === 'string' && record.version !== 3) result.securityName = MASK;
  if (typeof record.rawPduHex === 'string')
    result.rawPduHex = maskSnmpCommunityHex(record.rawPduHex);
  // Captured packets; a varbind's own `rawHex` is a value and has no direction.
  if (typeof record.rawHex === 'string' && typeof record.direction === 'string')
    result.rawHex = maskSnmpCommunityHex(record.rawHex);
  if (record.oid === TRAP_COMMUNITY_OID)
    for (const key of ['value', 'rawValue', 'rawHex', 'formattedValue'])
      if (key in record) result[key] = MASK;
  return result as T;
}

/**
 * The arguments to run a reader's call with, or null when the call is not theirs to make:
 * an export prepared with communities in it is only for those who may manage agents.
 */
export function readerArguments(method: string, args: readonly unknown[]): unknown[] | null {
  if (method === 'packets.export.create') return [{ maskCommunities: true }];
  // Or a search would reveal, one character at a time, what the answer masks.
  if (method === 'traps.query')
    return [{ ...(args[0] as object | undefined), hideTrapCommunity: true }, ...args.slice(1)];
  if (EXPORT_HANDLE_METHODS.has(method) && !String(args[0]).startsWith(MASKED_EXPORT_PREFIX))
    return null;
  return [...args];
}

export function maskResult(method: string, value: unknown): unknown {
  // Already bytes of a masked file.
  if (method === 'packets.export.readChunk') return value;
  // A JSON document inside a string.
  if (method === 'automation.runs.export' && typeof value === 'string') {
    try {
      return JSON.stringify(maskSecrets(JSON.parse(value)));
    } catch {
      return '[]';
    }
  }
  return maskSecrets(value);
}
