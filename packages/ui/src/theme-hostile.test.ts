import { describe, expect, it } from 'vitest';
import { resolveButtonVisualState, resolveRowVisualState } from './component-states';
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

  // The body text passes on these hover colors, so nothing repairs them, but dim text does not.
  it.each([
    ['light', '#000000', '#888888'],
    ['dark', '#ffffff', '#6f6f6f'],
  ] as const)(
    'keeps both lines of a hovered navigation row readable in a %s theme',
    (scheme, foreground, hoverBackground) => {
      const descriptor = createVscodeThemeDescriptor(
        {
          name: 'Loud hover',
          type: scheme,
          colors: { foreground, 'list.hoverBackground': hoverBackground },
        },
        undefined,
        { id: 'loud-hover', fallback: THEME_PALETTES[scheme] },
      );
      const theme = createTheme(scheme, 'comfortable', descriptor);
      const row = resolveRowVisualState(theme, { hovered: true });
      expect(row.background.toLowerCase()).toBe(hoverBackground);
      expect(colorContrast(theme.textDim, row.background)).toBeLessThan(4.5);
      for (const color of [row.foreground, row.mutedForeground, row.icon])
        expect(colorContrast(color, row.background)).toBeGreaterThanOrEqual(4.5);
    },
  );

  // The page accepts these focus colors, so nothing repairs them, but the tinted rows do not.
  it.each([
    ['light', '#000000', '#888888'],
    ['dark', '#ffffff', '#6c6c6c'],
  ] as const)(
    'keeps the focus indicator visible on selected and hovered rows in a %s theme',
    (scheme, accent, focusBorder) => {
      const page = scheme === 'light' ? '#ffffff' : '#000000';
      const descriptor = createVscodeThemeDescriptor(
        {
          name: 'Faint focus',
          type: scheme,
          colors: {
            foreground: accent,
            focusBorder,
            'sideBar.border': accent,
            'button.background': accent,
            'editor.background': page,
            'sideBar.background': page,
            'panel.background': page,
            'editorWidget.background': page,
            'list.hoverBackground': focusBorder,
          },
        },
        undefined,
        { id: 'faint-focus', fallback: THEME_PALETTES[scheme] },
      );
      const theme = createTheme(scheme, 'comfortable', descriptor);
      for (const state of [{ selected: true }, { hovered: true }]) {
        const row = resolveRowVisualState(theme, state);
        expect(colorContrast(theme.focus, row.background)).toBeLessThan(3);
        expect(colorContrast(row.focusInner, row.background)).toBeGreaterThanOrEqual(3);
      }
    },
  );

  it.each(['light', 'dark'] as const)(
    'gives a %s theme whose focus repeats its border a focus color of its own',
    (scheme) => {
      const page = scheme === 'light' ? '#ffffff' : '#000000';
      const descriptor = createVscodeThemeDescriptor(
        {
          name: 'One gray',
          type: scheme,
          colors: {
            focusBorder: '#888888',
            'sideBar.border': '#888888',
            'button.background': '#888888',
            'editor.background': page,
            'sideBar.background': page,
            'input.background': page,
          },
        },
        undefined,
        { id: 'one-gray', fallback: THEME_PALETTES[scheme] },
      );
      const theme = createTheme(scheme, 'comfortable', descriptor);
      expect(colorContrast(theme.focus, theme.border)).toBeGreaterThanOrEqual(3);
      expect(colorContrast(theme.focus, theme.bg)).toBeGreaterThanOrEqual(3);
      // Android darkens the focused control, ring and fill alike, by about 7 %.
      const dimmed = (color: string) =>
        `#${[1, 3, 5]
          .map((at) =>
            Math.round(Number.parseInt(color.slice(at, at + 2), 16) * 0.926)
              .toString(16)
              .padStart(2, '0'),
          )
          .join('')}`;
      const { background, focusInner } = theme.components.primaryButton;
      expect(colorContrast(dimmed(focusInner), dimmed(background))).toBeGreaterThanOrEqual(3);
    },
  );

  it('moves the focus away from the border even when no color stands out from both', () => {
    const colors = Object.fromEntries(
      ['editor.background', 'sideBar.background', 'input.background'].map((key) => [
        key,
        '#999999',
      ]),
    );
    const descriptor = createVscodeThemeDescriptor(
      {
        name: 'Mid gray',
        type: 'light',
        colors: { ...colors, focusBorder: '#111111', 'sideBar.border': '#111111' },
      },
      undefined,
      { id: 'mid-gray', fallback: THEME_PALETTES.light },
    );
    const theme = createTheme('light', 'comfortable', descriptor);
    expect(colorContrast(theme.focus, theme.bg)).toBeGreaterThanOrEqual(3);
    expect(colorContrast(theme.focus, theme.border)).toBeGreaterThanOrEqual(1.5);
  });

  it.each(['light', 'dark'] as const)(
    'keeps a button focus visible under the Android focus highlight for any gray %s theme',
    (scheme) => {
      const page = scheme === 'light' ? '#ffffff' : '#000000';
      const dimmed = (color: string) =>
        `#${[1, 3, 5]
          .map((at) =>
            Math.round(Number.parseInt(color.slice(at, at + 2), 16) * 0.926)
              .toString(16)
              .padStart(2, '0'),
          )
          .join('')}`;
      // Every third gray keeps this fast. It includes #666666, which a fixed margin once failed.
      for (let level = 0; level < 256; level += 3) {
        const gray = `#${level.toString(16).padStart(2, '0').repeat(3)}`;
        const descriptor = createVscodeThemeDescriptor(
          {
            name: gray,
            type: scheme,
            colors: {
              focusBorder: gray,
              'sideBar.border': gray,
              'button.background': gray,
              errorForeground: gray,
              'editor.background': page,
              'sideBar.background': page,
              'input.background': page,
            },
          },
          undefined,
          { id: gray, fallback: THEME_PALETTES[scheme] },
        );
        const { primaryButton, dangerButton } = createTheme(
          scheme,
          'comfortable',
          descriptor,
        ).components;
        const pairs = [
          [primaryButton.focusInner, primaryButton.background],
          [primaryButton.pressedFocusInner, primaryButton.pressedBackground],
          [dangerButton.focusInner, dangerButton.background],
          [dangerButton.pressedFocusInner, dangerButton.pressedBackground],
        ] as const;
        for (const [ring, fill] of pairs) {
          expect(colorContrast(ring, fill), `${gray} ${ring} on ${fill}`).toBeGreaterThanOrEqual(3);
          expect(
            colorContrast(dimmed(ring), dimmed(fill)),
            // A screen rounds the tinted channels its own way, so exactly 3:1 is not enough.
            `${gray} ${ring} on ${fill}, dimmed`,
          ).toBeGreaterThanOrEqual(3.05);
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
