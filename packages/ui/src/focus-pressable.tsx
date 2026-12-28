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
   * Ring color for a fill other than the page, selected or pressed ones: an accent button, or the
   * always-dark packet console.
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
    // Pressed controls fill with the hover color, selected ones with the selection color.
    const color =
      focusColor ??
      (selected
        ? t.components.selected.focusInner
        : state.pressed
          ? t.components.hover.focusInner
          : t.focus);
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
