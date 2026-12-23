import { describe, expect, it } from 'vitest';
import { columnStyle, compactSlots, nextRowIndex, visibleColumns } from './table-layout';

const columns = [{ key: 'time', width: 90 }, { key: 'trap' }, { key: 'source', hideBelow: 700 }];

describe('table layout', () => {
  it('drops columns that do not fit and keeps all before measuring', () => {
    expect(visibleColumns(columns, 600).map((c) => c.key)).toEqual(['time', 'trap']);
    expect(visibleColumns(columns, 0)).toHaveLength(3);
  });

  it('sizes fixed and flexible columns', () => {
    expect(columnStyle(columns[0]!)).toMatchObject({ width: 90, flexGrow: 0 });
    expect(columnStyle(columns[1]!)).toMatchObject({ flexGrow: 1, minWidth: 0 });
  });

  it('puts the first column in the card title unless one claims it', () => {
    expect(compactSlots(columns).title.map((c) => c.key)).toEqual(['time']);
    const claimed = compactSlots([columns[0]!, { key: 'trap', compact: 'title' as const }]);
    expect(claimed.title.map((c) => c.key)).toEqual(['trap']);
    expect(claimed.meta.map((c) => c.key)).toEqual(['time']);
  });

  it('moves the selection with the keyboard without wrapping', () => {
    expect(nextRowIndex('ArrowDown', 2, 3)).toBe(2);
    expect(nextRowIndex('ArrowUp', 1, 3)).toBe(0);
    expect(nextRowIndex('End', 0, 3)).toBe(2);
    expect(nextRowIndex('Enter', 0, 3)).toBeNull();
    expect(nextRowIndex('Home', 0, 0)).toBeNull();
  });
});
