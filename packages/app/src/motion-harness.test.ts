import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function storeForMode(mode: string | undefined) {
  vi.resetModules();
  vi.stubGlobal('__MIBBEACON_MOTION_MODE__', mode);
  return (await import('./store')).useAppStore.getState();
}

describe('screenshot harness motion mode', () => {
  it.each([
    ['visual-regression', { visual: true, capture: false }],
    ['capture', { visual: false, capture: true }],
  ])('forces instant motion in %s mode, even when Full is preferred', async (mode, expected) => {
    const state = await storeForMode(mode);
    expect(state.motionVisualRegressionMode).toBe(expected.visual);
    expect(state.motionCaptureMode).toBe(expected.capture);
    state.setMotionPreference('full');
    const { useAppStore } = await import('./store');
    expect(useAppStore.getState().motionResolution).toBe('reduce');
  });

  it('leaves motion to the user when no harness is active', async () => {
    const state = await storeForMode(undefined);
    expect(state.motionVisualRegressionMode).toBe(false);
    expect(state.motionCaptureMode).toBe(false);
    state.setMotionPreference('full');
    const { useAppStore } = await import('./store');
    expect(useAppStore.getState().motionResolution).toBe('full');
  });
});
