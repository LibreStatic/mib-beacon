import type { TrapQuery, TrapRecord } from '@mibbeacon/core/client';

/** How many traps one page of the inbox loads. */
export const TRAP_PAGE_SIZE = 500;
/** Live traps beyond this are dropped from memory; they stay stored and can be paged back. */
export const TRAP_LIVE_WINDOW = 1_000;

const includes = (haystack: string | undefined, needle: string) =>
  Boolean(haystack?.toLowerCase().includes(needle));

/** Mirrors the engine's stored-trap query, so live traps respect the active filter. */
export function matchesTrapQuery(record: TrapRecord, query: TrapQuery): boolean {
  const term = (value: string | undefined) => value?.trim().toLowerCase() ?? '';
  if (query.from !== undefined && record.receivedAt < query.from) return false;
  if (query.to !== undefined && record.receivedAt > query.to) return false;
  if (query.version !== undefined && record.version !== query.version) return false;
  if (query.severity !== undefined && record.severity !== query.severity) return false;
  if (query.unread !== undefined && query.unread !== !record.readAt) return false;
  const source = term(query.source);
  if (source && !record.sourceAddress.toLowerCase().startsWith(source)) return false;
  const trap = term(query.trap);
  if (trap && !includes(record.trapOid, trap) && !includes(record.trapName, trap)) return false;
  const text = term(query.text);
  if (text && !includes(JSON.stringify(record.varbinds), text)) return false;
  const search = term(query.search);
  if (
    search &&
    !includes(record.trapOid, search) &&
    !includes(record.trapName, search) &&
    !includes(record.sourceAddress, search) &&
    !includes(JSON.stringify(record.varbinds), search)
  ) {
    return false;
  }
  return true;
}
