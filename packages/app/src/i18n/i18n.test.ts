import { describe, expect, it } from 'vitest';
import {
  anchorRtlText,
  createI18n,
  createTypedTranslator,
  isRtlLocale,
  pseudoCatalog,
} from './index';
import { ENGLISH_CATALOG } from './types';
import { expandPseudoLocale } from './pseudo';

describe('typed i18n core', () => {
  it('falls back to English and selects Spanish from a regional locale', async () => {
    const english = await createI18n({ preference: { mode: 'system' }, systemLocales: ['ja-JP'] });
    expect(english.t('common.greeting', { name: 'Ada' })).toBe('Hello, Ada!');

    const spanish = await createI18n({ preference: { mode: 'system' }, systemLocales: ['es-AR'] });
    expect(spanish.language).toBe('es');
    expect(spanish.t('common.greeting', { name: 'Ada' })).toBe('¡Hola, Ada!');
  });

  it('supports RTL Arabic and one/count plural variants', async () => {
    const arabic = await createI18n({
      preference: { mode: 'explicit', locale: 'ar' },
      systemLocales: ['en-US'],
    });
    expect(isRtlLocale(arabic.language)).toBe(true);
    expect(arabic.t('common.item', { count: 1 })).toBe('\u200f1 عنصر');
    expect(arabic.t('common.item', { count: 3 })).toBe('\u200f3 عناصر');
  });

  it('translates the bounded Settings language section and keeps Arabic RTL', async () => {
    const spanish = await createI18n({
      preference: { mode: 'explicit', locale: 'es' },
      systemLocales: [],
    });
    const arabic = await createI18n({
      preference: { mode: 'explicit', locale: 'ar' },
      systemLocales: [],
    });

    expect(createTypedTranslator(spanish)('settings.language')).toBe('Idioma y región');
    expect(createTypedTranslator(spanish)('settings.system')).toBe('Predeterminado del sistema');
    expect(createTypedTranslator(arabic)('settings.language')).toBe('اللغة والمنطقة');
    expect(isRtlLocale(arabic.language)).toBe(true);
  });

  it('escapes interpolated values and preserves placeholders in pseudo locales', async () => {
    const english = await createI18n({
      preference: { mode: 'explicit', locale: 'en' },
      systemLocales: [],
    });
    expect(english.t('common.escapedValue', { value: '<strong>unsafe</strong>' })).toContain(
      '&lt;strong&gt;unsafe&lt;&#x2F;strong&gt;',
    );
    expect(expandPseudoLocale('Hello {{name}}')).toContain('{{name}}');
    expect(pseudoCatalog('en-XA', ENGLISH_CATALOG).common.greeting).toContain('{{name}}');

    const pseudo = await createI18n({
      preference: { mode: 'system' },
      systemLocales: ['en-XA'],
      includePseudoLocales: true,
    });
    expect(pseudo.language).toBe('en-XA');
    expect(pseudo.t('common.greeting', { name: 'Ada' })).toContain('HHeelllloo');
  });

  it('fails loudly when a translation key is missing', async () => {
    const english = await createI18n({
      preference: { mode: 'explicit', locale: 'en' },
      systemLocales: [],
    });
    expect(() => english.t('missing.key')).toThrow('Missing translation key: missing.key');
  });
});

describe('right-to-left word order', () => {
  it('anchors only Arabic text that starts with a Latin term or a value', () => {
    expect(anchorRtlText('MIB المباشرة')).toBe('\u200fMIB المباشرة');
    expect(anchorRtlText('{{count}} نتيجة')).toBe('\u200f{{count}} نتيجة');
    expect(anchorRtlText('استيراد MIB')).toBe('استيراد MIB');
    expect(anchorRtlText('SNMP')).toBe('SNMP');
  });
});
