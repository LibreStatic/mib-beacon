import { createTypedTranslator, type I18nInstance } from '.';
import type { TranslationKey } from './types';

export type MessageValues = Record<string, string | number>;

let active: I18nInstance | undefined;

/** Called by AppRoot with the instance that is currently on screen. */
export function setActiveI18n(instance: I18nInstance | undefined): void {
  active = instance;
}

/**
 * Translates with `{{name}}` placeholders and, when `values.count` is a number,
 * the plural form of the key. Without an instance it answers in English.
 */
export function formatMessage(
  instance: I18nInstance | undefined,
  key: TranslationKey,
  values?: MessageValues,
): string {
  const count = values?.count;
  let message: string;
  if (instance) {
    message = String(
      instance.t(key, {
        skipInterpolation: true,
        ...(typeof count === 'number' ? { count } : {}),
      }),
    );
  } else {
    const plural = typeof count === 'number' ? (count === 1 ? '_one' : '_other') : '';
    const english = createTypedTranslator();
    try {
      message = english(`${key}${plural}` as never);
    } catch {
      // A `count` placeholder on a key without plural forms, as i18next allows.
      message = english(key as never);
    }
  }
  // Interpolation happens here: React already escapes what it renders.
  return Object.entries(values ?? {}).reduce(
    (text, [name, value]) => text.split(`{{${name}}}`).join(String(value)),
    message,
  );
}

/** Locale of the interface, for dates and numbers. CSV and file exports keep machine formats. */
export function activeLocale(): string {
  return active?.language?.startsWith('en-X') ? 'en' : (active?.language ?? 'en');
}

/**
 * Translator for code outside React (stores, actions, plain helpers). Call it
 * when the text is needed, never at module scope: the language can change.
 */
export function translateNow(key: TranslationKey, values?: MessageValues): string {
  return formatMessage(active, key, values);
}
