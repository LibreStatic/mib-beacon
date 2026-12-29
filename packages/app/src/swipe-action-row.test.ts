import { act, createElement } from 'react';
import { createRoot } from 'test-renderer';
import { describe, expect, it, vi } from 'vitest';

const responder: { handlers?: Record<string, (...args: unknown[]) => void> } = {};

vi.mock('react-native', () => ({
  Animated: {
    View: 'AnimatedView',
    Value: class {
      setValue() {}
    },
    spring: () => ({ start: (done?: () => void) => done?.() }),
  },
  PanResponder: {
    create: (handlers: Record<string, (...args: unknown[]) => void>) => {
      responder.handlers = handlers;
      return { panHandlers: {} };
    },
  },
  StyleSheet: { create: <T>(styles: T) => styles, absoluteFillObject: {} },
  View: 'View',
}));

vi.mock('@mibbeacon/ui', () => ({
  a11yState: (state: object) => ({ accessibilityState: state }),
  useMotionResolution: () => 'full',
  useModalAnimation: (animation: string) => animation,
  isRtlLayout: () => false,
  readerGroup: () => ({ accessible: true }),
  Text: 'Text',
  useTheme: () => ({ bg: '#101820', semantic: { status: { up: '#0f0', down: '#f00' } } }),
}));

import { SwipeActionRow } from './components/SwipeActionRow';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('swipe action row', () => {
  it('draws its action labels only while dragging, over an opaque row', () => {
    const renderer = createRoot();
    act(() => {
      renderer.render(
        createElement(
          SwipeActionRow,
          {
            accessibilityLabel: 'Trap',
            leftLabel: 'Delete',
            rightLabel: 'Read',
            onSwipeLeft: () => undefined,
            onSwipeRight: () => undefined,
          } as Parameters<typeof SwipeActionRow>[0],
          'row',
        ),
      );
    });
    const labels = () => renderer.container.queryAll((node) => node.type === 'Text').length;
    expect(labels()).toBe(0);
    const row = renderer.container.queryAll((node) => node.type === 'AnimatedView')[0]!;
    expect(row.props.style).toMatchObject({ backgroundColor: '#101820' });
    act(() => responder.handlers!.onPanResponderGrant!());
    expect(labels()).toBe(2);
    act(() => responder.handlers!.onPanResponderTerminate!());
    expect(labels()).toBe(0);
    act(() => renderer.unmount());
  });
});
