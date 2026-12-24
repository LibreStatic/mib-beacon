import { describe, expect, it } from 'vitest';
import { CODE_OSS_DEFAULT_THEMES } from './default-themes';
import type { Theme } from './theme-types';
import { createTheme, THEME_PALETTES } from './theme-values';
import { colorContrast, createVscodeThemeDescriptor } from './vscode-theme';

/** A theme whose every color is the same, the worst case for derived tokens. */
const flat = (color: string, type: 'dark' | 'light') =>
  createVscodeThemeDescriptor(
    {
      name: 'Flat',
      type,
      colors: Object.fromEntries(
        [
          'editor.background',
          'editorWidget.background',
          'sideBar.background',
          'foreground',
          'descriptionForeground',
          'focusBorder',
          'button.background',
          'button.foreground',
          'textLink.foreground',
          'errorForeground',
          'list.activeSelectionBackground',
          'list.hoverBackground',
        ].map((key) => [key, color]),
      ),
    },
    undefined,
    { id: `flat-${type}-${color}`, fallback: THEME_PALETTES[type] },
  );

const themes: Theme[] = [
  ...CODE_OSS_DEFAULT_THEMES.map((item) => createTheme(item.scheme, 'comfortable', item)),
  createTheme('light', 'compact'),
  createTheme('dark', 'compact'),
  ...(['#000000', '#ffffff', '#777777', '#ff00ff', '#ffff00'] as const).flatMap((color) =>
    (['dark', 'light'] as const).map((type) => createTheme(type, 'compact', flat(color, type))),
  ),
];

describe('derived design tokens', () => {
  it.each(themes.map((theme) => [theme.id, theme] as const))('%s stays readable', (_id, theme) => {
    const { selected, table, status, divider, primaryButton } = theme.components;
    for (const [foreground, background] of [
      [selected.foreground, selected.background],
      [selected.mutedForeground, selected.background],
      [selected.icon, selected.background],
      [table.headerForeground, table.headerBackground],
      [table.headerAccent, table.headerBackground],
      [primaryButton.foreground, primaryButton.background],
      ...Object.values(status).map((tone) => [tone.foreground, tone.background]),
    ] as const) {
      expect(colorContrast(foreground, background)).toBeGreaterThanOrEqual(4.5);
    }
    // The selection bar is the non-text cue of a selected row.
    expect(colorContrast(selected.border, selected.background)).toBeGreaterThanOrEqual(3);
    expect(divider.toLowerCase()).not.toBe(theme.surface.toLowerCase());
  });
});
