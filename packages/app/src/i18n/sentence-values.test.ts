import { afterEach, describe, expect, it } from 'vitest';
import { resolverCacheClearStatusText } from '../resolver-cache-transaction';
import { resolverSettingsStatusText } from '../resolver-settings-transaction';
import { themeParserError } from '../theme-import';
import { createI18n } from '.';
import { setActiveI18n, translateNow } from './runtime';

const spanish = async () =>
  setActiveI18n(
    await createI18n({ preference: { mode: 'explicit', locale: 'es' }, systemLocales: [] }),
  );

describe('values and counts inside sentences', () => {
  afterEach(() => setActiveI18n(undefined));

  it('uses the singular for one trap', async () => {
    await spanish();
    expect(translateNow('trapsUi.stored', { count: 1 })).toBe('1 almacenado');
    expect(translateNow('trapsUi.loaded', { count: 2 })).toBe('2 mostrados');
  });

  it('words save states and parser errors in the active language', async () => {
    const saved = () => resolverSettingsStatusText({ phase: 'queued' } as never);
    const cleared = () => resolverCacheClearStatusText({ phase: 'success' } as never);
    const parser = () =>
      (themeParserError(new Error('Theme include depth exceeds 4.')) as Error).message;
    expect([saved(), cleared()]).toEqual([
      'Save queued.',
      'Dependency cache cleared successfully.',
    ]);
    await spanish();
    expect(saved()).toBe('Guardado en cola.');
    expect(cleared()).toBe('La caché de dependencias se vació correctamente.');
    expect(parser()).toBe('La profundidad de inclusiones del tema supera 4.');
  });
});
