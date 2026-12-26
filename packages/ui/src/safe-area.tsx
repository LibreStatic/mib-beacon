import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { isRtlLayout } from './direction';

interface SafeAreaInsets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

const SafeAreaInsetsContext = createContext<SafeAreaInsets>({
  top: 0,
  bottom: 0,
  left: 0,
  right: 0,
});

/** System bar insets for full-window layers; the host already pads the regular screens. */
export function SafeAreaInsetsProvider({
  topInset = 0,
  bottomInset,
  leftInset = 0,
  rightInset = 0,
  children,
}: {
  topInset?: number;
  bottomInset: number;
  leftInset?: number;
  rightInset?: number;
  children: ReactNode;
}) {
  const insets = useMemo(
    () => ({ top: topInset, bottom: bottomInset, left: leftInset, right: rightInset }),
    [topInset, bottomInset, leftInset, rightInset],
  );
  return <SafeAreaInsetsContext.Provider value={insets}>{children}</SafeAreaInsetsContext.Provider>;
}

export function useSafeAreaBottomInset(): number {
  return useContext(SafeAreaInsetsContext).bottom;
}

/** Padding for the navigation buttons or the cutout beside the content of a rotated phone. */
export function useSafeAreaSidePadding(extra = 0): { paddingLeft: number; paddingRight: number } {
  const { left, right } = useContext(SafeAreaInsetsContext);
  // The insets are physical, but native swaps the left and right styles in a right-to-left layout.
  const swapped = Platform.OS !== 'web' && isRtlLayout();
  return {
    paddingLeft: (swapped ? right : left) + extra,
    paddingRight: (swapped ? left : right) + extra,
  };
}

/** Height of the status bar. Modals draw behind it, so their content has to start below. */
export function useSafeAreaTopInset(): number {
  return useContext(SafeAreaInsetsContext).top;
}
