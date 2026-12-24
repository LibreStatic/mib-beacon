/** Pure layout rules of `DataTable`, kept apart so they can be tested without a renderer. */
export type CompactSlot = 'title' | 'trailing' | 'meta' | 'hidden';

export interface TableColumnLayout {
  key: string;
  /** Fixed width in points; otherwise the column flexes. */
  width?: number;
  flex?: number;
  minWidth?: number;
  /** Dropped when the table is narrower than this. */
  hideBelow?: number;
  compact?: CompactSlot;
}

export const TABLE_COMPACT_BELOW = 520;

/** Columns drawn at a measured width; 0 means not measured yet and keeps all of them. */
export function visibleColumns<T extends TableColumnLayout>(
  columns: readonly T[],
  width: number,
): T[] {
  return columns.filter((column) => !width || !column.hideBelow || width >= column.hideBelow);
}

export function columnStyle(column: TableColumnLayout) {
  return column.width === undefined
    ? { flexGrow: column.flex ?? 1, flexShrink: 1, flexBasis: 0, minWidth: column.minWidth ?? 0 }
    : { flexGrow: 0, flexShrink: 0, flexBasis: column.width, width: column.width };
}

/**
 * Splits columns into the slots of a two-line card. Without explicit slots the first column is
 * the title and the rest are the second line.
 */
export function compactSlots<T extends TableColumnLayout>(columns: readonly T[]) {
  const explicit = columns.some((column) => column.compact === 'title');
  const slot = (column: T, index: number): CompactSlot =>
    column.compact ?? (!explicit && index === 0 ? 'title' : 'meta');
  const pick = (wanted: CompactSlot) =>
    columns.filter((column, index) => slot(column, index) === wanted);
  return { title: pick('title'), trailing: pick('trailing'), meta: pick('meta') };
}

/** The row an arrow, Home or End key moves to, or `null` for any other key. */
export function nextRowIndex(key: string, index: number, count: number): number | null {
  if (!count) return null;
  if (key === 'ArrowDown') return Math.min(count - 1, index + 1);
  if (key === 'ArrowUp') return Math.max(0, index - 1);
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}
