import { describe, expect, it } from 'vitest';
import { I18N_AUDIT_STORAGE_KEY, readAuditLocale } from './audit';
import { createI18n, isRtlLocale } from '.';

const storage = (value: string | null) => ({
  getItem: (key: string) => (key === I18N_AUDIT_STORAGE_KEY ? value : null),
});

describe('pseudo-locale audit mode', () => {
  it('accepts only the two pseudo-locales', () => {
    expect(readAuditLocale(storage('en-XA'))).toBe('en-XA');
    expect(readAuditLocale(storage('ar-XB'))).toBe('ar-XB');
    expect(readAuditLocale(storage('es'))).toBeUndefined();
    expect(readAuditLocale(storage(null))).toBeUndefined();
    expect(readAuditLocale(undefined)).toBeUndefined();
    expect(
      readAuditLocale({
        getItem: () => {
          throw new Error('blocked');
        },
      }),
    ).toBeUndefined();
  });

  it('renders expanded and right-to-left copy', async () => {
    for (const locale of ['en-XA', 'ar-XB'] as const) {
      const instance = await createI18n({
        preference: { mode: 'system' },
        systemLocales: [locale],
        includePseudoLocales: true,
      });
      expect(instance.t('shellUi.nav.query')).not.toBe('Query');
      expect(isRtlLocale(instance.language)).toBe(locale === 'ar-XB');
    }
  });
});
