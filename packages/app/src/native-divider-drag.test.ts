import { act, createElement } from 'react';
import { createRoot } from 'test-renderer';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Gesture = { dx: number; dy: number };
type Handlers = Record<string, (event: unknown, gesture: Gesture) => unknown>;
const pan = vi.hoisted(() => ({ created: 0, handlers: null as null | Handlers }));

vi.mock('react-native', () => ({
  BackHandler: { addEventListener: () => ({ remove: () => undefined }) },
  PanResponder: {
    create: (handlers: Handlers) => {
      pan.created += 1;
      pan.handlers = handlers;
      return { panHandlers: { testID: 'drag' } };
    },
  },
  Platform: { OS: 'android' },
  Pressable: 'Pressable',
  StyleSheet: { create: <T>(styles: T) => styles, hairlineWidth: 1 },
  View: 'View',
}));
vi.mock('@mibbeacon/ui', async () => ({
  ...(await import('@mibbeacon/ui/hardware-back')),
  FocusPressable: 'Pressable',
  Button: 'Button',
  isRtlLayout: () => false,
  useTheme: () => ({ accentSoft: '#123456', border: '#abcdef', components: { divider: '#abc' } }),
}));

import { ContainerAwareSplitWorkspace } from './components/SplitWorkspace';
import {
  resetVerticalDockLayouts,
  VerticalDockWorkspace,
} from './components/VerticalDockWorkspace';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const at = (dx: number, dy: number) => ({ dx, dy });
const styles = (node: { props: Record<string, unknown> }) =>
  Object.assign({}, ...[node.props.style].flat(3).filter(Boolean)) as Record<string, unknown>;

describe('pane dividers on native', () => {
  beforeEach(() => {
    pan.created = 0;
    pan.handlers = null;
  });

  it('drags the docked console and keeps one responder', () => {
    const renderer = createRoot();
    const mount = () =>
      act(() =>
        renderer.render(
          createElement(VerticalDockWorkspace, {
            storageId: 'test',
            main: createElement('Main'),
            dock: createElement('Dock'),
          }),
        ),
      );
    mount();
    const root = renderer.container.queryAll(
      (node) => typeof node.props.onLayout === 'function',
    )[0]!;
    const layout = (height: number) =>
      act(() => root.props.onLayout({ nativeEvent: { layout: { height } } }));
    const mainPane = () =>
      renderer.container.queryAll((node) => styles(node).height !== undefined)[0]!;
    layout(1000);
    expect(styles(mainPane())).toMatchObject({ flexBasis: 'auto', height: '65%' });

    expect(pan.handlers!.onMoveShouldSetPanResponderCapture!({}, at(30, 1))).toBe(false);
    expect(pan.handlers!.onMoveShouldSetPanResponderCapture!({}, at(0, -6))).toBe(true);
    act(() => void pan.handlers!.onPanResponderGrant!({}, at(0, 0)));
    act(() => void pan.handlers!.onPanResponderMove!({}, at(0, -100)));
    act(() => void pan.handlers!.onPanResponderMove!({}, at(0, -200)));
    expect(styles(mainPane()).height).toBe('45%');
    expect(pan.created).toBe(1);

    // Less height after a rotation keeps both minimums, and the choice returns with the space.
    act(() => void pan.handlers!.onPanResponderMove!({}, at(0, 400)));
    expect(styles(mainPane()).height).toBe('81%');
    layout(500);
    expect(styles(mainPane()).height).toBe('62%');
    // A drag against the limit moves nothing, so it does not replace the choice.
    act(() => void pan.handlers!.onPanResponderGrant!({}, at(0, 0)));
    act(() => void pan.handlers!.onPanResponderMove!({}, at(0, 40)));
    expect(styles(mainPane()).height).toBe('62%');
    layout(1000);
    expect(styles(mainPane()).height).toBe('81%');

    // A space too short for both minimums still follows the finger instead of jumping to half.
    layout(300);
    act(() => void pan.handlers!.onPanResponderGrant!({}, at(0, 0)));
    act(() => void pan.handlers!.onPanResponderMove!({}, at(0, -30)));
    expect(styles(mainPane()).height).toBe('68.89%');
    layout(1000);
    act(() => void pan.handlers!.onPanResponderMove!({}, at(0, 400)));

    // Another page unmounts it: the size stays until the layouts are reset.
    const dockSize = () => {
      act(() => renderer.render(createElement('Main')));
      mount();
      return styles(mainPane()).height;
    };
    expect(dockSize()).toBe('81%');
    resetVerticalDockLayouts();
    expect(dockSize()).toBe('65%');
  });

  it('drags a side-by-side split', () => {
    const renderer = createRoot();
    act(() =>
      renderer.render(
        createElement(ContainerAwareSplitWorkspace, {
          workspace: 'browse',
          minPrimary: 200,
          minSecondary: 200,
          primary: createElement('Primary'),
          secondary: createElement('Secondary'),
        }),
      ),
    );
    // The workspace measures itself, and then the split inside it does.
    for (const index of [0, 1]) {
      const measured = renderer.container.queryAll(
        (node) => typeof node.props.onLayout === 'function',
      )[index]!;
      act(() => measured.props.onLayout({ nativeEvent: { layout: { width: 1009 } } }));
    }
    const width = () =>
      styles(
        renderer.container.queryAll(
          (node) => typeof styles(node).width === 'number' && styles(node).flexBasis === 'auto',
        )[0]!,
      ).width as number;
    const before = width();
    act(() => void pan.handlers!.onPanResponderGrant!({}, at(0, 0)));
    act(() => void pan.handlers!.onPanResponderMove!({}, at(100, 0)));
    expect(width()).toBeCloseTo(before + 100, 0);
  });
});
