import { describe, expect, it } from 'vitest';
import {
  LOCALE_STORAGE_KEY,
  createLocalePreferenceController,
  defaultLocalePreference,
  parseLocalePreference,
  serializeLocalePreference,
} from './locale-storage';

describe('locale storage', () => {
  it('uses system mode for missing, malformed, and unsupported persisted values', () => {
    expect(parseLocalePreference(null)).toEqual(defaultLocalePreference());
    expect(parseLocalePreference('{bad')).toEqual(defaultLocalePreference());
    expect(parseLocalePreference(JSON.stringify({ mode: 'explicit', locale: 'xx' }))).toEqual(
      defaultLocalePreference(),
    );
    expect(parseLocalePreference(JSON.stringify({ mode: 'explicit', locale: 'es' }))).toEqual({
      mode: 'explicit',
      locale: 'es',
    });
  });

  it('serializes the stable storage shape', () => {
    expect(serializeLocalePreference({ mode: 'explicit', locale: 'ar' })).toBe(
      '{"mode":"explicit","locale":"ar"}',
    );
    expect(LOCALE_STORAGE_KEY).toBe('mibbeacon:locale:v1');
  });

  it('keeps newer in-memory preference authoritative over stale write completions', async () => {
    const resolvers: Array<() => void> = [];
    const values: string[] = [];
    const controller = createLocalePreferenceController({
      getItem: () => null,
      setItem: (_key, value) =>
        new Promise<void>((resolve) => {
          values.push(value);
          resolvers.push(resolve);
        }),
    });
    controller.set({ mode: 'explicit', locale: 'es' });
    await Promise.resolve();
    controller.set({ mode: 'explicit', locale: 'ar' });
    await Promise.resolve();
    resolvers[0]?.();
    await Promise.resolve();
    expect(controller.snapshot().draft).toEqual({ mode: 'explicit', locale: 'ar' });
    expect(controller.snapshot().confirmed).toEqual(defaultLocalePreference());
    resolvers[1]?.();
    await Promise.resolve();
    expect(controller.snapshot()).toMatchObject({
      confirmed: { mode: 'explicit', locale: 'ar' },
      draft: { mode: 'explicit', locale: 'ar' },
      phase: 'success',
    });
    expect(values).toHaveLength(2);
  });

  it('reverts the draft on authoritative storage rejection', async () => {
    const controller = createLocalePreferenceController({
      getItem: () => null,
      setItem: async () => {
        throw new Error('storage unavailable');
      },
    });
    controller.set({ mode: 'explicit', locale: 'fr' });
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.snapshot()).toMatchObject({
      confirmed: { mode: 'system' },
      draft: { mode: 'system' },
      phase: 'error',
      error: 'storage unavailable',
    });
  });
});
