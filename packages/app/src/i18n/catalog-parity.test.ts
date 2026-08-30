import { describe, expect, it } from 'vitest';
import { LOCALE_CATALOGS } from './index';
import { ENGLISH_CATALOG, type MessageCatalog } from './types';

function flatten(value: MessageCatalog, prefix = ''): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof child === 'string') result[path] = child;
    else Object.assign(result, flatten(child as MessageCatalog, path));
  }
  return result;
}

function placeholders(value: string): string[] {
  return [...value.matchAll(/\{\{([^}]+)\}\}/g)].map((match) => match[1]!).sort();
}

describe('locale catalog parity', () => {
  it('keeps every production locale key and placeholder set aligned with English', () => {
    const english = flatten(ENGLISH_CATALOG);
    for (const [locale, catalog] of Object.entries(LOCALE_CATALOGS)) {
      const translated = flatten(catalog);
      expect(Object.keys(translated).sort(), `${locale} keys`).toEqual(Object.keys(english).sort());
      for (const key of Object.keys(english)) {
        expect(translated[key], `${locale}.${key}`).toBeTruthy();
        expect(placeholders(translated[key]!), `${locale}.${key} placeholders`).toEqual(
          placeholders(english[key]!),
        );
      }
    }
  });
});
