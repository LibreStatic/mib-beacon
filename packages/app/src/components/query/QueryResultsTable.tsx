import { useState, type ReactNode } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { a11yState, Label, Mono, Text, useTheme } from '@mibbeacon/ui';
import type { DecodedVarbind } from '@mibbeacon/core/client';
import { useTranslate } from '../../i18n/context';
import { resultRowKey, resultValueText, resultsLayout } from '../../query-result-view';

const ROW_HEIGHT = 36;
const COMPACT_ROW_HEIGHT = 58;

/**
 * The Query result list as a table: four columns when there is room, two lines
 * per row otherwise, with the selected row detailed beside or below it.
 */
export function QueryResultsTable({
  rows,
  selectedKey,
  onSelect,
  renderDetail,
}: {
  rows: readonly DecodedVarbind[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
  /** `side` is true when the detail has its own column. */
  renderDetail: (side: boolean, wide: boolean) => ReactNode;
}) {
  const t = useTheme();
  const translate = useTranslate();
  const [width, setWidth] = useState(0);
  const { columns, sideDetail } = resultsLayout(width);
  const rowHeight = columns ? ROW_HEIGHT : COMPACT_ROW_HEIGHT;
  const renderRow = ({ item, index }: { item: DecodedVarbind; index: number }) => {
    const key = resultRowKey(item, index);
    const selected = key === selectedKey;
    const name = item.name ?? item.oid;
    const value = resultValueText(item);
    const valueColor = item.isError ? t.error : t.text;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${item.typeName}, ${value}`}
        {...a11yState({ selected })}
        onPress={() => onSelect(key)}
        style={({ pressed }) => [
          styles.row,
          {
            height: rowHeight,
            borderBottomColor: t.border,
            borderStartColor: selected ? t.accent : 'transparent',
            backgroundColor: selected || pressed ? t.accentSoft : 'transparent',
          },
        ]}
      >
        {columns ? (
          <>
            <Text numberOfLines={1} style={[styles.name, { color: t.text }]}>
              {name}
            </Text>
            <Text numberOfLines={1} style={[styles.oid, { color: t.text }]}>
              {item.oid}
            </Text>
            <Text numberOfLines={1} style={[styles.type, { color: t.text }]}>
              {item.typeName}
            </Text>
            <Text numberOfLines={1} style={[styles.value, { color: valueColor }]}>
              {value}
            </Text>
          </>
        ) : (
          <View style={styles.compact}>
            <View style={styles.compactLine}>
              <Text numberOfLines={1} style={[styles.compactName, { color: t.text }]}>
                {name}
              </Text>
              <Text numberOfLines={1} style={[styles.compactType, { color: t.textDim }]}>
                {item.typeName}
                {item.agentName ? ` · ${item.agentName}` : ''}
              </Text>
            </View>
            <Text numberOfLines={1} style={[styles.compactValue, { color: valueColor }]}>
              {value}
            </Text>
          </View>
        )}
      </Pressable>
    );
  };
  return (
    <View style={styles.host} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <View
        style={[styles.body, sideDetail ? styles.bodySide : columns ? styles.bodyActionsFirst : null]}
      >
        <View style={[styles.table, { borderColor: t.border, backgroundColor: t.surface }]}>
          {columns ? (
            <View
              style={[styles.head, { backgroundColor: t.surfaceAlt, borderBottomColor: t.border }]}
            >
              <Text style={[styles.name, styles.headText, { color: t.text }]}>
                {translate('snmp.columnName')}
              </Text>
              <Text style={[styles.oid, styles.headText, { color: t.text }]}>OID</Text>
              <Text style={[styles.type, styles.headText, { color: t.text }]}>
                {translate('snmp.columnType')}
              </Text>
              <Text style={[styles.value, styles.headText, { color: t.text }]}>
                {translate('snmp.columnValue')}
              </Text>
            </View>
          ) : null}
          <FlatList
            style={styles.list}
            data={rows as DecodedVarbind[]}
            keyExtractor={resultRowKey}
            keyboardShouldPersistTaps="handled"
            renderItem={renderRow}
            extraData={`${selectedKey}:${columns}`}
            getItemLayout={(_, index) => ({
              length: rowHeight,
              offset: rowHeight * index,
              index,
            })}
            ListEmptyComponent={
              <View style={styles.empty}>
                <Label tone="dim">{translate('snmp.noMatches')}</Label>
              </View>
            }
          />
        </View>
        <View
          style={
            sideDetail
              ? [styles.side, { borderColor: t.border, backgroundColor: t.surface }]
              : styles.below
          }
        >
          <ScrollView contentContainerStyle={styles.detailContent}>
            {renderDetail(sideDetail, columns)}
          </ScrollView>
        </View>
      </View>
    </View>
  );
}

/** One labelled, selectable line of the detail pane. */
export function DetailField({ label, value }: { label: string; value: string }) {
  const t = useTheme();
  return (
    <View style={styles.detailField}>
      <Label tone="dim" size={11}>
        {label}
      </Label>
      <View style={[styles.detailBox, { borderColor: t.border }]}>
        <Mono size={12}>{value}</Mono>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { flex: 1, minHeight: 0, padding: 10 },
  body: { flex: 1, minHeight: 0, gap: 8 },
  bodySide: { flexDirection: 'row' },
  // Wide but not wide enough for a side pane: the row actions sit above the table.
  bodyActionsFirst: { flexDirection: 'column-reverse' },
  table: { flex: 1, minWidth: 0, minHeight: 120, borderWidth: 1, borderRadius: 8 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: ROW_HEIGHT,
    borderBottomWidth: 1,
    paddingStart: 3,
  },
  headText: { fontWeight: '700' },
  list: { flex: 1, minHeight: 0 },
  row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderStartWidth: 3 },
  name: { flex: 1.3, minWidth: 0, paddingHorizontal: 8, fontSize: 13 },
  oid: { flex: 1.5, minWidth: 0, paddingHorizontal: 8, fontSize: 13 },
  type: { flex: 0.9, minWidth: 0, paddingHorizontal: 8, fontSize: 13 },
  value: { flex: 1.3, minWidth: 0, paddingHorizontal: 8, fontSize: 13 },
  compact: { flex: 1, minWidth: 0, paddingHorizontal: 8, gap: 2 },
  compactLine: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  compactName: { flexShrink: 1, fontSize: 13, fontWeight: '700' },
  compactType: { flexShrink: 0, maxWidth: '45%', fontSize: 11 },
  compactValue: { fontSize: 13 },
  empty: { padding: 16, alignItems: 'center' },
  side: { width: 320, minHeight: 0, borderWidth: 1, borderRadius: 8 },
  below: { flexGrow: 0, flexShrink: 1, maxHeight: '45%' },
  detailContent: { gap: 8, padding: 4 },
  detailField: { gap: 2 },
  detailBox: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
});
