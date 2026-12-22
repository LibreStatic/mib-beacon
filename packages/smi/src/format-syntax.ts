/// <reference path="./net-snmp.d.ts" />
import type { MibModuleEntry } from 'net-snmp';

export interface SyntaxRange {
  min: number;
  max: number;
}

export interface SyntaxConstraints {
  numericRanges?: SyntaxRange[];
  sizeRanges?: SyntaxRange[];
}

function ranges(value: unknown): SyntaxRange[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const normalized = value.flatMap((candidate) => {
    if (!candidate || typeof candidate !== 'object') return [];
    const { min, max } = candidate as { min?: unknown; max?: unknown };
    return typeof min === 'number' && typeof max === 'number' ? [{ min, max }] : [];
  });
  return normalized.length > 0 ? normalized : undefined;
}

/** Retain machine-readable SMI constraints for type-aware editors and validation. */
export function extractSyntaxConstraints(
  syntax: MibModuleEntry['SYNTAX'],
): SyntaxConstraints | undefined {
  if (!syntax || typeof syntax === 'string') return undefined;
  const typeName = Object.keys(syntax)[0];
  if (!typeName) return undefined;
  const detail = (syntax as Record<string, unknown>)[typeName];
  if (!detail || typeof detail !== 'object') return undefined;
  const record = detail as Record<string, unknown>;
  const numericRanges = ranges(record.ranges);
  const sizeRanges = ranges(record.sizes);
  return numericRanges || sizeRanges
    ? {
        ...(numericRanges ? { numericRanges } : {}),
        ...(sizeRanges ? { sizeRanges } : {}),
      }
    : undefined;
}

/**
 * Enumeration members as label/number pairs. net-snmp stores them as number to
 * label ({ "1": "up" }); the label to number shape is accepted as well.
 */
function enumEntries(detail: unknown): [string, number][] {
  if (!detail || typeof detail !== 'object') return [];
  return Object.entries(detail as Record<string, unknown>).flatMap(
    ([key, value]): [string, number][] => {
      if (typeof value === 'number') return [[key, value]];
      return typeof value === 'string' && /^-?\d+$/.test(key) ? [[value, Number(key)]] : [];
    },
  );
}

/**
 * Render a parsed SYNTAX clause as a compact human string.
 * net-snmp stores it either as a plain string ("Integer32") or as an object
 * keyed by the type name whose value carries constraints:
 *   { DisplayString: { sizes: [{min, max}] } }
 *   { INTEGER: { up: 1, down: 2 } }            (enums)
 *   { "SEQUENCE OF": "IfEntry" }               (tables)
 */
export function formatSyntax(syntax: MibModuleEntry['SYNTAX']): string | undefined {
  if (syntax == null) return undefined;
  if (typeof syntax === 'string') return syntax;
  const typeName = Object.keys(syntax)[0];
  if (!typeName) return undefined;
  const detail = (syntax as Record<string, unknown>)[typeName];

  if (typeName === 'SEQUENCE OF') return `SEQUENCE OF ${String(detail)}`;

  if (detail && typeof detail === 'object') {
    const d = detail as Record<string, unknown>;
    if (Array.isArray(d.sizes) && d.sizes.length > 0) {
      const s = d.sizes[0] as { min?: number; max?: number };
      return `${typeName} (SIZE ${s.min ?? '?'}..${s.max ?? '?'})`;
    }
    if (Array.isArray(d.ranges) && d.ranges.length > 0) {
      const r = d.ranges[0] as { min?: number; max?: number };
      return `${typeName} (${r.min ?? '?'}..${r.max ?? '?'})`;
    }
    const enums = enumEntries(d).sort(([, left], [, right]) => left - right);
    if (enums.length > 0) {
      const shown = enums
        .slice(0, 4)
        .map(([label, num]) => `${label}(${num})`)
        .join(', ');
      return `${typeName} { ${shown}${enums.length > 4 ? ', …' : ''} }`;
    }
  }
  return typeName;
}

/** Look up an enum label for a numeric value, if the SYNTAX defines one. */
export function enumLabel(syntax: MibModuleEntry['SYNTAX'], value: number): string | undefined {
  if (!syntax || typeof syntax === 'string') return undefined;
  const typeName = Object.keys(syntax)[0];
  if (!typeName) return undefined;
  const detail = (syntax as Record<string, unknown>)[typeName];
  if (!detail || typeof detail !== 'object') return undefined;
  return enumEntries(detail).find(([, num]) => num === value)?.[0];
}

export function enumValues(
  syntax: MibModuleEntry['SYNTAX'],
): Record<string, number> | undefined {
  if (!syntax || typeof syntax === 'string') return undefined;
  const typeName = Object.keys(syntax)[0];
  if (!typeName) return undefined;
  const detail = (syntax as Record<string, unknown>)[typeName];
  if (!detail || typeof detail !== 'object') return undefined;
  const values = Object.fromEntries(enumEntries(detail));
  return Object.keys(values).length > 0 ? values : undefined;
}
