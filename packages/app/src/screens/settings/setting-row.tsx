import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from '@mibbeacon/ui';

/** A labelled control: label on the leading side, control trailing, wrapped when narrow. */
export function SettingRow({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  const t = useTheme();
  return (
    <View style={[styles.row, { borderBottomColor: t.border }]}>
      <View style={styles.copy}>
        <Text style={{ color: t.text, fontSize: 13, fontWeight: '700' }}>{label}</Text>
        {hint ? (
          <Text style={{ color: t.textDim, fontSize: 11, lineHeight: 16 }}>{hint}</Text>
        ) : null}
      </View>
      <View style={styles.control}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  copy: { flexGrow: 1, flexShrink: 1, flexBasis: 160, minWidth: 0 },
  control: { minWidth: 0, maxWidth: '100%' },
});
