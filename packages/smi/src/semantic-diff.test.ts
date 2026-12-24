import { describe, expect, it } from 'vitest';
import { compareMibSources, previewMibSource } from './semantic-diff';

const before = `
EXAMPLE-MIB DEFINITIONS ::= BEGIN
IMPORTS iso, OBJECT-TYPE FROM SNMPv2-SMI;
exampleRoot OBJECT IDENTIFIER ::= { iso 99999 }
exampleTable OBJECT-TYPE
  SYNTAX SEQUENCE OF ExampleEntry
  MAX-ACCESS not-accessible
  STATUS current
  DESCRIPTION "A table"
  ::= { exampleRoot 1 }
exampleEntry OBJECT-TYPE
  SYNTAX ExampleEntry
  MAX-ACCESS not-accessible
  STATUS current
  INDEX { exampleIndex }
  ::= { exampleTable 1 }
exampleIndex OBJECT-TYPE
  SYNTAX INTEGER (1..10)
  MAX-ACCESS read-only
  STATUS current
  DESCRIPTION "Index"
  ::= { exampleEntry 1 }
exampleValue OBJECT-TYPE
  SYNTAX INTEGER { up(1), down(2) }
  MAX-ACCESS read-only
  STATUS current
  DESCRIPTION "Before"
  ::= { exampleEntry 2 }
END
`;

const after = before
  .replace('DESCRIPTION "Before"', 'DESCRIPTION "After"')
  .replace(
    'MAX-ACCESS read-only\n  STATUS current\n  DESCRIPTION "After"',
    'MAX-ACCESS read-write\n  STATUS deprecated\n  DESCRIPTION "After"',
  )
  .replace('::= { exampleEntry 1 }', '::= { exampleEntry 4 }')
  .replace('exampleValue OBJECT-TYPE', 'renamedValue OBJECT-TYPE')
  .replace('  SYNTAX INTEGER { up(1), down(2) }', '  SYNTAX INTEGER { up(1), down(2), unknown(3) }')
  .replace('  SYNTAX INTEGER (1..10)', '  SYNTAX INTEGER (0..100)');

describe('semantic MIB diff', () => {
  it('matches renamed definitions by OID and reports structural changes deterministically', () => {
    const result = compareMibSources(
      { name: 'before.mib', content: before },
      { name: 'after.mib', content: after },
    );
    expect(result.after.valid).toBe(true);
    expect(result.diff?.beforeModule).toBe('EXAMPLE-MIB');
    const renamed = result.diff?.symbols.find((symbol) => symbol.key.endsWith('::renamedValue'));
    expect(renamed?.kind).toBe('changed');
    expect(renamed?.changes.map(({ field }) => field)).toEqual([
      'name',
      'syntax',
      'access',
      'status',
      'description',
      'enum',
    ]);
    const moved = result.diff?.symbols.find((symbol) => symbol.key.endsWith('::exampleIndex'));
    expect(moved?.kind).toBe('changed');
    expect(moved?.changes.map(({ field }) => field)).toEqual(['oid', 'syntax', 'range']);
    expect(result.diff?.symbols.map(({ key }) => key)).toEqual([
      'EXAMPLE-MIB::exampleRoot',
      'EXAMPLE-MIB::exampleTable',
      'EXAMPLE-MIB::exampleEntry',
      'EXAMPLE-MIB::renamedValue',
      'EXAMPLE-MIB::exampleIndex',
    ]);
  });

  it('reports additions and removals without mutating an isolated preview', () => {
    const original = previewMibSource(before);
    const afterWithoutIndex = before
      .replace('exampleValue OBJECT-TYPE', 'newScalar OBJECT-TYPE')
      .replace('::= { exampleEntry 2 }', '::= { exampleEntry 3 }');
    const result = compareMibSources(before, afterWithoutIndex);
    expect(original.symbols.some(({ name }) => name === 'exampleIndex')).toBe(true);
    expect(result.diff?.symbols.some(({ kind }) => kind === 'removed')).toBe(true);
    expect(result.diff?.symbols.some(({ kind }) => kind === 'added')).toBe(true);
  });

  it('returns diagnostics and keeps the last successful preview when the draft is invalid', () => {
    const result = compareMibSources(before, 'EXAMPLE-MIB DEFINITIONS ::= BEGIN\n broken');
    expect(result.after.valid).toBe(false);
    expect(result.diagnostics.some(({ severity }) => severity === 'error')).toBe(true);
    expect(result.diff).toBeUndefined();
    expect(result.lastSuccessfulPreview?.sourceName).toBe('before.mib');
  });
});

describe('semantic MIB diff matching', () => {
  const module = (body: string) => `T-MIB DEFINITIONS ::= BEGIN
troot OBJECT IDENTIFIER ::= { iso 99990 }
${body}
END`;

  it('matches every name before falling back to OIDs', () => {
    const { diff } = compareMibSources(
      module('aaa OBJECT IDENTIFIER ::= { troot 1 }\nbbb OBJECT IDENTIFIER ::= { troot 2 }'),
      module('bbb OBJECT IDENTIFIER ::= { troot 1 }\nccc OBJECT IDENTIFIER ::= { troot 2 }'),
    );
    const byKey = new Map(diff!.symbols.map((symbol) => [symbol.key, symbol]));
    expect(byKey.get('T-MIB::bbb')!.changes.map(({ field }) => field)).toEqual(['oid']);
    expect(byKey.get('T-MIB::aaa')?.kind).toBe('removed');
    expect(byKey.get('T-MIB::ccc')?.kind).toBe('added');
  });

  it('reports renames and TEXTUAL-CONVENTION changes', () => {
    const tc = (down: number, node: string) =>
      module(`State ::= TEXTUAL-CONVENTION
  STATUS current
  DESCRIPTION "State."
  SYNTAX INTEGER { up(1), down(${down}) }
${node} OBJECT IDENTIFIER ::= { troot 1 }`);
    const { diff } = compareMibSources(tc(2, 'oldName'), tc(3, 'newName'));
    const byKey = new Map(diff!.symbols.map((symbol) => [symbol.key, symbol]));
    expect(byKey.get('T-MIB::newName')?.changes).toEqual([
      { field: 'name', before: 'oldName', after: 'newName' },
    ]);
    expect(byKey.get('T-MIB::State')?.changes.find(({ field }) => field === 'enum')).toEqual({
      field: 'enum',
      before: { up: 1, down: 2 },
      after: { up: 1, down: 3 },
    });
  });
});
