import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MOTION_STORAGE_KEY,
  createMotionPreferenceController,
  parseMotionPreference,
  readMotionPreference,
  serializeMotionPreference,
} from './motion-preference';
import { configureThemeStorage, useAppStore } from './store';

afterEach(() => vi.unstubAllGlobals());

function createStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      items.set(key, value);
    },
  };
}

function storage() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      values.set(key, value);
    }),
  };
}

describe('motion preference', () => {
  it('uses the versioned storage shape and defaults invalid values to System', async () => {
    expect(MOTION_STORAGE_KEY).toBe('mibbeacon:motion:v1');
    expect(serializeMotionPreference('full')).toBe('{"mode":"full"}');
    expect(parseMotionPreference(null)).toBe('system');
    expect(parseMotionPreference('{"mode":"bogus"}')).toBe('system');
    expect(parseMotionPreference('{"mode":null}')).toBe('system');
    expect(parseMotionPreference('x'.repeat(257))).toBe('system');
    expect(
      await readMotionPreference({ getItem: async () => 'not-json', setItem: () => undefined }),
    ).toBe('system');
  });

  it('uses the platform reduced-motion setting when no environment override is given', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const controller = createMotionPreferenceController({
      getItem: () => null,
      setItem: () => undefined,
    });

    expect(controller.snapshot()).toMatchObject({
      confirmed: 'system',
      draft: 'system',
      systemReducedMotion: true,
      resolved: 'reduce',
    });
  });

  it('hydrates the versioned storage key and follows system changes', async () => {
    const persisted = storage();
    persisted.values.set(MOTION_STORAGE_KEY, '{"mode":"system"}');
    expect(await readMotionPreference(persisted)).toBe('system');
    const controller = createMotionPreferenceController(persisted, 'system', {
      systemReducedMotion: false,
    });
    expect(controller.snapshot().resolved).toBe('full');
    controller.setSystemReducedMotion(true);
    expect(controller.snapshot().resolved).toBe('reduce');
    controller.setCaptureMode(true);
    expect(controller.snapshot().resolved).toBe('reduce');
    controller.setCaptureMode(false);
    controller.setVisualRegressionMode(true);
    expect(controller.snapshot().resolved).toBe('reduce');
    controller.setVisualRegressionMode(false);
    controller.set('full');
    expect(controller.snapshot().resolved).toBe('full');
  });

  it('does not let stale writes overwrite the latest confirmed value', async () => {
    const writes: Array<{ resolve: () => void; value: string }> = [];
    const adapter = {
      getItem: () => null,
      setItem: (_key: string, value: string) =>
        new Promise<void>((resolve) => writes.push({ resolve, value })),
    };
    const controller = createMotionPreferenceController(adapter);
    controller.set('full');
    controller.set('reduce');
    writes[0].resolve();
    await Promise.resolve();
    expect(controller.snapshot().confirmed).toBe('system');
    writes[1].resolve();
    await Promise.resolve();
    expect(controller.snapshot().confirmed).toBe('reduce');
  });

  it('restores the confirmed value after the current write is rejected', async () => {
    const controller = createMotionPreferenceController({
      getItem: () => null,
      setItem: async () => {
        throw new Error('storage unavailable');
      },
    });
    controller.set('full');
    await Promise.resolve();
    await Promise.resolve();

    expect(controller.snapshot()).toMatchObject({
      confirmed: 'system',
      draft: 'system',
      phase: 'error',
      error: 'storage unavailable',
      resolved: 'full',
    });
  });
});

describe('store motion hydration', () => {
  it('hydrates the preference from mibbeacon:motion:v1', async () => {
    const storage = createStorage({ [MOTION_STORAGE_KEY]: '{"mode":"reduce"}' });
    await configureThemeStorage(storage);
    const state = useAppStore.getState();
    expect(state.motionHydrated).toBe(true);
    expect(state.motionPreference).toBe('reduce');
    expect(state.motionResolution).toBe('reduce');
  });

  it('falls back to System when the persisted value is invalid', async () => {
    const storage = createStorage({ [MOTION_STORAGE_KEY]: '{"mode":"off"}' });
    await configureThemeStorage(storage);
    expect(useAppStore.getState().motionPreference).toBe('system');
  });

  it('keeps a newer user change when hydration resolves late', async () => {
    let resolveMotionRead: (value: string | null) => void = () => undefined;
    const items = new Map<string, string>([[MOTION_STORAGE_KEY, '{"mode":"reduce"}']]);
    const storage = {
      getItem: (key: string) =>
        key === MOTION_STORAGE_KEY
          ? new Promise<string | null>((resolve) => {
              resolveMotionRead = resolve;
            })
          : (items.get(key) ?? null),
      setItem: (key: string, value: string) => {
        items.set(key, value);
      },
    };
    const hydrating = configureThemeStorage(storage);
    useAppStore.getState().setMotionPreference('full');
    resolveMotionRead('{"mode":"reduce"}');
    await hydrating;
    expect(useAppStore.getState()).toMatchObject({
      motionPreference: 'full',
      motionHydrated: true,
    });
  });

  it('keeps motion hydration independent from another preference change', async () => {
    const storage = createStorage({ [MOTION_STORAGE_KEY]: '{"mode":"reduce"}' });
    const hydrating = configureThemeStorage(storage);
    useAppStore.getState().setDensityMode('compact');
    await hydrating;

    expect(useAppStore.getState()).toMatchObject({
      densityMode: 'compact',
      motionPreference: 'reduce',
      motionHydrated: true,
      motionResolution: 'reduce',
    });
  });

  it('applies capture and visual-regression precedence through the store', async () => {
    await configureThemeStorage(createStorage());
    useAppStore.getState().setMotionPreference('full');
    useAppStore.getState().setMotionSystemReducedMotion(true);
    expect(useAppStore.getState().motionResolution).toBe('full');

    useAppStore.getState().setMotionCaptureMode(true);
    expect(useAppStore.getState().motionResolution).toBe('reduce');
    useAppStore.getState().setMotionCaptureMode(false);
    useAppStore.getState().setMotionVisualRegressionMode(true);
    expect(useAppStore.getState().motionResolution).toBe('reduce');
  });
});
