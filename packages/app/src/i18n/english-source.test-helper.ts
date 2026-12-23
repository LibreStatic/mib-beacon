import { ENGLISH_CATALOG } from './types';

/**
 * Source guards assert on the English copy. This puts the catalog text back where
 * a source file calls the translator with a literal key.
 */
export function inlineEnglish(source: string): string {
  const inlined = source.replace(
    /\b(?:t|translate|translateNow)\(\s*'([\w-]+(?:\.[\w-]+)+)'(\s*\))?/g,
    (call, key: string, closed: string | undefined) => {
      let value: unknown = ENGLISH_CATALOG;
      for (const part of key.split('.'))
        value = (value as Record<string, unknown> | undefined)?.[part];
      if (typeof value !== 'string') return call;
      const literal = `'${value.replaceAll("'", "\\'")}'`;
      return closed === undefined ? `translate(${literal}` : literal;
    },
  );
  // `title={'Text'}` reads like the attribute it replaced.
  return inlined.replace(/=\{'([^'"\\\n]*)'\}/g, '="$1"');
}
