import { describe, expect, it } from 'vitest';
import { MibStore } from './mib-store';
import { normalizeMibSource } from './normalize';
import { parseCheckMibText } from './parse-check';
import { applyParsedSnapshot, parseToSnapshot } from './parser';

const module = (name: string, arc: number) => {
  const prefix = name.toLowerCase().replace(/-/g, '');
  return `${name} DEFINITIONS ::= BEGIN
IMPORTS enterprises, OBJECT-TYPE, Integer32 FROM SNMPv2-SMI;
${prefix}Root OBJECT IDENTIFIER ::= { enterprises ${arc} }
${prefix}Val OBJECT-TYPE
  SYNTAX Integer32
  MAX-ACCESS read-write
  STATUS current
  DESCRIPTION "d"
  ::= { ${prefix}Root 1 }
END
`;
};

const STANDARD = `STD-MIB DEFINITIONS ::= BEGIN
IMPORTS MODULE-IDENTITY, OBJECT-TYPE, Integer32, enterprises FROM SNMPv2-SMI
  TEXTUAL-CONVENTION, TruthValue FROM SNMPv2-TC;
stdMIB MODULE-IDENTITY
  LAST-UPDATED "202601010000Z"
  ORGANIZATION "Org"
  CONTACT-INFO "c"
  DESCRIPTION "main"
  REVISION "202601010000Z"
  DESCRIPTION "rev one"
  REVISION "202501010000Z"
  DESCRIPTION "rev two"
  ::= { enterprises 91000 }
StdLevel ::= TEXTUAL-CONVENTION
  STATUS current
  DESCRIPTION "a level"
  SYNTAX INTEGER { low(1), high(2) }
stdA OBJECT-TYPE
  SYNTAX StdLevel
  MAX-ACCESS read-write
  STATUS current
  DESCRIPTION "first"
  ::= { stdMIB 1 }
stdTruth OBJECT-TYPE
  SYNTAX TruthValue
  MAX-ACCESS read-write
  STATUS current
  DESCRIPTION "t"
  ::= { stdMIB 2 }
stdState OBJECT-TYPE
  SYNTAX INTEGER { up(1), down(2) }
  MAX-ACCESS read-write
  STATUS current
  DESCRIPTION "s"
  ::= { stdMIB 3 }
stdBits OBJECT-TYPE
  SYNTAX BITS { a(0), b(1) }
  MAX-ACCESS read-write
  STATUS current
  DESCRIPTION "b"
  ::= { stdMIB 4 }
END
`;

const users = (store: MibStore) =>
  store
    .listModules()
    .filter((item) => !item.isBase)
    .map((item) => item.name);

describe('normalization keeps valid definitions', () => {
  it('leaves a correct SMIv2 module untouched, without false warnings', () => {
    const result = normalizeMibSource({ name: 'std', content: STANDARD });
    expect(result.content).toBe(STANDARD);
    expect(result.diagnostics).toEqual([]);
    expect(parseCheckMibText(STANDARD)).toEqual({ ok: true });
  });

  it('indexes every object and retains the original text', () => {
    const store = new MibStore();
    expect(store.importTexts([{ name: 'std', content: STANDARD }]).errors).toEqual([]);
    for (const name of ['stdMIB', 'stdA', 'stdTruth', 'stdState', 'stdBits'])
      expect(store.index.node(name), name).not.toBeNull();
    expect(store.getSource('STD-MIB')).toBe(STANDARD);
  });

  it('extracts enumerations, BITS and textual-convention labels from parsed text', () => {
    const store = new MibStore();
    store.importTexts([{ name: 'std', content: STANDARD }]);
    expect(store.index.node('stdState')?.enumValues).toEqual({ up: 1, down: 2 });
    expect(store.index.node('stdState')?.syntax).toBe('INTEGER { up(1), down(2) }');
    expect(store.index.node('stdBits')?.enumValues).toEqual({ a: 0, b: 1 });
    expect(store.index.node('stdA')?.enumValues).toEqual({ low: 1, high: 2 });
    expect(store.index.node('stdTruth')?.enumValues).toEqual({ true: 1, false: 2 });
  });

  it('bounds time and diagnostics for hostile input', () => {
    const started = Date.now();
    const identifiers = Array.from({ length: 25_000 }, (_, i) => `ident_${i}\n`).join('');
    const many = normalizeMibSource({
      name: 'ids',
      content: `B-MIB DEFINITIONS ::= BEGIN\n${identifiers}END`,
    });
    const control = normalizeMibSource({
      name: 'ctl',
      content: `B-MIB DEFINITIONS ::= BEGIN\n${'\x01'.repeat(200 * 1024)}\nEND`,
    });
    // Generous on purpose: it only has to catch super-linear behaviour on a loaded machine.
    expect(Date.now() - started).toBeLessThan(30_000);
    expect(many.diagnostics.length).toBeLessThanOrEqual(101);
    expect(control.diagnostics).toHaveLength(1);
  });
});

describe('batch import', () => {
  it('rejects a redefinition of a loaded module and keeps the catalog usable', () => {
    const store = new MibStore();
    store.importTexts([{ name: 'one', content: module('AAA-MIB', 1) + module('BBB-MIB', 2) }]);
    const result = store.importTexts([
      { name: 'pasted', content: module('BBB-MIB', 2) + module('CCC-MIB', 3) },
    ]);
    expect(result.loaded).toEqual([]);
    expect(result.errors[0]).toMatchObject({ code: 'MIB_ALREADY_LOADED' });
    expect(() => store.fork()).not.toThrow();
    expect(users(store)).toEqual(['AAA-MIB', 'BBB-MIB']);
  });

  it('restores duplicated persisted documents without losing any of them', () => {
    const rows = [
      { name: 'AAA-MIB', content: module('AAA-MIB', 1) + module('BBB-MIB', 2) },
      { name: 'BBB-MIB', content: module('BBB-MIB', 2) + module('CCC-MIB', 3) },
      { name: 'BAD-MIB', content: 'not a mib' },
    ];
    const store = new MibStore();
    const result = store.restore(rows);
    expect(users(store)).toEqual(['AAA-MIB', 'BBB-MIB', 'CCC-MIB']);
    expect(result.errors.map((error) => error.name)).toEqual(['BAD-MIB']);
    expect(store.unrestoredDocuments().map((document) => document.name)).toEqual(['BAD-MIB']);
  });

  it('loads the good files of a batch and recovers syntax against user dependencies', () => {
    const store = new MibStore();
    store.importTexts([{ name: 'a', content: module('AAA-MIB', 1) }]);
    const dependent = `Y-MIB DEFINITIONS ::= BEGIN
IMPORTS OBJECT-TYPE, Integer32 FROM SNMPv2-SMI aaamibRoot FROM AAA-MIB;
foo_bar OBJECT-TYPE
  SYNTAX Integer32
  MAX-ACCESS read-only
  STATUS current
  DESCRIPTION "d"
  ::= { aaamibRoot 9 }
`;
    const broken = 'Z-MIB DEFINITIONS ::= BEGIN\nIMPORTS x FROM MISSING-MIB;\nEND';
    const result = store.importTexts([
      { name: 'y', content: dependent },
      { name: 'z', content: broken },
    ]);
    expect(result.loaded).toEqual(['Y-MIB']);
    expect(result.errors.map((error) => error.name)).toEqual(['z']);
    expect(store.index.node('foo-bar')?.oid).toBe('1.3.6.1.4.1.1.9');
    expect(store.module('Y-MIB')?.diagnostics?.length).toBeGreaterThan(0);
    expect(store.listModules().find((item) => item.name === 'Y-MIB')?.parseStatus).toBe(
      'recovered',
    );
  });

  it('isolates a file the parser throws on', () => {
    const store = new MibStore();
    const result = store.importTexts([
      { name: 'good', content: module('AAA-MIB', 1) },
      { name: 'bad', content: 'BAD-MIB DEFINITIONS ::= BEGIN\nIMPORTS a;\nx ::= {\nEND' },
    ]);
    expect(result.loaded).toContain('AAA-MIB');
    expect(users(store)).toContain('AAA-MIB');
  });

  it('names dependents on unload and can remove them together', () => {
    const store = new MibStore();
    store.importTexts([{ name: 'a', content: module('AAA-MIB', 1) }]);
    store.importTexts([
      {
        name: 'd',
        content: module('DEP-MIB', 2).replace(
          'FROM SNMPv2-SMI;',
          'FROM SNMPv2-SMI aaamibRoot FROM AAA-MIB;',
        ),
      },
    ]);
    expect(store.dependents('AAA-MIB')).toEqual(['DEP-MIB']);
    expect(() => store.unload('AAA-MIB')).toThrow(/DEP-MIB depends on it/);
    expect(users(store)).toEqual(['AAA-MIB', 'DEP-MIB']);
    store.unload('AAA-MIB', { withDependents: true });
    expect(users(store)).toEqual([]);
  });
});

describe('worker result', () => {
  it('compiles against supplied user modules and installs without parsing again', async () => {
    const live = new MibStore();
    live.importTexts([{ name: 'a', content: module('AAA-MIB', 1) }]);
    const dependent = module('DEP-MIB', 2).replace(
      'FROM SNMPv2-SMI;',
      'FROM SNMPv2-SMI aaamibRoot FROM AAA-MIB;',
    );
    const snapshot = structuredClone(
      await parseToSnapshot([{ name: 'd', content: dependent }], {
        context: structuredClone(live.exportCompiled()),
      }),
    );
    expect(snapshot.loaded).toEqual(['DEP-MIB']);
    const importTexts = MibStore.prototype.importTexts;
    MibStore.prototype.importTexts = () => {
      throw new Error('the owner side must not parse');
    };
    try {
      applyParsedSnapshot(live, snapshot);
    } finally {
      MibStore.prototype.importTexts = importTexts;
    }
    expect(live.index.node('depmibVal')?.oid).toBe('1.3.6.1.4.1.2.1');
    expect(live.getSource('DEP-MIB')).toBe(dependent);
  });
});
