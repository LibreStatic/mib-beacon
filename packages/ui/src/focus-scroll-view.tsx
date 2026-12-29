import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  FlatList,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type FlatListProps,
  type NativeSyntheticEvent,
  type ScrollViewProps,
} from 'react-native';
import { FocusRing } from './focus-pressable';
import { contentFits, isOwnFocus } from './scroll-focus';

type Size = readonly [width: number, height: number];
type FocusProps = 'scrollEnabled' | 'onLayout' | 'onContentSizeChange' | 'onFocus' | 'onBlur';
type ListProps = FocusProps | 'removeClippedSubviews';

interface RingProps {
  /** Ring color for a background that is not the theme's own. */
  focusColor?: string;
}

/**
 * Keyboard focus for a scrolling view that can be without controls. Android stops Tab at such a
 * view so that the arrow keys can scroll it, but shows nothing. This hook skips it while there is
 * nothing to scroll, and tells when it needs a ring. Browsers do both by themselves.
 *
 * `toStart` returns the view to its start. Android keeps the scroll position when the space grows
 * back, and a view that no longer scrolls would leave its start out of reach.
 */
function useScrollFocus(toStart: () => void, horizontal = false) {
  const android = Platform.OS === 'android';
  const [viewport, setViewport] = useState<Size | null>(null);
  const [content, setContent] = useState<Size | null>(null);
  const [focused, setFocused] = useState(false);
  const axis = horizontal ? 0 : 1;
  const fits = android && contentFits(content?.[axis], viewport?.[axis]);
  const start = useRef(toStart);
  start.current = toStart;
  useEffect(() => {
    if (fits) start.current();
  }, [fits]);
  const props: Pick<ScrollViewProps, FocusProps> = android
    ? {
        scrollEnabled: !fits,
        onLayout: ({ nativeEvent: { layout } }) => setViewport([layout.width, layout.height]),
        onContentSizeChange: (width, height) => setContent([width, height]),
        // Both events bubble, so those of the controls inside arrive here too.
        onFocus: (event: NativeSyntheticEvent<unknown>) => setFocused(isOwnFocus(event)),
        onBlur: () => setFocused(false),
      }
    : {};
  return { props, focused: android && focused };
}

/** A `ScrollView` for content without controls, such as a log or a message. See `useScrollFocus`. */
export function FocusScrollView({
  style,
  focusColor,
  ...props
}: Omit<ScrollViewProps, FocusProps> & RingProps) {
  const view = useRef<ScrollView>(null);
  const focus = useScrollFocus(
    () => view.current?.scrollTo({ x: 0, y: 0, animated: false }),
    Boolean(props.horizontal),
  );
  if (Platform.OS !== 'android') return <ScrollView {...props} style={style} />;
  return (
    <View style={[styles.frame, style]}>
      <ScrollView {...props} {...focus.props} ref={view} style={styles.frame} />
      {focus.focused ? <Ring color={focusColor} style={style} /> : null}
    </View>
  );
}

/**
 * A `FlatList` whose rows are not controls, or that can be empty. See `useScrollFocus`.
 *
 * It keeps the rows that are off the screen attached, which Android does not do by default. Tab
 * skips a detached row, and a list can lose its sticky header and its new rows.
 */
export function FocusFlatList<Item>({
  style,
  focusColor,
  listRef,
  ...props
}: Omit<FlatListProps<Item>, ListProps> &
  RingProps & { listRef?: RefObject<FlatList<Item> | null> }) {
  const own = useRef<FlatList<Item>>(null);
  const list = listRef ?? own;
  const focus = useScrollFocus(
    () => list.current?.scrollToOffset({ offset: 0, animated: false }),
    Boolean(props.horizontal),
  );
  if (Platform.OS !== 'android') return <FlatList {...props} ref={list} style={style} />;
  return (
    <View style={[styles.frame, style]}>
      <FlatList
        {...props}
        {...focus.props}
        ref={list}
        style={styles.frame}
        removeClippedSubviews={false}
      />
      {focus.focused ? <Ring color={focusColor} style={style} /> : null}
    </View>
  );
}

function Ring({ color, style }: { color?: string; style: ScrollViewProps['style'] }) {
  return (
    <FocusRing color={color} borderRadius={Number(StyleSheet.flatten(style)?.borderRadius ?? 0)} />
  );
}

const styles = StyleSheet.create({
  // What a ScrollView has by default.
  frame: { flexGrow: 1, flexShrink: 1 },
});
