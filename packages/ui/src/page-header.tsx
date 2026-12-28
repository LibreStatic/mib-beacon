import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { getResponsiveMode } from './breakpoints';
import { useHardwareBack } from './hardware-back';
import { IconButton } from './icon-button';
import { Text } from './text';
import { useTheme } from './theme';

const TITLE_SIZE = { expanded: 25, medium: 22, compact: 20 } as const;

/** The title of a screen, once per screen and on every size. */
export function PageHeader({
  title,
  subtitle,
  actions,
  back,
  children,
}: {
  title: string;
  /** Only for state ("2 saved agents"), never a slogan. */
  subtitle?: string;
  /** Page-level controls at the end of the title line. */
  actions?: ReactNode;
  /** Return from a detail view on phones, also with Android's Back button. */
  back?: { label: string; onPress: () => void };
  /** Usually `Tabs`, attached under the title. */
  children?: ReactNode;
}) {
  const t = useTheme();
  useHardwareBack(back?.onPress);
  const { width } = useWindowDimensions();
  const mode = getResponsiveMode(width);
  const size = TITLE_SIZE[mode];
  return (
    <View style={[styles.header, mode === 'compact' ? styles.compact : null]}>
      <View style={styles.line}>
        {back ? <IconButton icon="arrow-left" label={back.label} onPress={back.onPress} /> : null}
        <View style={styles.copy}>
          <Text
            accessibilityRole="header"
            aria-level={1}
            style={[styles.title, { color: t.text, fontSize: size, lineHeight: size + 8 }]}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: t.textDim }]}>{subtitle}</Text>
          ) : null}
        </View>
        {actions ? <View style={styles.actions}>{actions}</View> : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: 8, paddingHorizontal: 16, paddingTop: 12 },
  compact: { paddingHorizontal: 12, paddingTop: 8 },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  copy: { flexGrow: 1, flexShrink: 1, flexBasis: 120, minWidth: 0 },
  title: { fontWeight: '700' },
  subtitle: { fontSize: 13 },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    // Long translations wrap onto a second line instead of leaving the screen.
    flexShrink: 1,
    maxWidth: '100%',
  },
});
