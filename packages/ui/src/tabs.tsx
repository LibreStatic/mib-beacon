import { useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { a11yState } from './a11y';
import { isRtlLayout } from './direction';
import { Icon } from './icon';
import type { IconName } from './icon-paths';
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
 * Peer views of one screen. `filled` fills the active tab with the accent; `underline` marks it
 * with a bar. Arrow keys move on the web; the strip scrolls when it does not fit.
 */
export function Tabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
  variant = 'filled',
}: {
  /** Accessible name of the tab list. */
  label: string;
  tabs: readonly TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  variant?: 'filled' | 'underline';
}) {
  const t = useTheme();
  const [focused, setFocused] = useState<T | null>(null);
  const [hovered, setHovered] = useState<T | null>(null);
  const nodes = useRef(new Map<T, View | null>());
  const filled = variant === 'filled';
  const move = (from: number, step: number) => {
    const next = tabs[(from + step + tabs.length) % tabs.length]!;
    onChange(next.key);
    (nodes.current.get(next.key) as unknown as { focus?: () => void } | null)?.focus?.();
  };
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[styles.strip, { borderBottomColor: filled ? t.accent : t.components.divider }]}
      contentContainerStyle={styles.content}
    >
      <View accessibilityRole="tablist" accessibilityLabel={label} style={styles.list}>
        {tabs.map((tab, index) => {
          const active = tab.key === value;
          const color = active
            ? filled
              ? t.components.primaryButton.foreground
              : t.accent
            : t.text;
          const keys =
            Platform.OS === 'web'
              ? {
                  tabIndex: active ? (0 as const) : (-1 as const),
                  onKeyDown: (event: { key: string; preventDefault(): void }) => {
                    const forward = isRtlLayout() ? 'ArrowLeft' : 'ArrowRight';
                    const back = isRtlLayout() ? 'ArrowRight' : 'ArrowLeft';
                    if (event.key !== forward && event.key !== back) return;
                    event.preventDefault();
                    move(index, event.key === forward ? 1 : -1);
                  },
                }
              : {};
          return (
            <Pressable
              key={tab.key}
              ref={(node) => {
                nodes.current.set(tab.key, node);
              }}
              testID={tab.testID}
              {...keys}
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
                filled ? styles.filled : styles.underline,
                {
                  minHeight: t.density.controlMinHeight,
                  backgroundColor:
                    active && filled
                      ? t.components.primaryButton.background
                      : hovered === tab.key
                        ? t.components.hover.background
                        : 'transparent',
                  borderColor: 'transparent',
                },
                !filled && active ? { borderBottomColor: t.accent } : null,
                focused === tab.key
                  ? {
                      borderColor:
                        active && filled ? t.components.primaryButton.focusInner : t.focus,
                    }
                  : null,
              ]}
            >
              {tab.icon ? <Icon name={tab.icon} size={16} color={color} /> : null}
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
  filled: { borderTopStartRadius: 6, borderTopEndRadius: 6, borderWidth: 2 },
  underline: { borderWidth: 2, borderBottomWidth: 3, paddingHorizontal: 12 },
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
