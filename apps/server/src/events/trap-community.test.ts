import { maskSnmpCommunityHex } from '@mibbeacon/core';
import { describe, expect, it } from 'vitest';

import { maskResult, readerArguments } from './redaction';

const tlv = (tag: number, ...content: number[]) => [tag, content.length, ...content];
const text = (value: string) => tlv(0x04, ...Buffer.from(value));
const hex = (bytes: number[]) => bytes.map((byte) => byte.toString(16).padStart(2, '0')).join(' ');
/** snmpTrapCommunity.0 carrying another community than the header. */
const forwarded = tlv(
  0x30,
  ...[0x06, 0x09, 0x2b, 0x06, 0x01, 0x06, 0x03, 0x12, 0x01, 0x04, 0x00],
  ...text('S3cret'),
);

describe('the community a proxy forwards', () => {
  it('is masked in the raw datagram', () => {
    const datagram = tlv(0x30, 0x02, 0x01, 0x01, ...text('other'), ...tlv(0xa7, ...forwarded));
    const masked = maskSnmpCommunityHex(hex(datagram));
    expect(masked).not.toContain(hex([...Buffer.from('S3cret')]));
    expect(masked.split(' ')).toHaveLength(datagram.length);
    expect(JSON.stringify(maskResult('traps.query', [{ rawPduHex: hex(datagram) }]))).toBe(
      JSON.stringify([{ rawPduHex: masked }]),
    );
  });

  it('cannot be searched for by a reader', () => {
    expect(readerArguments('traps.query', [{ search: 'x' }])).toEqual([
      { search: 'x', hideTrapCommunity: true },
    ]);
  });
});
