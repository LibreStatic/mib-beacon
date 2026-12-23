import { describe, expect, it } from 'vitest';
import { LOCALE_CATALOGS } from './index';
import { TECHNICAL_TERMS } from './literal-scan';
import { ENGLISH_CATALOG } from './types';

/** Words that are spelled the same in English and in the given language. */
const SHARED_WORDS: Record<string, readonly string[]> = {
  es: ['General', 'Software', 'Hosts', 'Series', 'bytes', 'BYTES', 'min', 'error'],
  pt: ['Backups', 'Hosts', 'Layout', 'download', 'downloads', 'item', 'bytes', 'BYTES', 'min'],
  fr: (
    'Action Actions Documents DOCUMENT DOCUMENTS Active Administration Agent Agents Application Auto Description Destination Index ' +
    'Info Navigation Notification Notifications Options Pause Ping Port Ports Source Sessions ' +
    'Transport Type Version Module Condition configuration validation active direct document documents min ' +
    'secrets sources trace agents'
  ).split(' '),
  ar: [],
};

/** Words kept in English in every language (protocol and product terms). */
const KEPT_WORDS = new Set(
  'Ad hoc trap Trap Traps Varbinds varbinds Script Host Inform Get Next Bulk Walk Set OK ERR IF rev'.split(
    ' ',
  ),
);

function flatten(value: object, prefix = ''): [string, string][] {
  return Object.entries(value).flatMap(([key, child]) =>
    typeof child === 'string'
      ? [[`${prefix}${key}`, child] as [string, string]]
      : flatten(child as object, `${prefix}${key}.`),
  );
}

function isCopy(value: string, locale: string): boolean {
  const words = value.replace(/\{\{[^}]+\}\}/g, ' ').match(/\p{L}{2,}/gu) ?? [];
  const shared = new Set(SHARED_WORDS[locale]);
  return words.some(
    (word) => !TECHNICAL_TERMS.has(word) && !KEPT_WORDS.has(word) && !shared.has(word),
  );
}

describe('locale catalog copies', () => {
  it('translates every message instead of repeating the English one', () => {
    const english = new Map(flatten(ENGLISH_CATALOG));
    for (const [locale, catalog] of Object.entries(LOCALE_CATALOGS)) {
      if (locale === 'en') continue;
      const copies = flatten(catalog)
        .filter(([key, value]) => value === english.get(key) && isCopy(value, locale))
        .map(([key, value]) => `${key}: ${value}`);
      expect(copies, `${locale} repeats English`).toEqual([]);
    }
  });
});
