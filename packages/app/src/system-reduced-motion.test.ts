import { readFileSync } from 'node:fs';
import { act, createElement } from 'react';
import { createRoot } from 'test-renderer';
import { describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  seen: [] as boolean[],
  listener: undefined as ((reduced: boolean) => void) | undefined,
  removed: 0,
}));

vi.mock('react-native', () => ({
  AccessibilityInfo: {
    isReduceMotionEnabled: () => Promise.resolve(true),
    addEventListener: (_name: string, listener: (reduced: boolean) => void) => {
      state.listener = listener;
      return { remove: () => (state.removed += 1) };
    },
  },
}));
vi.mock('./store', () => ({
  useAppStore: {
    getState: () => ({
      setMotionSystemReducedMotion: (reduced: boolean) => state.seen.push(reduced),
    }),
  },
}));

import { useSystemReducedMotion } from './system-reduced-motion';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function Probe() {
  useSystemReducedMotion();
  return null;
}

describe('system reduced motion', () => {
  it('applies the current setting, follows changes and unsubscribes', async () => {
    const root = createRoot();
    await act(async () => root.render(createElement(Probe)));
    expect(state.seen).toEqual([true]);

    act(() => state.listener?.(false));
    expect(state.seen).toEqual([true, false]);

    act(() => root.unmount());
    expect(state.removed).toBe(1);
    state.listener?.(true);
    expect(state.seen).toEqual([true, false]);
  });

  it('is mounted by the application root', () => {
    const source = readFileSync(new URL('./AppRoot.tsx', import.meta.url), 'utf8');
    expect(source).toContain('useSystemReducedMotion();');
  });
});
