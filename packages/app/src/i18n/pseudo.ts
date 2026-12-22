import type { MessageCatalog } from './types';

const PLACEHOLDER = /\{\{[^}]+\}\}/g;

function mapPreservingPlaceholders(value: string, map: (text: string) => string): string {
  let output = '';
  let cursor = 0;
  for (const match of value.matchAll(PLACEHOLDER)) {
    const index = match.index ?? cursor;
    output += map(value.slice(cursor, index));
    output += match[0];
    cursor = index + match[0].length;
  }
  return output + map(value.slice(cursor));
}

/** Expands visible copy while leaving interpolation expressions byte-for-byte intact. */
export function expandPseudoLocale(value: string): string {
  return `［${mapPreservingPlaceholders(value, (part) =>
    part.replace(/[A-Za-z]/g, (letter) => `${letter}${letter}`),
  )}］`;
}

/** Adds bidi control characters around copy, but never mutates interpolation tokens. */
export function bidiPseudoLocale(value: string): string {
  return `\u202b${mapPreservingPlaceholders(value, (part) => part)}\u202c`;
}

export function pseudoCatalog(kind: 'en-XA' | 'ar-XB', catalog: MessageCatalog): MessageCatalog {
  const transform = kind === 'en-XA' ? expandPseudoLocale : bidiPseudoLocale;
  return {
    common: {
      greeting: transform(catalog.common.greeting),
      item_one: transform(catalog.common.item_one),
      item_other: transform(catalog.common.item_other),
      item_zero: transform(catalog.common.item_zero),
      item_two: transform(catalog.common.item_two),
      item_few: transform(catalog.common.item_few),
      item_many: transform(catalog.common.item_many),
      escapedValue: transform(catalog.common.escapedValue),
    },
    settings: {
      language: transform(catalog.settings.language),
      system: transform(catalog.settings.system),
      languageDescription: transform(catalog.settings.languageDescription),
      languageReady: transform(catalog.settings.languageReady),
      languageLoading: transform(catalog.settings.languageLoading),
      layoutDirectionRestartRequired: transform(catalog.settings.layoutDirectionRestartRequired),
      layoutDirectionRestartAction: transform(catalog.settings.layoutDirectionRestartAction),
      layoutDirectionRestartTitle: transform(catalog.settings.layoutDirectionRestartTitle),
      layoutDirectionRestartDescription: transform(
        catalog.settings.layoutDirectionRestartDescription,
      ),
      layoutDirectionRestartError: transform(catalog.settings.layoutDirectionRestartError),
    },
  };
}
