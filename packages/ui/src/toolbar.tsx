import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from './theme';

/** A wrapping row of controls. `end` holds what sits at the far side. */
export function Toolbar({
  children,
  end,
  framed = false,
  label,
  style,
}: {
  children?: ReactNode;
  end?: ReactNode;
  /** One bordered surface, for a status-and-filters strip. */
  framed?: boolean;
  /** Accessible name. */
  label?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  return (
    <View
      accessibilityRole={label ? 'toolbar' : undefined}
      accessibilityLabel={label}
      style={[
        styles.bar,
        framed
          ? [styles.framed, { backgroundColor: t.bg, borderColor: t.components.divider }]
          : null,
        style,
      ]}
    >
      {children}
      {end ? <View style={styles.end}>{end}</View> : null}
    </View>
  );
}

/** Vertical rule between groups of a toolbar. */
export function ToolbarDivider() {
  const t = useTheme();
  return <View style={[styles.divider, { backgroundColor: t.components.divider }]} />;
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  framed: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  end: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    marginStart: 'auto',
    maxWidth: '100%',
  },
  divider: { width: 1, height: 24, marginHorizontal: 4 },
});
