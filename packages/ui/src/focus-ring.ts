import { useState } from 'react';
import { Platform } from 'react-native';

/**
 * Whether a control that becomes disabled loses focus without a blur event, as in a browser.
 * Android keeps the focus on it, and Tab stops at disabled controls too.
 */
export const disablingDropsFocus = () => Platform.OS === 'web';

/**
 * Focus state for a control that draws its own ring. Where disabling a control drops its focus,
 * the state is dropped too; otherwise the ring stays behind and several controls look focused
 * at once.
 */
export function useFocusRing(disabled = false) {
  const [focused, setFocused] = useState(false);
  const dropped = disabled && disablingDropsFocus();
  if (dropped && focused) setFocused(false);
  return {
    focused: focused && !dropped,
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
  };
}

/** Colors every edge: a color set on one edge at rest wins over a plain `borderColor`. */
export const edgeColors = (color: string) => ({
  borderTopColor: color,
  borderEndColor: color,
  borderBottomColor: color,
  borderStartColor: color,
});

/**
 * A 2 px focused border that keeps the outer size of the 1 px resting one, so focusing a
 * control never moves it or its neighbours under the pointer.
 */
export function focusBorder(focused: boolean, paddingHorizontal: number, paddingVertical?: number) {
  const borderWidth = focused ? 2 : 1;
  const inset = borderWidth - 1;
  return {
    borderWidth,
    paddingHorizontal: paddingHorizontal - inset,
    ...(paddingVertical === undefined ? {} : { paddingVertical: paddingVertical - inset }),
  };
}
