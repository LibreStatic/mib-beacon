import { describe, expect, it, vi } from 'vitest';
import type { DecodedVarbind, MibNodeDetail } from '@mibbeacon/core/client';
import { createFrameBatcher } from './frame-batcher';
import {
  attachLiveMibMetadata,
  createLiveMibMetadataLoader,
  mergeLiveMibRows,
} from './live-mibs-grid';
import { filterResults, resultsLayout, wireTypeOfVarbind } from './query-result-view';
import { parseQueryResultLimit } from './query-results';
import { useAppStore } from './store';

const row = (index: number): DecodedVarbind => ({
  oid: `1.3.6.1.4.1.5.1.2.${index}`,
  type: 2,
  typeName: 'Integer',
  value: index,
  isError: false,
});

describe('large walks in Query', () => {
  it('keeps every row of a 7,000 row walk', () => {
    const store = useAppStore.getState();
    store.setResults([]);
    const started = performance.now();
    for (let offset = 0; offset < 7_000; offset += 50) {
      store.appendResults(Array.from({ length: 50 }, (_, index) => row(offset + index)));
    }
    expect(useAppStore.getState().results).toHaveLength(7_000);
    expect(useAppStore.getState().resultsGap).toBeNull();
    expect(performance.now() - started).toBeLessThan(2_000);
  });

  it('marks the result as partial at the configured limit', () => {
    const store = useAppStore.getState();
    store.setQueryResultLimit(100);
    store.setResults([]);
    store.appendResults(Array.from({ length: 101 }, (_, index) => row(index)));
    expect(useAppStore.getState().results).toHaveLength(100);
    expect(useAppStore.getState().resultsGap).toBe('limit');
    store.setQueryResultLimit(parseQueryResultLimit(null));
    store.setResults([]);
  });

  it('applies a burst of events once per frame', () => {
    const frames: Array<() => void> = [];
    const apply = vi.fn();
    const batcher = createFrameBatcher<number>(apply, (run) => {
      frames.push(run);
      return () => undefined;
    });
    for (let index = 0; index < 2_000; index += 1) batcher.push(index);
    expect(frames).toHaveLength(1);
    frames[0]!();
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply.mock.calls[0]![0]).toHaveLength(2_000);
  });

  it('filters, lays out and types rows', () => {
    expect(filterResults([row(1), row(22)], '22')).toHaveLength(1);
    expect(resultsLayout(390)).toEqual({ columns: false, sideDetail: false });
    expect(resultsLayout(1_100)).toEqual({ columns: true, sideDetail: true });
    expect(wireTypeOfVarbind(row(1))).toBe('Integer');
  });
});

describe('Live MIB metadata hydration', () => {
  it('looks a definition up once and stays linear over 8,000 rows', async () => {
    const column = { oid: '1.3.6.1.4.1.5.1.2', kind: 'column', name: 'c' } as MibNodeDetail;
    const resolve = vi.fn(async () => ({ definitionOid: column.oid }));
    const node = vi.fn(async () => column);
    const load = createLiveMibMetadataLoader({ resolve, node });
    const batch = Array.from({ length: 8_000 }, (_, index) => row(index));
    const started = performance.now();
    const entries = await load(batch.map(({ oid }) => oid));
    const rows = attachLiveMibMetadata(mergeLiveMibRows(new Map(), batch), entries);
    expect(performance.now() - started).toBeLessThan(1_500);
    expect(node).toHaveBeenCalledTimes(1);
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(rows.get(row(7_999).oid)?.metadata).toBe(column);
  });
});
