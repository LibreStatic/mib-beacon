import { act, createElement } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';
import { expect, it, vi } from 'vitest';
import type * as ThemeValues from './theme-values';

vi.mock('react-native', () => ({
  Platform: { OS: 'android' },
  Pressable: 'Pressable',
  StyleSheet: { create: <T>(styles: T) => styles },
  View: 'View',
}));
vi.mock('./text', () => ({ Text: 'Text' }));
vi.mock('./icon', () => ({ Icon: 'Icon' }));
vi.mock('./direction', () => ({ LtrText: 'LtrText' }));
vi.mock('./theme', async () => {
  const { createTheme } = await vi.importActual<typeof ThemeValues>('./theme-values');
  return { useTheme: () => createTheme('dark', 'comfortable') };
});

import { ListRow } from './list-row';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

it.each([false, true])('rings all four edges of a focused row (selected: %s)', (selected) => {
  const root = createRoot();
  act(() =>
    root.render(
      createElement(ListRow, { title: 'Row', selected, divider: true, onPress: vi.fn() }),
    ),
  );
  const row = () => root.container.queryAll((node: TestInstance) => node.type === 'Pressable')[0]!;
  act(() => row().props.onFocus({}));
  const style = Object.assign({}, ...row().props.style({ pressed: false }).flat(9).filter(Boolean));
  const edges = ['Top', 'End', 'Bottom', 'Start'].map((edge) => style[`border${edge}Color`]);
  expect(new Set(edges).size).toBe(1);
  expect(edges[0]).toMatch(/^#/);
});
