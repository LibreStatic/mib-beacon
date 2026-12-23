import { StyleSheet, View } from 'react-native';
import { Icon } from './icon';
import type { IconName } from './icon-paths';
import { Button } from './primitives';
import { Text } from './text';
import { useTheme } from './theme';

/** The collapsed form of a completed form: "Core switch · 127.0.0.1:161 · v2c · Edit". */
export function SummaryLine({
  items,
  actionLabel,
  onAction,
  actionAccessibilityLabel,
  icon,
  testID,
}: {
  /** The first item is emphasized; empty ones are skipped. */
  items: readonly (string | null | undefined | false)[];
  actionLabel: string;
  onAction: () => void;
  actionAccessibilityLabel?: string;
  icon?: IconName;
  testID?: string;
}) {
  const t = useTheme();
  const [first, ...rest] = items.filter((item): item is string => Boolean(item));
  return (
    <View testID={testID} style={[styles.line, { borderBottomColor: t.components.divider }]}>
      {icon ? <Icon name={icon} size={16} color={t.textDim} /> : null}
      <Text style={[styles.text, { color: t.textDim }]}>
        <Text style={[styles.first, { color: t.text }]}>{first}</Text>
        {rest.length ? `  ·  ${rest.join('  ·  ')}` : ''}
      </Text>
      <Button
        small
        variant="text"
        icon="edit"
        title={actionLabel}
        accessibilityLabel={actionAccessibilityLabel}
        testID={testID ? `${testID}-action` : undefined}
        onPress={onAction}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
    borderBottomWidth: 1,
  },
  text: { flexShrink: 1, fontSize: 13 },
  first: { fontSize: 14, fontWeight: '600' },
});
