import { createInstance, type i18n } from 'i18next';
import {
  ENGLISH_CATALOG,
  type LocalePreference,
  type PseudoLocale,
  type RuntimeLocale,
  type SupportedLocale,
} from './types';
import { pseudoCatalog } from './pseudo';

export * from './types';
export { bidiPseudoLocale, expandPseudoLocale, pseudoCatalog } from './pseudo';

const SPANISH_CATALOG = {
  ...ENGLISH_CATALOG,
  common: {
    greeting: '¡Hola, {{name}}!',
    item_one: '{{count}} elemento',
    item_other: '{{count}} elementos',
    item_zero: 'Ningún elemento',
    item_two: '{{count}} elementos',
    item_few: '{{count}} elementos',
    item_many: '{{count}} elementos',
    escapedValue: 'Valor: {{value}}',
  },
  settings: { language: 'Idioma y región', system: 'Predeterminado del sistema' },
} satisfies typeof ENGLISH_CATALOG;

const PORTUGUESE_CATALOG = {
  ...ENGLISH_CATALOG,
  common: {
    greeting: 'Olá, {{name}}!',
    item_one: '{{count}} item',
    item_other: '{{count}} itens',
    item_zero: 'Nenhum item',
    item_two: '{{count}} itens',
    item_few: '{{count}} itens',
    item_many: '{{count}} itens',
    escapedValue: 'Valor: {{value}}',
  },
  settings: { language: 'Idioma e região', system: 'Padrão do sistema' },
} satisfies typeof ENGLISH_CATALOG;

const FRENCH_CATALOG = {
  ...ENGLISH_CATALOG,
  common: {
    greeting: 'Bonjour, {{name}} !',
    item_one: '{{count}} élément',
    item_other: '{{count}} éléments',
    item_zero: 'Aucun élément',
    item_two: '{{count}} éléments',
    item_few: '{{count}} éléments',
    item_many: '{{count}} éléments',
    escapedValue: 'Valeur : {{value}}',
  },
  settings: { language: 'Langue et région', system: 'Valeur système' },
} satisfies typeof ENGLISH_CATALOG;

const ARABIC_CATALOG = {
  ...ENGLISH_CATALOG,
  common: {
    greeting: 'مرحبًا، {{name}}!',
    item_one: 'عنصر واحد',
    item_other: '{{count}} عناصر',
    item_zero: 'لا عناصر',
    item_two: 'عنصران',
    item_few: '{{count}} عناصر',
    item_many: '{{count}} عنصرًا',
    escapedValue: 'القيمة: {{value}}',
  },
  settings: { language: 'اللغة والمنطقة', system: 'إعدادات النظام' },
} satisfies typeof ENGLISH_CATALOG;

const CATALOGS: Record<SupportedLocale, typeof ENGLISH_CATALOG> = {
  en: ENGLISH_CATALOG,
  es: SPANISH_CATALOG,
  pt: PORTUGUESE_CATALOG,
  fr: FRENCH_CATALOG,
  ar: ARABIC_CATALOG,
};

function baseLocale(value: string): SupportedLocale | undefined {
  const base = value.toLowerCase().split('-')[0];
  return base && base in CATALOGS ? (base as SupportedLocale) : undefined;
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

function resources(includePseudoLocales: boolean) {
  const result: Record<string, { translation: typeof ENGLISH_CATALOG }> = {};
  for (const [locale, catalog] of Object.entries(CATALOGS)) {
    result[locale] = { translation: catalog };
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
