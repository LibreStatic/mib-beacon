import { describe, expect, it, vi } from 'vitest';
import type { EngineAPI, TrapQuery, TrapRecord } from '@mibbeacon/core/client';
import { loadMoreTrapRecords, queryAllTraps } from './actions';
import { matchesTrapQuery, TRAP_LIVE_WINDOW } from './trap-query';
import { useAppStore } from './store';

const trap = (id: string, patch: Partial<TrapRecord> = {}): TrapRecord => ({
  id,
  receivedAt: 1_000,
  sourceAddress: '192.0.2.1',
  sourcePort: 162,
  version: 1,
  pduType: 167,
  trapName: 'linkDown',
  trapOid: '1.3.6.1.6.3.1.1.5.3',
  varbinds: [],
  ...patch,
});

describe('trap record pagination', () => {
  it('reads every stored match for export and appends older pages on demand', async () => {
    const all = Array.from({ length: 6_200 }, (_, index) => ({
      id: `t${index}`,
      receivedAt: 100_000 - index,
    })) as TrapRecord[];
    const query = vi.fn(async (request: TrapQuery) =>
      all
        .filter((item) => request.to === undefined || item.receivedAt <= request.to)
        .slice(request.offset ?? 0, (request.offset ?? 0) + (request.limit ?? 200)),
    );
    const engine = { traps: { query } } as unknown as EngineAPI;
    await expect(queryAllTraps(engine, {})).resolves.toHaveLength(6_200);

    useAppStore.getState().setTrapRecords(all.slice(0, 500), { query: {}, hasMore: true });
    await loadMoreTrapRecords(engine);
    const loaded = useAppStore.getState().records;
    expect(loaded.length).toBeGreaterThan(500);
    expect(new Set(loaded.map(({ id }) => id)).size).toBe(loaded.length);
  });
});

describe('live trap filtering', () => {
  it('matches the fields the stored query uses', () => {
    expect(matchesTrapQuery(trap('a'), { search: 'LINK' })).toBe(true);
    expect(matchesTrapQuery(trap('a'), { search: 'coldStart' })).toBe(false);
    expect(matchesTrapQuery(trap('a'), { source: '192.0.2.' })).toBe(true);
    expect(matchesTrapQuery(trap('a'), { severity: 'critical' })).toBe(false);
    expect(matchesTrapQuery(trap('a', { readAt: 1 }), { unread: true })).toBe(false);
  });

  it('does not add a live trap that the active filter excludes', () => {
    useAppStore.getState().setTrapRecords([], { query: { search: 'coldStart' } });
    useAppStore.getState().addTrap(trap('a'));
    expect(useAppStore.getState().records).toEqual([]);
    useAppStore.getState().addTrap(trap('b', { trapName: 'coldStart' }));
    expect(useAppStore.getState().records.map(({ id }) => id)).toEqual(['b']);
  });

  it('keeps loaded pages and bounds only the live window', () => {
    const records = Array.from({ length: 1_200 }, (_, index) => trap(String(index)));
    useAppStore.getState().setTrapRecords(records, { query: {}, hasMore: false });
    expect(useAppStore.getState().records).toHaveLength(1_200);
    useAppStore.getState().addTrap(trap('new'));
    expect(useAppStore.getState().records).toHaveLength(1_200);
    expect(useAppStore.getState().records[0]!.id).toBe('new');
    expect(TRAP_LIVE_WINDOW).toBeLessThan(1_200);
  });
});
