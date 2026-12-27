import { act, createElement } from 'react';
import { createRoot } from 'test-renderer';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({ OS: 'web' }));
vi.mock('react-native', () => ({ Platform: platform }));

import { focusBorder, useFocusRing } from './focus-ring';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('focus ring', () => {
  beforeEach(() => {
    platform.OS = 'web';
  });

  it('keeps the outer size of a control when the border grows', () => {
    const resting = focusBorder(false, 16, 10);
    const focused = focusBorder(true, 16, 10);

    expect(focused.borderWidth).toBe(2);
    expect(focused.borderWidth + focused.paddingHorizontal).toBe(
      resting.borderWidth + resting.paddingHorizontal,
    );
    expect(focused.borderWidth + focused.paddingVertical!).toBe(
      resting.borderWidth + resting.paddingVertical!,
    );
    expect(focusBorder(true, 10)).not.toHaveProperty('paddingVertical');
  });

  it('drops the ring when the control becomes disabled and does not bring it back', () => {
    let ring!: ReturnType<typeof useFocusRing>;
    function Probe({ disabled }: { disabled: boolean }) {
      ring = useFocusRing(disabled);
      return null;
    }
    const renderer = createRoot();
    const render = (disabled: boolean) =>
      act(() => renderer.render(createElement(Probe, { disabled })));

    render(false);
    act(() => ring.onFocus());
    expect(ring.focused).toBe(true);
    render(true);
    expect(ring.focused).toBe(false);
    render(false);
    expect(ring.focused).toBe(false);
  });

  it('keeps the ring of a disabled control on Android, which keeps its focus', () => {
    platform.OS = 'android';
    let ring!: ReturnType<typeof useFocusRing>;
    function Probe() {
      ring = useFocusRing(true);
      return null;
    }
    act(() => createRoot().render(createElement(Probe)));
    act(() => ring.onFocus());
    expect(ring.focused).toBe(true);
    act(() => ring.onBlur());
    expect(ring.focused).toBe(false);
  });
});
