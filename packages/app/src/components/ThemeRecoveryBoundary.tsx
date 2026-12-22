import { Component, type ReactNode } from 'react';
// The themed Text needs the context that just failed to render.
// eslint-disable-next-line no-restricted-imports
import { Pressable, StyleSheet, Text as NativeText, View } from 'react-native';
import { DEFAULT_DARK_THEME_ID, DEFAULT_LIGHT_THEME_ID } from '@mibbeacon/ui';
import { createTypedTranslator } from '../i18n';
import { useAppStore } from '../store';

/** Returns both schemes to the bundled themes; returns whether anything changed. */
export function resetToDefaultThemes(): boolean {
  const state = useAppStore.getState();
  const changed =
    state.lightThemeId !== DEFAULT_LIGHT_THEME_ID || state.darkThemeId !== DEFAULT_DARK_THEME_ID;
  if (changed) {
    state.setThemeForScheme('light', DEFAULT_LIGHT_THEME_ID);
    state.setThemeForScheme('dark', DEFAULT_DARK_THEME_ID);
  }
  return changed;
}

/**
 * Last line of defence around the themed tree: a render failure with a custom theme selected
 * returns to the bundled themes, so a saved selection can never leave the app blank.
 */
export class ThemeRecoveryBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch() {
    // Only retry when there was a custom theme to remove; otherwise keep the message.
    if (resetToDefaultThemes()) this.setState({ failed: false });
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    // Neither the theme nor the language context exists above the failed tree: this screen uses
    // fixed high-contrast colors and the default-language catalog.
    const translate = createTypedTranslator(undefined);
    return (
      <View style={styles.screen} accessibilityRole="alert">
        <NativeText style={styles.text}>{translate('settingsUi.recoveryMessage')}</NativeText>
        <Pressable
          accessibilityRole="button"
          onPress={() => this.setState({ failed: false })}
          style={styles.button}
        >
          <NativeText style={styles.text}>{translate('settingsUi.recoveryRetry')}</NativeText>
        </Pressable>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: 24,
    backgroundColor: '#000000',
  },
  text: { color: '#ffffff', fontSize: 15 },
  button: { borderWidth: 1, borderColor: '#ffffff', borderRadius: 8, padding: 12, minHeight: 44 },
});
