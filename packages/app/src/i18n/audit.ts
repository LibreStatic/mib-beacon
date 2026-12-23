import type { LocalePreference, PseudoLocale } from './types';

/**
 * Layout audits only: set this web storage key to `en-XA` or `ar-XB` to run the
 * interface in a pseudo-locale. No control in the application writes it.
 */
export const I18N_AUDIT_STORAGE_KEY = 'mibbeacon:i18n-audit';

export function readAuditLocale(
  storage: Pick<Storage, 'getItem'> | undefined,
): PseudoLocale | undefined {
  try {
    const value = storage?.getItem(I18N_AUDIT_STORAGE_KEY);
    return value === 'en-XA' || value === 'ar-XB' ? value : undefined;
  } catch {
    return undefined;
  }
}

/** The options `createI18n` gets: the user's choice, or the audit pseudo-locale when set. */
export function localeOptions(preference: LocalePreference, systemLocales: readonly string[]) {
  const audit = readAuditLocale(
    typeof document === 'undefined' ? undefined : globalThis.localStorage,
  );
  return audit
    ? {
        preference: { mode: 'system' } as const,
        systemLocales: [audit],
        includePseudoLocales: true,
      }
    : { preference, systemLocales };
}
