import { createContext, useContext, type ReactNode } from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { getPageLayoutWidth, getResponsiveMode, type ResponsiveMode } from './responsive-layout';

export interface ResponsiveLayoutValue {
  width: number;
  height: number;
  mode: ResponsiveMode;
  supportsSplitView: boolean;
}

const ResponsiveLayoutContext = createContext<ResponsiveLayoutValue>({
  width: 390,
  height: 844,
  mode: 'compact',
  supportsSplitView: false,
});

export function ResponsiveLayoutProvider({ children }: { children: ReactNode }) {
  const { width, height } = useWindowDimensions();
  const mode = getResponsiveMode(width);
  return (
    <ResponsiveLayoutContext.Provider
      value={{ width, height, mode, supportsSplitView: mode !== 'compact' }}
    >
      {children}
    </ResponsiveLayoutContext.Provider>
  );
}

/**
 * The window height without the effect of the keyboard. On the web, React Native reports the
 * visual viewport, which the keyboard makes lower.
 */
export function useKeyboardFreeHeight(): number {
  const { height } = useResponsiveLayout();
  if (Platform.OS !== 'web' || typeof document === 'undefined') return height;
  return Math.max(height, document.documentElement.clientHeight);
}

/**
 * Gives a page beside a side panel the layout of the width that is left, so a page squeezed
 * to the width of a phone uses its phone arrangement. Keeps the tree the same in both states.
 */
export function ResponsivePage({
  reservedWidth,
  children,
}: {
  reservedWidth: number;
  children: ReactNode;
}) {
  const window = useResponsiveLayout();
  const width = getPageLayoutWidth(window.width, reservedWidth);
  const mode = getResponsiveMode(width);
  return (
    <ResponsiveLayoutContext.Provider
      value={
        reservedWidth > 0
          ? { width, height: window.height, mode, supportsSplitView: mode !== 'compact' }
          : window
      }
    >
      {children}
    </ResponsiveLayoutContext.Provider>
  );
}

export function useResponsiveLayout(): ResponsiveLayoutValue {
  return useContext(ResponsiveLayoutContext);
}
