import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { DataTable, Label, Mono, useTheme, FocusScrollView, type DataColumn } from '@mibbeacon/ui';
import type { DecodedVarbind } from '@mibbeacon/core/client';
import { useTranslate } from '../../i18n/context';
import { resultRowKey, resultValueText, resultsLayout } from '../../query-result-view';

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
  const { columns: wide, sideDetail } = resultsLayout(width);
  const columns: DataColumn<DecodedVarbind>[] = [
    {
      key: 'name',
      title: translate('snmp.columnName'),
      flex: 1.3,
      compact: 'title',
      text: (row) => row.name ?? row.oid,
    },
    { key: 'oid', title: 'OID', flex: 1.6, mono: true, compact: 'meta', text: (row) => row.oid },
    {
      key: 'type',
      title: translate('snmp.columnType'),
      flex: 0.9,
      compact: 'trailing',
      text: (row) => (row.agentName && !wide ? `${row.typeName} · ${row.agentName}` : row.typeName),
    },
    {
      key: 'value',
      title: translate('snmp.columnValue'),
      flex: 1.3,
      compact: 'meta',
      text: resultValueText,
    },
  ];
  return (
    <View style={styles.host} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <View style={[styles.body, sideDetail ? styles.bodySide : null]}>
        <DataTable
          label={translate('queryUi.results')}
          columns={columns}
          rows={rows}
          rowKey={resultRowKey}
          selectedKey={selectedKey}
          onSelect={onSelect}
          rowLabel={(row) => `${row.name ?? row.oid}, ${row.typeName}, ${resultValueText(row)}`}
          compactBelow={540}
          style={styles.table}
          empty={
            <View style={styles.empty}>
              <Label tone="dim">{translate('snmp.noMatches')}</Label>
            </View>
          }
        />
        <View
          style={sideDetail ? [styles.side, { borderColor: t.components.divider }] : styles.below}
        >
          <FocusScrollView contentContainerStyle={styles.detailContent}>
            {renderDetail(sideDetail, wide)}
          </FocusScrollView>
        </View>
      </View>
    </View>
  );
}

/** One labelled, selectable line of the detail pane. */
export function DetailField({ label, value }: { label: string; value: string }) {
  const t = useTheme();
  return (
    <View style={[styles.detailField, { borderBottomColor: t.components.divider }]}>
      <Label tone="dim" size={12}>
        {label}
      </Label>
      <Mono size={12}>{value}</Mono>
    </View>
  );
}

const styles = StyleSheet.create({
  // Clipped so that a short pane can never draw the table over the toolbar above it.
  host: {
    flex: 1,
    flexShrink: 1,
    minHeight: 0,
    paddingHorizontal: 12,
    paddingVertical: 8,
    overflow: 'hidden',
  },
  body: { flex: 1, flexShrink: 1, minHeight: 0, gap: 8 },
  bodySide: { flexDirection: 'row' },
  table: { flex: 1, minWidth: 0, minHeight: 120 },
  empty: { padding: 16, alignItems: 'center' },
  side: { width: 300, minHeight: 0, borderStartWidth: 1, paddingStart: 8 },
  below: { flexGrow: 0, flexShrink: 1, maxHeight: '45%' },
  detailContent: { gap: 8, padding: 4 },
  detailField: { gap: 2, borderBottomWidth: 1, paddingBottom: 6 },
});
