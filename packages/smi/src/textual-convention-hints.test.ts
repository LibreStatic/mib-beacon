import { describe, expect, it } from 'vitest';
import { MibStore } from './mib-store';

const HINT_MIB = `HINT-TEST-MIB DEFINITIONS ::= BEGIN
IMPORTS
  MODULE-IDENTITY, OBJECT-TYPE, Integer32, enterprises FROM SNMPv2-SMI
  TEXTUAL-CONVENTION, TruthValue, TestAndIncr, RowStatus, MacAddress, DateAndTime
    FROM SNMPv2-TC;

hintMib MODULE-IDENTITY
  LAST-UPDATED "202601010000Z"
  ORGANIZATION "Test"
  CONTACT-INFO "Test"
  DESCRIPTION "Test"
  ::= { enterprises 99999 }

Unhinted ::= TEXTUAL-CONVENTION
  STATUS current
  DESCRIPTION "Has no DISPLAY-HINT ""x"" of its own; SYNTAX is only mentioned here."
  SYNTAX Integer32

Hinted ::= TEXTUAL-CONVENTION
  DISPLAY-HINT "d-2"
  STATUS current
  DESCRIPTION "The SYNTAX of this convention is scaled."
  SYNTAX Integer32
`;

const OBJECTS = [
  'Unhinted',
  'Hinted',
  'TruthValue',
  'TestAndIncr',
  'RowStatus',
  'MacAddress',
  'DateAndTime',
];

const source = `${HINT_MIB}
${OBJECTS.map(
  (syntax, index) => `obj${syntax} OBJECT-TYPE
  SYNTAX ${syntax}
  MAX-ACCESS read-only
  STATUS current
  DESCRIPTION "x"
  ::= { hintMib ${index + 1} }`,
).join('\n\n')}
END
`;

describe('textual convention DISPLAY-HINT', () => {
  it('never borrows the hint of a later convention', () => {
    const store = new MibStore();
    expect(store.importTexts([{ name: 'hint.mib', content: source }]).loaded).toEqual([
      'HINT-TEST-MIB',
    ]);
    const hint = (syntax: string) => store.index.node(`obj${syntax}`)?.displayHint;
    expect(hint('Unhinted')).toBeUndefined();
    expect(hint('Hinted')).toBe('d-2');
    expect(hint('TruthValue')).toBeUndefined();
    expect(hint('TestAndIncr')).toBeUndefined();
    expect(hint('RowStatus')).toBeUndefined();
    expect(hint('MacAddress')).toBe('1x:');
    expect(hint('DateAndTime')).toBe('2d-1d-1d,1d:1d:1d.1d,1a1d:1d');
  });
});
