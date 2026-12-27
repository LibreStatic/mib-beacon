import { useState, type ReactNode } from 'react';
import { resolveRowVisualState } from './component-states';
import { edgeColors, useFocusRing } from './focus-ring';
import { Pressable, StyleSheet, View } from 'react-native';
import { a11yState } from './a11y';
import { LtrText } from './direction';
import { Icon } from './icon';
import type { IconName } from './icon-paths';
import { Text } from './text';
import { useTheme } from './theme';

export interface ListRowProps {
  title: string;
  subtitle?: string;
  /** Current value, shown dim at the end of the row (settings, properties). */
  value?: string;
  icon?: IconName;
  /** Replaces `icon`. */
  leading?: ReactNode;
  /** Controls or pills at the end. Do not nest buttons inside a pressable row's trailing slot. */
  trailing?: ReactNode;
  selected?: boolean;
  /** Without it the row is plain content. */
  onPress?: () => void;
  /** Disclosure arrow at the end. */
  chevron?: boolean;
  /** Monospaced title, for OIDs and raw values. */
  mono?: boolean;
  disabled?: boolean;
  /** Destructive choice: title and icon in the error color. */
  danger?: boolean;
  /** Defaults to title, value and subtitle. */
  accessibilityLabel?: string;
  testID?: string;
  /** Soft rule under the row. */
  divider?: boolean;
}

/** One row of a list or menu. Selection is an accent tint plus a 3 px bar. */
export function ListRow({
  title,
  subtitle,
  value,
  icon,
  leading,
  trailing,
  selected,
  onPress,
  chevron = false,
  mono = false,
  disabled = false,
  danger = false,
  accessibilityLabel,
  testID,
  divider = true,
}: ListRowProps) {
  const t = useTheme();
  const { focused, onFocus, onBlur } = useFocusRing(disabled);
  const [hovered, setHovered] = useState(false);
  const foreground = selected ? t.components.selected.foreground : danger ? t.error : t.text;
  const dim = selected ? t.components.selected.mutedForeground : t.textDim;
  const Title = mono ? LtrText : Text;
  const body = (
    <>
      {leading ??
        (icon ? (
          <Icon
            name={icon}
            color={selected ? t.components.selected.icon : danger ? t.error : t.textDim}
          />
        ) : null)}
      <View style={styles.copy}>
        <Title
          style={[
            styles.title,
            { color: foreground, fontWeight: selected ? '600' : '400' },
            mono ? styles.mono : null,
          ]}
        >
          {title}
        </Title>
        {subtitle ? <Text style={[styles.subtitle, { color: dim }]}>{subtitle}</Text> : null}
      </View>
      {value ? (
        <Text numberOfLines={2} style={[styles.value, { color: dim }]}>
          {value}
        </Text>
      ) : null}
      {trailing}
      {chevron ? <Icon name="chevron-right" size={16} color={dim} /> : null}
    </>
  );
  const rowStyle = [
    styles.row,
    {
      minHeight: t.density.rowMinHeight,
      borderStartColor: selected ? t.components.selected.border : 'transparent',
      borderBottomColor: divider ? t.components.divider : 'transparent',
      backgroundColor: selected
        ? t.components.selected.background
        : hovered
          ? t.components.hover.background
          : 'transparent',
    },
    focused
      ? {
          ...edgeColors(resolveRowVisualState(t, { selected, hovered }).focusInner),
          borderWidth: 2,
          borderStartWidth: 3,
        }
      : null,
  ];
  if (!onPress)
    return (
      <View testID={testID} style={rowStyle}>
        {body}
      </View>
    );
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? [title, value, subtitle].filter(Boolean).join(', ')}
      {...a11yState({ disabled, ...(selected === undefined ? {} : { selected }) })}
      disabled={disabled}
      onPress={onPress}
      onFocus={onFocus}
      onBlur={onBlur}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        ...rowStyle,
        pressed && !selected ? { backgroundColor: t.components.hover.background } : null,
      ]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderStartWidth: 3,
    borderBottomWidth: 1,
  },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 14 },
  mono: { fontFamily: 'monospace', fontSize: 13 },
  subtitle: { fontSize: 12 },
  value: { flexShrink: 1, maxWidth: '55%', fontSize: 13, textAlign: 'auto' },
});
