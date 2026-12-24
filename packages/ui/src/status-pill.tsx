import { StyleSheet, View } from 'react-native';
import { Icon } from './icon';
import type { IconName } from './icon-paths';
import { Text } from './text';
import { useTheme } from './theme';
import type { StatusTone } from './theme-types';

/** Status or severity as tinted text. The label carries the meaning; color only supports it. */
export function StatusPill({
  tone = 'neutral',
  label,
  dot = false,
  icon,
  testID,
}: {
  tone?: StatusTone;
  label: string;
  /** Leading dot, for live states such as "Receiving". */
  dot?: boolean;
  icon?: IconName;
  testID?: string;
}) {
  const t = useTheme();
  const colors = t.components.status[tone];
  return (
    // The row keeps the pill at its own width inside columns without breaking toolbar centering.
    <View style={styles.row}>
      <View testID={testID} style={[styles.pill, { backgroundColor: colors.background }]}>
        {dot ? <View style={[styles.dot, { backgroundColor: colors.foreground }]} /> : null}
        {icon ? <Icon name={icon} size={13} color={colors.foreground} /> : null}
        <Text maxFontSizeMultiplier={1.3} style={[styles.label, { color: colors.foreground }]}>
          {label}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexShrink: 1, maxWidth: '100%' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    gap: 5,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  label: { fontSize: 12, fontWeight: '600', flexShrink: 1 },
});
