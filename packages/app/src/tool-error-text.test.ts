import { afterEach, describe, expect, it } from 'vitest';
import { createI18n } from './i18n';
import { setActiveI18n } from './i18n/runtime';
import { toolErrorText } from './tool-error-text';

describe('tool error text', () => {
  afterEach(() => setActiveI18n(undefined));

  it('translates known engine errors and keeps the detail', async () => {
    setActiveI18n(
      await createI18n({ preference: { mode: 'explicit', locale: 'es' }, systemLocales: [] }),
    );
    expect(toolErrorText('Invalid IPv4 address: 999.0.0.1')).toBe(
      'Dirección IPv4 no válida: 999.0.0.1',
    );
    expect(toolErrorText('Discovery target has 512 hosts and exceeds the 254 host limit')).toBe(
      'El destino de descubrimiento tiene 512 hosts y supera el límite de 254.',
    );
  });

  it('leaves unknown engine detail untouched', () => {
    expect(toolErrorText('EACCES: ping')).toBe('EACCES: ping');
  });
});
