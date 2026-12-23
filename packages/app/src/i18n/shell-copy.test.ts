import { afterEach, describe, expect, it } from 'vitest';
import { capabilityGateModel } from '../capabilities';
import { getPaletteCommands, paletteGroupLabel } from '../command-palette';
import { KEYBOARD_ACTION_IDS, catalogActionNameKey } from '../keyboard-action-catalog';
import { getNavigationTabs } from '../navigation';
import { createI18n } from '.';
import en from './locales/en';
import { setActiveI18n, translateNow } from './runtime';

async function use(locale: 'es' | 'ar') {
  setActiveI18n(await createI18n({ preference: { mode: 'explicit', locale }, systemLocales: [] }));
}

afterEach(() => setActiveI18n(undefined));

describe('shell copy outside React', () => {
  it('answers in English before the catalog is ready, with plurals', () => {
    expect(translateNow('shellUi.import.done', { count: 1 })).toBe('Imported 1 module');
    expect(translateNow('shellUi.import.done', { count: 3 })).toBe('Imported 3 modules');
  });

  it('follows the active language for navigation, commands and capability gates', async () => {
    await use('es');
    const tabs = getNavigationTabs('expanded');
    expect(tabs.map(({ label }) => label)).toContain('Consulta');
    const commands = getPaletteCommands(tabs, true);
    const importer = commands.find(({ id }) => id === 'browse:import')!;
    expect(importer.label).toBe('Importar MIB');
    // Search works with the translated words and the English ones.
    expect(importer.keywords).toEqual(expect.arrayContaining(['archivo', 'file']));
    expect(paletteGroupLabel('Packet Console')).toBe('Consola de paquetes');
    expect(paletteGroupLabel('Light themes')).toBe('Temas claros');
    expect(
      capabilityGateModel('smtp', { state: 'unavailable', reason: 'This host cannot send email.' }),
    ).toMatchObject({
      title: 'Envío SMTP: no disponible',
      explanation: 'Este host no puede enviar correo.',
    });
    await use('ar');
    expect(translateNow('shellUi.nav.query')).toBe('الاستعلام');
  });

  it('names every catalogued keyboard action', () => {
    for (const id of Object.values(KEYBOARD_ACTION_IDS).flat()) {
      const key = catalogActionNameKey(id).split('.').at(-1)!;
      expect(en.shellUi.actionName, id).toHaveProperty(key);
    }
  });
});
