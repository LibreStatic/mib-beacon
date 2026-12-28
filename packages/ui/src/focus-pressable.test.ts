import { act, createElement, useEffect } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({ OS: 'android' }));
const press = vi.hoisted(() => ({ held: false }));
vi.mock('react-native', async () => {
  const React = await import('react');
  return {
    Platform: platform,
    // The real control hands its press state to function children.
    Pressable: ({ children, ...props }: Record<string, unknown>) =>
      React.createElement(
        'Pressable',
        props,
        typeof children === 'function' ? children({ pressed: press.held }) : children,
      ),
    StyleSheet: {
      absoluteFill: { position: 'absolute' },
      create: <T>(styles: T) => styles,
      flatten: (style: unknown) => Object.assign({}, ...[style].flat(9).filter(Boolean)),
    },
    View: 'View',
  };
});
vi.mock('./theme', () => ({
  useTheme: () => ({
    focus: '#00f',
    components: {
      disabled: { background: '#444' },
      selected: { focusInner: '#ff0' },
      hover: { background: '#222', focusInner: '#f0f' },
    },
  }),
}));

import { FocusPressable, type FocusPressableProps } from './focus-pressable';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function mount(props: FocusPressableProps) {
  const root = createRoot();
  const render = (next: FocusPressableProps) =>
    act(() => root.render(createElement(FocusPressable, next)));
  render(props);
  const control = () =>
    root.container.queryAll((node: TestInstance) => node.type === 'Pressable')[0]!;
  const send = (name: 'onFocus' | 'onBlur') => act(() => control().props[name]({}));
  const ring = () => {
    const views = root.container.queryAll((node: TestInstance) => node.type === 'View');
    return views.length ? Object.assign({}, ...views[0]!.props.style.flat(9)) : null;
  };
  return { render, send, ring };
}

describe('FocusPressable', () => {
  beforeEach(() => {
    platform.OS = 'android';
    press.held = false;
  });

  it('draws a ring over the control only while it has the focus', () => {
    const onFocus = vi.fn();
    const { send, ring } = mount({ onFocus, style: () => ({ borderRadius: 6 }) });
    expect(ring()).toBeNull();
    send('onFocus');
    expect(onFocus).toHaveBeenCalledOnce();
    expect(ring()).toMatchObject({ borderWidth: 2, borderColor: '#00f', borderRadius: 6 });
    send('onBlur');
    expect(ring()).toBeNull();
  });

  it('uses the ring color of the surface below it', () => {
    const selected = mount({ accessibilityState: { selected: true } });
    selected.send('onFocus');
    expect(selected.ring()).toMatchObject({ borderColor: '#ff0' });
    const fixed = mount({ accessibilityState: { selected: true }, focusColor: '#0f0' });
    fixed.send('onFocus');
    expect(fixed.ring()).toMatchObject({ borderColor: '#0f0' });
  });

  it('uses the hover ring only for a control that takes the hover fill', () => {
    press.held = true;
    const row = mount({ style: ({ pressed }) => (pressed ? { backgroundColor: '#222' } : null) });
    row.send('onFocus');
    expect(row.ring()).toMatchObject({ borderColor: '#f0f' });
    // An action inside a selected row has the row's ring color until it takes the hover fill.
    const action = mount({
      focusColor: '#0f0',
      style: ({ pressed }) => (pressed ? { backgroundColor: '#222' } : null),
    });
    action.send('onFocus');
    expect(action.ring()).toMatchObject({ borderColor: '#f0f' });
    action.render({ focusColor: '#0f0' });
    expect(action.ring()).toMatchObject({ borderColor: '#0f0' });
    const card = mount({ style: { backgroundColor: '#333' } });
    card.send('onFocus');
    expect(card.ring()).toMatchObject({ borderColor: '#00f' });
  });

  it('ignores the selection of a control that takes the disabled fill', () => {
    const row = mount({
      accessibilityState: { selected: true },
      style: { backgroundColor: '#444' },
    });
    row.send('onFocus');
    expect(row.ring()).toMatchObject({ borderColor: '#00f' });
  });

  it('keeps the ring of a control that becomes disabled until the focus leaves it', () => {
    const { render, send, ring } = mount({});
    send('onFocus');
    render({ disabled: true });
    expect(ring()).not.toBeNull();
    send('onBlur');
    expect(ring()).toBeNull();
  });

  it('keeps its children mounted when the focus comes and goes', () => {
    const mounts = vi.fn();
    const Child = () => {
      useEffect(() => mounts(), []);
      return null;
    };
    const { send } = mount({ children: [createElement(Child, { key: 'a' }), 'text'] });
    send('onFocus');
    send('onBlur');
    expect(mounts).toHaveBeenCalledOnce();
  });

  it('leaves the outline to the browser on the web', () => {
    platform.OS = 'web';
    const { send, ring } = mount({});
    send('onFocus');
    expect(ring()).toBeNull();
  });
});
