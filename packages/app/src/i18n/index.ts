import { createInstance, type i18n } from 'i18next';
import {
  ENGLISH_CATALOG,
  type LocalePreference,
  type PseudoLocale,
  type RuntimeLocale,
  type SupportedLocale,
  type MessageCatalog,
  type MessageKey,
} from './types';
import { pseudoCatalog } from './pseudo';
import en from './locales/en';
import es from './locales/es';
import pt from './locales/pt';
import fr from './locales/fr';
import ar from './locales/ar';

export * from './types';
export { bidiPseudoLocale, expandPseudoLocale, pseudoCatalog } from './pseudo';
export {
  LOCALE_STORAGE_KEY,
  createLocalePreferenceController,
  defaultLocalePreference,
  parseLocalePreference,
  readLocalePreference,
  serializeLocalePreference,
  type LocalePersistencePhase,
  type LocalePreferenceSnapshot,
  type LocaleStorageAdapter,
} from './locale-storage';

export type I18nInstance = i18n;
export type TypedTranslator = (key: MessageKey) => string;

export const LOCALE_CATALOGS: Record<SupportedLocale, MessageCatalog> = {
  en,
  es,
  pt,
  fr,
  ar,
};

function baseLocale(value: string): SupportedLocale | undefined {
  const base = value.toLowerCase().split('-')[0];
  return base && base in LOCALE_CATALOGS ? (base as SupportedLocale) : undefined;
}

export function isRtlLocale(locale: string): boolean {
  return locale.toLowerCase().split('-')[0] === 'ar';
}

function resolveLocale(
  preference: LocalePreference,
  systemLocales: readonly string[],
  includePseudoLocales: boolean,
): RuntimeLocale {
  if (preference.mode === 'explicit' && preference.locale) return preference.locale;
  for (const candidate of systemLocales) {
    const normalized = candidate.toLowerCase();
    if (includePseudoLocales && (normalized === 'en-xa' || normalized === 'ar-xb')) {
      return normalized as PseudoLocale;
    }
    const locale = baseLocale(candidate);
    if (locale) return locale;
  }
  return 'en';
}

/**
 * Text direction follows the first strong character, so an Arabic sentence that starts
 * with a Latin term or a value would be laid out left to right. A leading right-to-left
 * mark keeps its word order; text without Arabic letters is left alone.
 */
export function anchorRtlText(text: string): string {
  return /^[^\u0600-\u06ff]*[a-z][^]*[\u0600-\u06ff]/i.test(text) ? `\u200f${text}` : text;
}

function anchorCatalog<T>(node: T): T {
  if (typeof node === 'string') return anchorRtlText(node) as T;
  return Object.fromEntries(
    Object.entries(node as Record<string, unknown>).map(([key, value]) => [
      key,
      anchorCatalog(value),
    ]),
  ) as T;
}

function resources(includePseudoLocales: boolean) {
  const result: Record<string, { translation: MessageCatalog }> = {};
  for (const [locale, catalog] of Object.entries(LOCALE_CATALOGS)) {
    result[locale] = { translation: isRtlLocale(locale) ? anchorCatalog(catalog) : catalog };
  }
  if (includePseudoLocales) {
    result['en-XA'] = { translation: pseudoCatalog('en-XA', ENGLISH_CATALOG) };
    result['ar-XB'] = { translation: pseudoCatalog('ar-XB', ENGLISH_CATALOG) };
  }
  return result;
}

export async function createI18n(options: {
  preference: LocalePreference;
  systemLocales: readonly string[];
  includePseudoLocales?: boolean;
}): Promise<i18n> {
  const includePseudoLocales = options.includePseudoLocales ?? false;
  const locale = resolveLocale(options.preference, options.systemLocales, includePseudoLocales);
  const instance = createInstance();
  await instance.init({
    lng: locale,
    fallbackLng: 'en',
    resources: resources(includePseudoLocales),
    interpolation: { escapeValue: true },
    returnNull: false,
    parseMissingKeyHandler: (key) => {
      throw new Error(`Missing translation key: ${key}`);
    },
  });
  return instance;
}

function englishMessage(key: MessageKey): string {
  const value: unknown = key.split('.').reduce<unknown>((current, segment) => {
    if (!current || typeof current !== 'object') return undefined;
    return (current as Record<string, unknown>)[segment];
  }, ENGLISH_CATALOG);
  if (typeof value !== 'string') throw new Error(`Missing English translation key: ${key}`);
  return value;
}

/** Creates a typed UI translator with a synchronous English first-render fallback. */
export function createTypedTranslator(instance?: i18n): TypedTranslator {
  return (key) => (instance ? String(instance.t(key)) : englishMessage(key));
}
