import type { ThemeDescriptor } from '@mibbeacon/ui';
import { useAppStore } from './store';

/** Applying a theme stores it for its scheme and switches the appearance mode to that scheme. */
export function applyTheme(theme: Pick<ThemeDescriptor, 'id' | 'scheme'>): void {
  const state = useAppStore.getState();
  state.setThemeForScheme(theme.scheme, theme.id);
  state.setThemeMode(theme.scheme);
}
