import { describe, expect, it } from 'vitest';

import { maskSnmpCommunityHex, packetHexToBytes } from './packet-trace';

const hex = (bytes: number[]) => bytes.map((byte) => byte.toString(16).padStart(2, '0')).join(' ');
const ascii = (value: string) => [...value].map((char) => char.charCodeAt(0));
const tlv = (tag: number, body: number[]) => [tag, body.length, ...body];
const message = (version: number, community: string, tail: number[] = []) =>
  hex(tlv(0x30, [...tlv(0x02, [version]), ...tlv(0x04, ascii(community)), ...tail]));
const text = (value: string) => String.fromCharCode(...packetHexToBytes(value));

describe('maskSnmpCommunityHex', () => {
  it('overwrites the community and its copies without moving anything', () => {
    const original = message(1, 'hush-hush', tlv(0x04, ascii('hush-hush')));
    const masked = maskSnmpCommunityHex(original);
    expect(masked).toHaveLength(original.length);
    expect(text(masked)).not.toContain('hush');
  });

  it('keeps SNMPv3 and drops what it cannot parse', () => {
    const v3 = message(3, 'header');
    expect(maskSnmpCommunityHex(v3)).toBe(v3);
    expect(maskSnmpCommunityHex('30 05 02 01')).toBe('');
    expect(maskSnmpCommunityHex('de ad be ef')).toBe('');
    expect(maskSnmpCommunityHex(message(7, 'x'))).toBe('');
  });
});
