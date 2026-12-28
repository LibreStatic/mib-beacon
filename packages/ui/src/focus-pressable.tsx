import { forwardRef, type ReactNode } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
  type PressableStateCallbackType,
} from 'react-native';
import { useTheme } from './theme';
import { useFocusRing } from './focus-ring';

/** The ring itself, for a focusable view that is not a control. Its parent must be focused. */
export function FocusRing({ color, borderRadius = 0 }: { color?: string; borderRadius?: number }) {
  const t = useTheme();
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        styles.ring,
        { borderColor: color ?? t.focus, borderRadius },
      ]}
    />
  );
}

export interface FocusPressableProps extends PressableProps {
  /**
   * Ring color for a fill this control cannot tell from its own style: an accent button, a selected
   * row behind it, or the always-dark packet console. The hover fill keeps its own ring color.
   */
  focusColor?: string | undefined;
}

/**
 * A `Pressable` with a visible keyboard focus. Browsers outline the focused element, but Android
 * only tints it by a few percent, so there the ring is drawn over the control. It is an overlay:
 * focusing never changes the control's size or its own border.
 */
export const FocusPressable = forwardRef<View, FocusPressableProps>(function FocusPressable(
  { focusColor, children, onFocus, onBlur, style, ...props },
  ref,
) {
  const t = useTheme();
  const ring = useFocusRing(Boolean(props.disabled));
  const native = Platform.OS !== 'web';
  const handleFocus: PressableProps['onFocus'] = (event) => {
    if (native) ring.onFocus();
    onFocus?.(event);
  };
  const handleBlur: PressableProps['onBlur'] = (event) => {
    if (native) ring.onBlur();
    onBlur?.(event);
  };
  const selected = props.accessibilityState?.selected === true;
  const overlay = (state: PressableStateCallbackType): ReactNode => {
    const resolved = StyleSheet.flatten(typeof style === 'function' ? style(state) : style);
    // Each focus color is only checked against its own fill, and not every pressed control takes
    // the hover fill, so the resolved background decides.
    const { disabled, hover, selected: selection } = t.components;
    const fill = resolved?.backgroundColor;
    const color =
      fill === hover.background
        ? hover.focusInner
        : (focusColor ??
          (selected && fill !== disabled.background ? selection.focusInner : t.focus));
    return <FocusRing color={color} borderRadius={Number(resolved?.borderRadius ?? 0)} />;
  };
  return (
    <Pressable {...props} ref={ref} style={style} onFocus={handleFocus} onBlur={handleBlur}>
      {/* The same structure with and without the ring, so focusing never remounts the children. */}
      {native
        ? (state) => (
            <>
              {typeof children === 'function' ? children(state) : children}
              {ring.focused ? overlay(state) : null}
            </>
          )
        : children}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  ring: { borderWidth: 2 },
});
