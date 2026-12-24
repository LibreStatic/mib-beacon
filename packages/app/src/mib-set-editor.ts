import {
  parseHexOctets,
  validateVarbindInput,
  type MibNodeDetail,
  type SnmpVarbindInput,
} from '@mibbeacon/core/client';
import { translateNow } from './i18n/runtime';
import type { TranslationKey } from './i18n/types';

export function mibRangeError(node: MibNodeDetail | null | undefined, value: string): string | null {
  if (node?.numericRanges?.length && /^-?\d+$/.test(value.trim())) {
    const numeric = Number(value);
    if (node.numericRanges.some(({ min, max }) => numeric >= min && numeric <= max)) return null;
    return translateNow('mibEditor.mibRangeError', {
      ranges: node.numericRanges
        .map(({ min, max }) => `${min}..${max}`)
        .join(` ${translateNow('mibEditor.mibRangeOr')} `),
    });
  }
  const range = node?.syntax?.match(/\(\s*(-?\d+)\s*\.\.\s*(-?\d+)\s*\)/);
  if (!range || !/^-?\d+$/.test(value.trim())) return null;
  const numeric = Number(value);
  const min = Number(range[1]);
  const max = Number(range[2]);
  return numeric < min || numeric > max
    ? translateNow('mibEditor.mibRangeError', { ranges: `${min}..${max}` })
    : null;
}

/** The core validator speaks English; each of its messages has a translation. */
const WIRE_ERRORS: Readonly<Record<string, TranslationKey>> = {
  'OID must be a valid numeric OID, including any required instance suffix.': 'mibEditor.wireOid',
  'Value must be a whole number.': 'mibEditor.wireWhole',
  'Integer is outside the signed 32-bit range.': 'mibEditor.wireInt32',
  'Value must be a whole number between 0 and 4294967295.': 'mibEditor.wireUnsigned',
  'Counter64 must be an unsigned whole number.': 'mibEditor.wireCounter64',
  'Counter64 is outside the unsigned 64-bit range.': 'mibEditor.wireCounter64Range',
  'Object identifier value must be a complete numeric OID.': 'mibEditor.wireObjectId',
  'Value must be a valid IPv4 address.': 'mibEditor.wireIpv4',
  'Hex input must contain an even number of digits.': 'mibEditor.wireHexEven',
  'Hex input contains a non-hexadecimal character.': 'mibEditor.wireHexChars',
};

export function varbindInputError(input: SnmpVarbindInput): string | null {
  const message = validateVarbindInput(input);
  if (!message) return null;
  if (message.endsWith(' is outside the unsigned 32-bit range.')) {
    return translateNow('mibEditor.wireUnsignedRange', { type: input.type });
  }
  const key = WIRE_ERRORS[message];
  return key ? translateNow(key) : message;
}

/** Compare two editor values: octets for hex drafts, text otherwise. */
export function sameEditedValue(left: string, right: string, encoding?: 'text' | 'hex'): boolean {
  if (encoding !== 'hex') return left === right;
  return parseHexOctets(left).join() === parseHexOctets(right).join();
}

export function mibSizeError(
  node: MibNodeDetail | null | undefined,
  value: string,
  encoding?: 'text' | 'hex',
): string | null {
  if (!node?.sizeRanges?.length) return null;
  const bytes =
    encoding === 'hex' ? parseHexOctets(value).length : new TextEncoder().encode(value).length;
  if (node.sizeRanges.some(({ min, max }) => bytes >= min && bytes <= max)) return null;
  return translateNow('mibEditor.mibSizeError', {
    ranges: node.sizeRanges
      .map(({ min, max }) => translateNow('mibEditor.mibSizeBytes', { range: `${min}..${max}` }))
      .join(` ${translateNow('mibEditor.mibRangeOr')} `),
  });
}

export function toggleBitHex(currentHex: string, position: number): string {
  const compact = currentHex.replace(/[^0-9a-f]/gi, '');
  const bytes = Array.from({ length: Math.max(Math.ceil((position + 1) / 8), compact.length / 2) }, (_, index) =>
    Number.parseInt(compact.slice(index * 2, index * 2 + 2) || '00', 16),
  );
  const byte = Math.floor(position / 8);
  const mask = 1 << (7 - (position % 8));
  bytes[byte] = bytes[byte]! ^ mask;
  return bytes.map((value) => value.toString(16).padStart(2, '0')).join(' ');
}

export function bitIsSelected(hex: string, position: number): boolean {
  const compact = hex.replace(/[^0-9a-f]/gi, '');
  const byte = Number.parseInt(compact.slice(Math.floor(position / 8) * 2, Math.floor(position / 8) * 2 + 2) || '00', 16);
  return Boolean(byte & (1 << (7 - (position % 8))));
}
