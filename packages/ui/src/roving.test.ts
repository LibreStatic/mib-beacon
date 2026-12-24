import { describe, expect, it, vi } from 'vitest';
import { handleRovingKey } from './roving';

vi.mock('react-native', () => ({ Platform: { OS: 'web' }, I18nManager: { isRTL: false } }));

function group(disabled: boolean[]) {
  const nodes = disabled.map((off) => ({
    getAttribute: (name: string) => (name === 'role' ? 'radio' : off ? 'true' : null),
    closest: () => ({ querySelectorAll: () => nodes }),
    focus: vi.fn(),
    click: vi.fn(),
  }));
  return nodes;
}

const press = (node: unknown, key: string, rtl = false) => {
  const preventDefault = vi.fn();
  handleRovingKey({ key, currentTarget: node, preventDefault }, rtl);
  return preventDefault;
};

describe('roving keys', () => {
  it('selects the focused item with Space', () => {
    const [first] = group([false, false]);
    expect(press(first, ' ')).toHaveBeenCalled();
    expect(first!.click).toHaveBeenCalledTimes(1);
  });

  it('moves with arrows, wraps, skips disabled items and mirrors in RTL', () => {
    const [first, off, last] = group([false, true, false]);
    press(first, 'ArrowRight');
    expect(last!.click).toHaveBeenCalledTimes(1);
    expect(off!.click).not.toHaveBeenCalled();
    press(last, 'ArrowDown');
    expect(first!.click).toHaveBeenCalledTimes(1);
    press(first, 'ArrowRight', true);
    expect(last!.click).toHaveBeenCalledTimes(2);
  });

  it('leaves other keys alone', () => {
    const [first] = group([false]);
    expect(press(first, 'a')).not.toHaveBeenCalled();
  });
});
