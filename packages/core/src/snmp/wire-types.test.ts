import { describe, expect, it } from 'vitest';
import { editableVarbindValue, inferWireType } from './wire-types';

describe('inferWireType with textual conventions', () => {
  it('follows the chain down to the primitive type', () => {
    expect(inferWireType('TruthValue', ['TruthValue', 'INTEGER'])).toBe('Integer');
    expect(inferWireType('RowStatus', ['RowStatus', 'INTEGER'])).toBe('Integer');
    expect(inferWireType('AcmeLevel', ['AcmeLevel', 'Integer32'])).toBe('Integer');
    expect(inferWireType('DisplayString', ['DisplayString', 'OCTET STRING'])).toBe('OctetString');
    expect(inferWireType('CounterNames', ['CounterNames', 'OCTET STRING'])).toBe('OctetString');
    expect(inferWireType('AutonomousType', ['AutonomousType', 'OBJECT IDENTIFIER'])).toBe(
      'ObjectIdentifier',
    );
    expect(inferWireType('TimeStamp', ['TimeStamp', 'TimeTicks'])).toBe('TimeTicks');
  });
});

describe('editableVarbindValue', () => {
  it('edits BITS and binary octets as hex, even when they happen to be printable', () => {
    expect(editableVarbindValue({ value: 'c0', rawHex: 'c0' }, { syntax: 'BITS' })).toEqual({
      value: 'c0',
      encoding: 'hex',
    });
    expect(
      editableVarbindValue(
        { value: 'A', rawHex: '41' },
        { syntax: 'Ports', textualConventionChain: ['Ports', 'BITS'] },
      ),
    ).toEqual({ value: '41', encoding: 'hex' });
    expect(editableVarbindValue({ value: 'ab', rawHex: '61 62' }, { displayHint: '1x:' })).toEqual({
      value: '61 62',
      encoding: 'hex',
    });
    expect(editableVarbindValue({ value: '00 ff', rawHex: '00 ff' })).toEqual({
      value: '00 ff',
      encoding: 'hex',
    });
  });

  it('keeps text as text, including UTF-8 under a text display hint', () => {
    expect(editableVarbindValue({ value: 'c0', rawHex: '63 30' })).toEqual({
      value: 'c0',
      encoding: 'text',
    });
    expect(
      editableVarbindValue(
        { value: '43 c3 b3 72', rawHex: '43 c3 b3 72' },
        { displayHint: '255t' },
      ),
    ).toEqual({ value: 'C\u00f3r', encoding: 'text' });
  });
});
