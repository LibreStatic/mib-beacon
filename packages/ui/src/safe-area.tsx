import { createContext, useContext, useMemo, type ReactNode } from 'react';

interface SafeAreaInsets {
  top: number;
  bottom: number;
}

const SafeAreaInsetsContext = createContext<SafeAreaInsets>({ top: 0, bottom: 0 });

/** System bar insets for full-window layers; the host already pads the regular screens. */
export function SafeAreaInsetsProvider({
  topInset = 0,
  bottomInset,
  children,
}: {
  topInset?: number;
  bottomInset: number;
  children: ReactNode;
}) {
  const insets = useMemo(() => ({ top: topInset, bottom: bottomInset }), [topInset, bottomInset]);
  return <SafeAreaInsetsContext.Provider value={insets}>{children}</SafeAreaInsetsContext.Provider>;
}

export function useSafeAreaBottomInset(): number {
  return useContext(SafeAreaInsetsContext).bottom;
}

/** Height of the status bar. Modals draw behind it, so their content has to start below. */
export function useSafeAreaTopInset(): number {
  return useContext(SafeAreaInsetsContext).top;
}
