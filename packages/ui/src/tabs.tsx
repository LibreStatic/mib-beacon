import { useEffect, useId, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { resolveRowVisualState } from './component-states';
import { a11yState } from './a11y';
import { isRtlLayout } from './direction';
import { Icon } from './icon';
import type { IconName } from './icon-paths';
import { useMotionResolution } from './primitives';
import { rovingProps } from './roving';
import { centeredOffset, hiddenSides } from './tab-strip';
import { Text } from './text';
import { useTheme } from './theme';

export interface TabItem<T extends string> {
  key: T;
  label: string;
  icon?: IconName;
  badge?: number;
  testID?: string;
}

const FADE_WIDTH = 28;

/**
 * Peer views of one screen; the accent fills the active tab. Arrow keys move on the web. A strip
 * that does not fit scrolls, keeps the active tab on screen and fades where more tabs wait.
 */
export function Tabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
  stacked = false,
}: {
  /** Accessible name of the tab list. */
  label: string;
  tabs: readonly TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Icon above the label, as in the bottom navigation: for long strips on phones. */
  stacked?: boolean;
}) {
  const t = useTheme();
  const [focused, setFocused] = useState<T | null>(null);
  const [hovered, setHovered] = useState<T | null>(null);
  const [hidden, setHidden] = useState({ left: false, right: false });
  const narrow = useWindowDimensions().width < 600;
  const reduced = useMotionResolution() === 'reduce';
  const rtl = isRtlLayout();
  const negativeOffsets = rtl && Platform.OS === 'web';

  const scroll = useRef<ScrollView>(null);
  const metrics = useRef({ offset: 0, viewport: 0, content: 0 });
  const layouts = useRef(new Map<T, { x: number; width: number }>());
  /** The tab the strip last moved to; a strip the user scrolls stays where it is. */
  const revealed = useRef<T | null>(null);

  const updateHidden = () => {
    const next = hiddenSides({ ...metrics.current, negativeOffsets });
    setHidden((current) =>
      current.left === next.left && current.right === next.right ? current : next,
    );
  };
  const reveal = (animated: boolean) => {
    const { viewport, content } = metrics.current;
    const layout = layouts.current.get(value);
    if (!layout || !viewport || !content || revealed.current === value) return;
    revealed.current = value;
    if (content <= viewport) return;
    scroll.current?.scrollTo({
      x: centeredOffset(layout, { viewport, content, negativeOffsets }),
      animated,
    });
  };
  const revealRef = useRef(reveal);
  useEffect(() => {
    revealRef.current = reveal;
  });
  useEffect(() => revealRef.current(!reduced), [reduced, value]);

  return (
    <View style={[styles.strip, { borderBottomColor: stacked ? t.components.divider : t.accent }]}>
      <ScrollView
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        scrollEventThrottle={32}
        onScroll={(event) => {
          metrics.current.offset = event.nativeEvent.contentOffset.x;
          updateHidden();
        }}
        onLayout={(event) => {
          const { width } = event.nativeEvent.layout;
          if (width === metrics.current.viewport) return;
          metrics.current.viewport = width;
          revealed.current = null;
          reveal(false);
          updateHidden();
        }}
        onContentSizeChange={(width) => {
          metrics.current.content = width;
          reveal(false);
          updateHidden();
        }}
      >
        <View accessibilityRole="tablist" accessibilityLabel={label} style={styles.list}>
          {tabs.map((tab, index) => {
            const active = tab.key === value;
            const selected = t.components.selected;
            const color = !active
              ? hovered === tab.key
                ? t.components.hover.foreground
                : t.text
              : stacked
                ? selected.foreground
                : t.components.primaryButton.foreground;
            const fill = stacked ? selected.background : t.components.primaryButton.background;
            const focusColor =
              active && !stacked
                ? t.components.primaryButton.focusInner
                : resolveRowVisualState(t, { selected: active, hovered: hovered === tab.key })
                    .focusInner;
            return (
              <Pressable
                key={tab.key}
                testID={tab.testID}
                {...rovingProps(
                  active || (index === 0 && !tabs.some((item) => item.key === value)),
                )}
                accessibilityRole="tab"
                accessibilityLabel={tab.badge ? `${tab.label} (${tab.badge})` : tab.label}
                {...a11yState({ selected: active }, 'tab')}
                onLayout={(event) => {
                  const { x, width } = event.nativeEvent.layout;
                  layouts.current.set(tab.key, { x, width });
                  if (active) reveal(false);
                }}
                onPress={() => onChange(tab.key)}
                onFocus={() => setFocused(tab.key)}
                onBlur={() => setFocused(null)}
                onHoverIn={() => setHovered(tab.key)}
                onHoverOut={() => setHovered(null)}
                style={[
                  styles.tab,
                  styles.filled,
                  narrow ? styles.tabNarrow : null,
                  stacked ? styles.tabStacked : null,
                  {
                    minHeight: t.density.controlMinHeight,
                    backgroundColor: active
                      ? fill
                      : hovered === tab.key
                        ? t.components.hover.background
                        : 'transparent',
                    borderColor: focused === tab.key ? focusColor : 'transparent',
                  },
                  stacked && active && focused !== tab.key
                    ? { borderBottomColor: selected.border }
                    : null,
                ]}
              >
                {tab.icon && (stacked || !narrow) ? (
                  <Icon
                    name={tab.icon}
                    size={stacked ? 20 : 16}
                    color={stacked && active ? selected.icon : color}
                  />
                ) : null}
                <Text
                  style={[
                    stacked ? styles.labelStacked : styles.label,
                    // One weight in a long strip: a wider active tab would move its neighbors.
                    { color, fontWeight: stacked ? '600' : active ? '700' : '500' },
                  ]}
                >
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
      {hidden.left ? <EdgeFade side="left" rtl={rtl} color={t.bg} /> : null}
      {hidden.right ? <EdgeFade side="right" rtl={rtl} color={t.bg} /> : null}
    </View>
  );
}

/** Blends the strip into the page where it continues off screen. */
function EdgeFade({ side, rtl, color }: { side: 'left' | 'right'; rtl: boolean; color: string }) {
  const id = `tabs-fade-${useId().replace(/[^\w-]/g, '')}`;
  const solid = side === 'left' ? 0 : 1;
  // Native swaps left and right in a right-to-left layout; browsers keep them.
  const swapped = rtl && Platform.OS !== 'web';
  return (
    <View
      aria-hidden
      testID={`tabs-fade-${side}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[styles.fade, (side === 'left') === swapped ? styles.fadeRight : styles.fadeLeft]}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={color} stopOpacity={1 - solid} />
            <Stop offset="1" stopColor={color} stopOpacity={solid} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexGrow: 0, flexShrink: 0, borderBottomWidth: 2 },
  scroll: { flexGrow: 0, flexShrink: 0 },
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
  tabStacked: {
    flexDirection: 'column',
    gap: 4,
    minWidth: 72,
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 6,
  },
  filled: { borderTopStartRadius: 6, borderTopEndRadius: 6, borderWidth: 2 },
  label: { fontSize: 14 },
  labelStacked: { fontSize: 13 },
  badge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 10, fontWeight: '800' },
  fade: { position: 'absolute', top: 0, bottom: 0, width: FADE_WIDTH },
  fadeLeft: { left: 0 },
  fadeRight: { right: 0 },
});
