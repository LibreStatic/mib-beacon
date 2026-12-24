import { useState } from 'react';

/**
 * Focus state for a control that draws its own ring. A control that becomes disabled loses
 * focus without a blur event, so the state is dropped then; otherwise the ring stays behind
 * and several controls look focused at once.
 */
export function useFocusRing(disabled = false) {
  const [focused, setFocused] = useState(false);
  if (disabled && focused) setFocused(false);
  return {
    focused: focused && !disabled,
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
  };
}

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
