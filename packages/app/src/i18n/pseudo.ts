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
  // Every namespace and key is covered, so new catalog entries need no change here.
  const walk = (value: unknown): unknown =>
    typeof value === 'string'
      ? transform(value)
      : Object.fromEntries(
          Object.entries(value as Record<string, unknown>).map(([key, child]) => [
            key,
            walk(child),
          ]),
        );
  return walk(catalog) as MessageCatalog;
}
