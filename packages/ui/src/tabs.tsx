import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { a11yState } from './a11y';
import { Icon } from './icon';
import type { IconName } from './icon-paths';
import { rovingProps } from './roving';
import { Text } from './text';
import { useTheme } from './theme';

export interface TabItem<T extends string> {
  key: T;
  label: string;
  icon?: IconName;
  badge?: number;
  testID?: string;
}

/**
 * Peer views of one screen; the accent fills the active tab. Arrow keys move on the web; the
 * strip scrolls when it does not fit.
 */
export function Tabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
}: {
  /** Accessible name of the tab list. */
  label: string;
  tabs: readonly TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const t = useTheme();
  const [focused, setFocused] = useState<T | null>(null);
  const [hovered, setHovered] = useState<T | null>(null);
  const narrow = useWindowDimensions().width < 600;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[styles.strip, { borderBottomColor: t.accent }]}
      contentContainerStyle={styles.content}
    >
      <View accessibilityRole="tablist" accessibilityLabel={label} style={styles.list}>
        {tabs.map((tab, index) => {
          const active = tab.key === value;
          const color = active ? t.components.primaryButton.foreground : t.text;
          return (
            <Pressable
              key={tab.key}
              testID={tab.testID}
              {...rovingProps(active || (index === 0 && !tabs.some((item) => item.key === value)))}
              accessibilityRole="tab"
              accessibilityLabel={tab.badge ? `${tab.label} (${tab.badge})` : tab.label}
              {...a11yState({ selected: active }, 'tab')}
              onPress={() => onChange(tab.key)}
              onFocus={() => setFocused(tab.key)}
              onBlur={() => setFocused(null)}
              onHoverIn={() => setHovered(tab.key)}
              onHoverOut={() => setHovered(null)}
              style={[
                styles.tab,
                styles.filled,
                narrow ? styles.tabNarrow : null,
                {
                  minHeight: t.density.controlMinHeight,
                  backgroundColor: active
                    ? t.components.primaryButton.background
                    : hovered === tab.key
                      ? t.components.hover.background
                      : 'transparent',
                  borderColor: 'transparent',
                },
                focused === tab.key
                  ? {
                      borderColor: active ? t.components.primaryButton.focusInner : t.focus,
                    }
                  : null,
              ]}
            >
              {tab.icon && !narrow ? <Icon name={tab.icon} size={16} color={color} /> : null}
              <Text style={[styles.label, { color, fontWeight: active ? '700' : '500' }]}>
                {tab.label}
              </Text>
              {tab.badge ? (
                <View style={[styles.badge, { backgroundColor: t.components.badge.background }]}>
                  <Text style={[styles.badgeText, { color: t.components.badge.foreground }]}>
                    {tab.badge > 99 ? '99+' : tab.badge}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  strip: { flexGrow: 0, flexShrink: 0, borderBottomWidth: 2 },
  content: { flexGrow: 1 },
  list: { flexDirection: 'row', gap: 4 },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    minWidth: 44,
  },
  tabNarrow: { paddingHorizontal: 8 },
  filled: { borderTopStartRadius: 6, borderTopEndRadius: 6, borderWidth: 2 },
  label: { fontSize: 14 },
  badge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 10, fontWeight: '800' },
});
