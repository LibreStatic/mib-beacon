/** Retention and completeness rules for Query results. */
export const QUERY_RESULT_LIMIT_KEY = 'mibbeacon:query:result-limit';
/** The engine's own default walk cap. */
export const DEFAULT_QUERY_RESULT_LIMIT = 100_000;
export const MIN_QUERY_RESULT_LIMIT = 100;
export const MAX_QUERY_RESULT_LIMIT = 1_000_000;

export function parseQueryResultLimit(value: string | number | null | undefined): number {
  const parsed = Math.trunc(Number(value));
  if (!value || !Number.isFinite(parsed)) return DEFAULT_QUERY_RESULT_LIMIT;
  return Math.max(MIN_QUERY_RESULT_LIMIT, Math.min(MAX_QUERY_RESULT_LIMIT, parsed));
}

/** Why the retained rows are not the whole answer, if they are not. */
export type QueryResultGap = 'limit' | 'error' | 'cancelled';

export function retainResults<T>(
  current: T[],
  batch: readonly T[],
  limit: number,
): { results: T[]; dropped: boolean } {
  const room = Math.max(0, limit - current.length);
  if (batch.length <= room) return { results: current.concat(batch), dropped: false };
  return { results: room ? current.concat(batch.slice(0, room)) : current, dropped: true };
}
