import { act, createElement } from 'react';
import { createRoot } from 'test-renderer';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => ({ OS: 'android', handlers: [] as (() => boolean)[] }));
vi.mock('react-native', () => ({
  Platform: native,
  BackHandler: {
    addEventListener: (_name: string, handler: () => boolean) => {
      native.handlers.push(handler);
      return { remove: () => native.handlers.splice(native.handlers.indexOf(handler), 1) };
    },
  },
}));

import { useHardwareBack } from './hardware-back';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function mount(onBack?: () => void) {
  const View = ({ back }: { back: (() => void) | undefined }) => {
    useHardwareBack(back);
    return null;
  };
  const root = createRoot();
  const render = (back?: () => void) => act(() => root.render(createElement(View, { back })));
  render(onBack);
  return { render, unmount: () => act(() => root.unmount()) };
}

/** Android asks the newest handler first and leaves the app when none answers. */
const pressBack = () => [...native.handlers].reverse().some((handler) => handler());

describe('useHardwareBack', () => {
  beforeEach(() => {
    native.OS = 'android';
    native.handlers.length = 0;
  });

  it('answers Back only while a view can go back', () => {
    const onBack = vi.fn();
    const { render, unmount } = mount();
    expect(pressBack()).toBe(false);
    render(onBack);
    expect(pressBack()).toBe(true);
    expect(onBack).toHaveBeenCalledOnce();
    render();
    expect(pressBack()).toBe(false);
    render(onBack);
    unmount();
    expect(pressBack()).toBe(false);
  });

  it('calls the latest callback and keeps the newest view first', () => {
    const [stale, page, drawer] = [vi.fn(), vi.fn(), vi.fn()];
    const { render } = mount(stale);
    const inner = mount(drawer);
    render(page);
    pressBack();
    expect(drawer).toHaveBeenCalledOnce();
    expect(page).not.toHaveBeenCalled();
    inner.unmount();
    pressBack();
    expect(page).toHaveBeenCalledOnce();
    expect(stale).not.toHaveBeenCalled();
  });

  it('leaves other platforms alone', () => {
    native.OS = 'web';
    mount(vi.fn());
    expect(native.handlers).toHaveLength(0);
  });
});
