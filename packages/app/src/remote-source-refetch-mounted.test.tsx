import { act, createElement } from 'react';
import { createRoot } from 'test-renderer';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  Pressable: 'Pressable',
  ScrollView: 'ScrollView',
  StyleSheet: { create: <T,>(styles: T) => styles, hairlineWidth: 1 },
  View: 'View',
}));

vi.mock('@mibbeacon/ui', () => ({
  FocusPressable: 'Pressable',
  a11yState: (state: object) => ({ accessibilityState: state }),
  rovingProps: () => ({}),
  Button: 'Button',
  EmptyState: 'EmptyState',
  Icon: 'Icon',
  Label: 'Label',
  Mono: 'Mono',
  Pill: 'Pill',
  SectionTitle: 'SectionTitle',
  Text: 'Text',
  useTheme: () => ({
    components: { selected: {}, hover: {}, divider: '#667085' },
  }),
}));

import { RemoteSourceBrowser } from './components/RemoteSourceBrowser';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
const source = (lastResult: string) => ({
  id: 'dav',
  name: 'Lab',
  kind: 'webdav',
  enabled: true,
  stats: { lastResult },
});

describe('remote source browser', () => {
  it('does not list again when the parent only passes new objects or new statistics', async () => {
    const calls = vi.fn();
    const render = (lastResult: string) =>
      createElement(RemoteSourceBrowser, {
        sources: [source(lastResult)] as never,
        onBrowse: async (...args: unknown[]) => {
          calls(...args);
          return { entries: [] };
        },
        onConfigureSources: () => undefined,
      });
    const root = createRoot();
    await act(async () => root.render(render('a')));
    await settle();
    await act(async () => root.render(render('b')));
    await settle();
    expect(calls).toHaveBeenCalledTimes(1);
    await act(async () => root.unmount());
  });
});
