import { describe, expect, it } from 'vitest';
import { resolveButtonVisualState } from './component-states';
import { CODE_OSS_DEFAULT_THEMES } from './default-themes';
import { colorContrast, createVscodeThemeDescriptor, opaqueColor } from './vscode-theme';
import { createTheme, THEME_PALETTES } from './theme-values';

const imported = (buttonForeground: string, type: 'dark' | 'light' = 'dark') =>
  createVscodeThemeDescriptor(
    {
      name: 'Mono White',
      type,
      colors: {
        'editor.background': type === 'dark' ? '#111111' : '#ffffff',
        'sideBar.background': type === 'dark' ? '#181818' : '#f4f4f4',
        foreground: type === 'dark' ? '#eeeeee' : '#111111',
        'button.background': '#ffffff',
        'button.foreground': buttonForeground,
      },
    },
    undefined,
    { id: 'mono-white', fallback: THEME_PALETTES[type] },
  );

describe('hostile imported themes', () => {
  it.each(['#dc2626', '#6b7280', '#d32f2f', '#0072c6'])(
    'normalizes a white primary button with %s text without throwing',
    (foreground) => {
      for (const scheme of ['dark', 'light'] as const) {
        const theme = createTheme(scheme, 'comfortable', imported(foreground, scheme));
        for (const pressed of [false, true]) {
          const button = resolveButtonVisualState(theme, 'primary', { pressed });
          expect(colorContrast(button.foreground, button.background)).toBeGreaterThanOrEqual(4.5);
        }
      }
    },
  );

  it('keeps dim copy readable on the selection tint over every surface', () => {
    for (const descriptor of CODE_OSS_DEFAULT_THEMES) {
      const theme = createTheme(descriptor.scheme, 'comfortable', descriptor);
      for (const surface of [theme.bg, theme.surface, theme.surfaceAlt]) {
        const tint = opaqueColor(theme.accentSoft, surface);
        expect(colorContrast(theme.textDim, tint), descriptor.id).toBeGreaterThanOrEqual(4.5);
        expect(colorContrast(theme.text, tint), descriptor.id).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('keeps the theme accent as the button fill and repairs borders without going white', () => {
    for (const descriptor of CODE_OSS_DEFAULT_THEMES.filter((theme) => theme.scheme === 'dark')) {
      const theme = createTheme('dark', 'comfortable', descriptor);
      if (descriptor.highContrast) continue;
      expect(theme.components.primaryButton.background.toLowerCase(), descriptor.id).toBe(
        opaqueColor(descriptor.palette.accent, theme.surfaceAlt).toLowerCase(),
      );
      expect(theme.border.toLowerCase(), descriptor.id).not.toBe('#ffffff');
    }
  });
});
