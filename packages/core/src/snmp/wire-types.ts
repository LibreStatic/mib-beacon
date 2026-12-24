import type { SnmpVarbindInput, SnmpWireType } from './types';

const NUMERIC_OID = /^\d+(?:\.\d+)+$/;

export function validateVarbindInput(input: SnmpVarbindInput): string | null {
  if (!NUMERIC_OID.test(input.oid.trim())) {
    return 'OID must be a valid numeric OID, including any required instance suffix.';
  }
  const value = input.value.trim();
  if (input.type === 'Integer') {
    if (!/^-?\d+$/.test(value)) return 'Value must be a whole number.';
    const parsed = BigInt(value);
    if (parsed < -2_147_483_648n || parsed > 2_147_483_647n)
      return 'Integer is outside the signed 32-bit range.';
  } else if (input.type === 'Counter' || input.type === 'Gauge' || input.type === 'TimeTicks') {
    if (!/^\d+$/.test(value)) return 'Value must be a whole number between 0 and 4294967295.';
    if (BigInt(value) > 4_294_967_295n)
      return `${input.type} is outside the unsigned 32-bit range.`;
  } else if (input.type === 'Counter64') {
    if (!/^\d+$/.test(value)) return 'Counter64 must be an unsigned whole number.';
    if (BigInt(value) > (1n << 64n) - 1n) return 'Counter64 is outside the unsigned 64-bit range.';
  } else if (input.type === 'ObjectIdentifier' && !NUMERIC_OID.test(value)) {
    return 'Object identifier value must be a complete numeric OID.';
  } else if (input.type === 'IpAddress') {
    const parts = value.split('.');
    if (parts.length !== 4 || parts.some((part) => !/^\d+$/.test(part) || Number(part) > 255)) {
      return 'Value must be a valid IPv4 address.';
    }
  }
  if ((input.type === 'OctetString' || input.type === 'Opaque') && input.encoding === 'hex') {
    const compact = value.replace(/^0x/i, '').replace(/[\s:-]/g, '');
    if (compact.length % 2 !== 0) return 'Hex input must contain an even number of digits.';
    if (!/^[0-9a-f]*$/i.test(compact)) return 'Hex input contains a non-hexadecimal character.';
  }
  return null;
}

/** MIB facts that decide how a value is typed and edited. */
export interface WireTypeHints {
  syntax?: string;
  /** Declared syntax first, primitive SMI type last (for example TruthValue, INTEGER). */
  textualConventionChain?: readonly string[];
  displayHint?: string;
  enumValues?: Readonly<Record<string, number>>;
}

function matchWireType(syntax?: string): SnmpWireType | null {
  const normalized = syntax?.trim().toLowerCase() ?? '';
  if (!normalized) return null;
  if (/counter64/.test(normalized)) return 'Counter64';
  if (/timeticks/.test(normalized)) return 'TimeTicks';
  if (/ipaddress|networkaddress/.test(normalized)) return 'IpAddress';
  if (/object\s+identifier|\boid\b/.test(normalized)) return 'ObjectIdentifier';
  if (/counter32|\bcounter\b/.test(normalized)) return 'Counter';
  if (/gauge32|unsigned32|\bgauge\b/.test(normalized)) return 'Gauge';
  if (/integer32|\binteger\b/.test(normalized)) return 'Integer';
  if (/^opaque(?![\w-])/.test(normalized)) return 'Opaque';
  if (/octet\s+string|^bits(?![\w-])/.test(normalized)) return 'OctetString';
  return null;
}

/**
 * Best-effort SMI syntax to editable SNMP wire type mapping for renderer forms.
 * A textual convention carries its primitive type at the end of the chain, so
 * that entry wins over the declared name (TruthValue, RowStatus, custom TCs).
 */
export function inferWireType(
  syntax?: string,
  textualConventionChain?: readonly string[],
): SnmpWireType {
  return (
    matchWireType(textualConventionChain?.at(-1)) ?? matchWireType(syntax) ?? 'OctetString'
  );
}

export function isBitsSyntax(hints: WireTypeHints | null | undefined): boolean {
  return [hints?.syntax, ...(hints?.textualConventionChain ?? [])].some((entry) =>
    /^\s*bits(?![\w-])/i.test(entry ?? ''),
  );
}

/** Parse the hex forms accepted by the editors into octets. */
export function parseHexOctets(value: string): number[] {
  const compact = value
    .trim()
    .replace(/^0x/i, '')
    .replace(/[\s:-]/g, '');
  const octets: number[] = [];
  for (let index = 0; index < compact.length; index += 2) {
    octets.push(Number.parseInt(compact.slice(index, index + 2), 16));
  }
  return octets;
}

function decodeTextOctets(octets: number[]): string | null {
  const text = new TextDecoder().decode(Uint8Array.from(octets));
  // eslint-disable-next-line no-control-regex
  return /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\ufffd]/.test(text) ? null : text;
}

/**
 * The text an editor must start from, together with how to send it back.
 * BITS, binary display hints and non-printable octets are edited as hex so the
 * bytes written are the bytes shown, never the ASCII of their hex spelling.
 */
export function editableVarbindValue(
  varbind: { value: string | number; rawHex?: string },
  hints?: WireTypeHints | null,
): { value: string; encoding: 'text' | 'hex' } {
  const { rawHex } = varbind;
  if (rawHex === undefined) {
    return { value: String(varbind.value), encoding: isBitsSyntax(hints) ? 'hex' : 'text' };
  }
  const hint = hints?.displayHint ?? '';
  const textHint = /^\d*[at]/.test(hint);
  if (isBitsSyntax(hints) || (!textHint && /[xdo]/.test(hint))) {
    return { value: rawHex, encoding: 'hex' };
  }
  if (rawHex !== '' && String(varbind.value) === rawHex) {
    const text = textHint ? decodeTextOctets(parseHexOctets(rawHex)) : null;
    return text === null ? { value: rawHex, encoding: 'hex' } : { value: text, encoding: 'text' };
  }
  return { value: String(varbind.value), encoding: 'text' };
}
