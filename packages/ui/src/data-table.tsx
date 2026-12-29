import { useRef, useState, type ReactNode } from 'react';
import { FlatList, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { a11yState } from './a11y';
import { LtrText } from './direction';
import { Menu, type MenuItem } from './menu';
import { Button } from './primitives';
import { useUiStrings } from './strings';
import {
  columnStyle,
  compactSlots,
  nextRowIndex,
  TABLE_COMPACT_BELOW,
  visibleColumns,
  type TableColumnLayout,
} from './table-layout';
import { Text } from './text';
import { FocusPressable } from './focus-pressable';
import { useTheme } from './theme';

export interface DataColumn<Row> extends TableColumnLayout {
  /** Header text; empty for a column of controls. */
  title: string;
  /** Plain value: drawn when there is no `render`, and read by assistive technology. */
  text?: (row: Row) => string;
  /** Custom cell, for example a `StatusPill`. */
  render?: (row: Row, state: { selected: boolean; compact: boolean }) => ReactNode;
  /** Monospaced and left to right: OIDs and raw values only. */
  mono?: boolean;
  align?: 'start' | 'end';
}

export interface DataTableProps<Row> {
  /** Accessible name of the list. */
  label: string;
  columns: readonly DataColumn<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row, index: number) => string;
  selectedKey?: string | null;
  onSelect?: (key: string, row: Row) => void;
  /** Accessible name of a row; defaults to its cell texts. */
  rowLabel?: (row: Row) => string;
  /** Per-row overflow menu, named by `rowActionsLabel`. */
  rowActions?: (row: Row) => readonly MenuItem[];
  rowActionsLabel?: (row: Row) => string;
  /** Shown instead of the table when there are no rows; use `EmptyState`. */
  empty?: ReactNode;
  /**
   * `true` (default): virtualized, fills its parent and scrolls itself. `false`: plain rows for
   * a scrolling page, bounded by `limit` with a "Show more" button.
   */
  virtualized?: boolean;
  limit?: number;
  /** Below this measured width rows become two-line cards. 0 never. */
  compactBelow?: number;
  testID?: string;
  rowTestID?: string;
  style?: StyleProp<ViewStyle>;
}

/** Table with a tinted header, soft row rules, hover, an accent selected row and a card fallback. */
export function DataTable<Row>({
  label,
  columns,
  rows,
  rowKey,
  selectedKey,
  onSelect,
  rowLabel,
  rowActions,
  rowActionsLabel,
  empty,
  virtualized = true,
  limit = 200,
  compactBelow = TABLE_COMPACT_BELOW,
  testID,
  rowTestID,
  style,
}: DataTableProps<Row>) {
  const t = useTheme();
  const strings = useUiStrings();
  const [width, setWidth] = useState(0);
  const [shown, setShown] = useState(limit);
  const list = useRef<FlatList<Row>>(null);
  const nodes = useRef(new Map<string, View | null>());
  const compact = width > 0 && width < compactBelow;
  const cells = visibleColumns(columns, width);
  const slots = compactSlots(columns);
  const height = t.density.rowMinHeight;

  const move = (event: { key: string; preventDefault(): void }, index: number) => {
    const next = nextRowIndex(event.key, index, virtualized ? rows.length : shown);
    const row = next === null ? undefined : rows[next];
    if (next === null || row === undefined) return;
    event.preventDefault();
    const key = rowKey(row, next);
    onSelect?.(key, row);
    if (virtualized)
      list.current?.scrollToIndex?.({ index: next, viewPosition: 0.5, animated: false });
    setTimeout(() => (nodes.current.get(key) as unknown as HTMLElement | null)?.focus?.(), 0);
  };

  const cell = (column: DataColumn<Row>, row: Row, selected: boolean) => {
    if (column.render) return column.render(row, { selected, compact });
    const Cell = column.mono ? LtrText : Text;
    return (
      <Cell
        numberOfLines={1}
        style={[
          styles.cellText,
          column.mono ? styles.mono : null,
          column.align === 'end' ? styles.end : null,
          { color: selected ? t.components.selected.foreground : t.text },
        ]}
      >
        {column.text?.(row) ?? ''}
      </Cell>
    );
  };

  const renderRow = (row: Row, index: number) => {
    const key = rowKey(row, index);
    const selected = key === selectedKey;
    const name =
      rowLabel?.(row) ??
      columns
        .map((column) => column.text?.(row))
        .filter(Boolean)
        .join(', ');
    const content = compact ? (
      <View style={styles.card}>
        <View style={styles.cardLine}>
          <View style={styles.cardTitle}>
            {slots.title.map((column) => (
              <View key={column.key} style={styles.shrink}>
                {cell(column, row, selected)}
              </View>
            ))}
          </View>
          {slots.trailing.map((column) => (
            <View key={column.key}>{cell(column, row, selected)}</View>
          ))}
        </View>
        {slots.meta.length ? (
          <View style={styles.cardMeta}>
            {slots.meta.map((column) => (
              <View key={column.key} style={styles.shrink}>
                {cell(column, row, selected)}
              </View>
            ))}
          </View>
        ) : null}
      </View>
    ) : (
      cells.map((column) => (
        <View
          key={column.key}
          style={[styles.cell, columnStyle(column), column.align === 'end' && styles.cellEnd]}
        >
          {cell(column, row, selected)}
        </View>
      ))
    );
    const keys =
      Platform.OS === 'web'
        ? { onKeyDown: (event: { key: string; preventDefault(): void }) => move(event, index) }
        : {};
    const actions = rowActions?.(row);
    return (
      <View
        key={key}
        style={[
          styles.row,
          {
            minHeight: height,
            borderBottomColor: t.components.divider,
            borderStartColor: selected ? t.components.selected.border : 'transparent',
            backgroundColor: selected ? t.components.selected.background : 'transparent',
          },
        ]}
      >
        <FocusPressable
          ref={(node) => {
            nodes.current.set(key, node);
          }}
          testID={rowTestID}
          {...keys}
          accessibilityRole={onSelect ? 'button' : undefined}
          accessibilityLabel={name}
          {...(onSelect ? a11yState({ selected }) : {})}
          disabled={!onSelect}
          onPress={() => onSelect?.(key, row)}
          style={(state) => [
            styles.press,
            !selected && ((state as { hovered?: boolean }).hovered || state.pressed) && onSelect
              ? { backgroundColor: t.components.hover.background }
              : null,
          ]}
        >
          {content}
        </FocusPressable>
        {actions ? (
          <View style={styles.actions}>
            <Menu label={rowActionsLabel?.(row) ?? name} items={actions} />
          </View>
        ) : null}
      </View>
    );
  };

  const header = compact ? null : (
    <View
      style={[
        styles.head,
        {
          minHeight: height,
          backgroundColor: t.components.table.headerBackground,
          borderBottomColor: t.components.divider,
        },
      ]}
    >
      {cells.map((column) => (
        <View
          key={column.key}
          style={[styles.cell, columnStyle(column), column.align === 'end' && styles.cellEnd]}
        >
          <Text
            numberOfLines={1}
            style={[styles.headText, { color: t.components.table.headerForeground }]}
          >
            {column.title}
          </Text>
        </View>
      ))}
      {rowActions ? <View style={{ width: t.density.controlMinHeight }} /> : null}
    </View>
  );

  return (
    <View
      testID={testID}
      accessibilityLabel={label}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={[
        styles.table,
        virtualized ? styles.fill : null,
        { borderColor: t.components.divider, backgroundColor: t.bg },
        style,
      ]}
    >
      {rows.length === 0 && empty ? (
        empty
      ) : (
        <>
          {header}
          {virtualized ? (
            <FlatList
              ref={list}
              // Tab skips the rows that Android detaches while they are off the screen.
              removeClippedSubviews={false}
              style={styles.list}
              data={rows as Row[]}
              keyExtractor={rowKey}
              keyboardShouldPersistTaps="handled"
              extraData={`${selectedKey}:${compact}:${width}`}
              onScrollToIndexFailed={() => undefined}
              renderItem={({ item, index }) => renderRow(item, index)}
            />
          ) : (
            <>
              {rows.slice(0, shown).map(renderRow)}
              {rows.length > shown ? (
                <View style={styles.more}>
                  <Button
                    variant="text"
                    title={strings.showMore}
                    onPress={() => setShown(shown + limit)}
                  />
                </View>
              ) : null}
            </>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  table: { borderWidth: 1, borderRadius: 8, overflow: 'hidden', minWidth: 0 },
  fill: { flex: 1, flexShrink: 1, minHeight: 0 },
  list: { flex: 1, flexShrink: 1, minHeight: 0 },
  head: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, paddingStart: 3 },
  headText: { fontSize: 13, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderStartWidth: 3 },
  press: { flex: 1, minWidth: 0, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center' },
  cell: { paddingHorizontal: 8, paddingVertical: 4, justifyContent: 'center' },
  cellEnd: { alignItems: 'flex-end' },
  cellText: { fontSize: 13 },
  mono: { fontFamily: 'monospace', fontSize: 12 },
  end: { textAlign: 'right' },
  card: { flex: 1, minWidth: 0, paddingHorizontal: 8, paddingVertical: 6, gap: 4 },
  cardLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10 },
  shrink: { flexShrink: 1, minWidth: 0 },
  actions: { paddingEnd: 2 },
  more: { alignItems: 'center', padding: 4 },
});
