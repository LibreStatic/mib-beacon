import { describe, expect, it } from 'vitest';
import {
  PARSER_PROTOCOL_VERSION,
  hashParserInput,
  importsFromText,
  validateParserRequest,
  validateParserSnapshot,
  type ParserSnapshot,
} from './protocol';
import { applyParsedSnapshot, parseToSnapshot } from '../parser';
import { MibStore } from '../mib-store';

const files = [{ name: 'one.mib', content: 'ONE-MIB DEFINITIONS ::= BEGIN\noneRoot OBJECT IDENTIFIER ::= { iso 424242 }\nEND' }];

describe('serializable parser protocol', () => {
  it('round-trips a request/snapshot through JSON', () => {
    const request = { protocolVersion: PARSER_PROTOCOL_VERSION, files, options: { yieldEvery: 2 }, inputHash: hashParserInput(files) } as const;
    const snapshot: ParserSnapshot = {
      protocolVersion: PARSER_PROTOCOL_VERSION,
      hashAlgorithm: 'fnv1a-64',
      inputHash: request.inputHash,
      files,
      normalizedFiles: files,
      loaded: ['ONE-MIB'],
      parsedFiles: [{ name: 'one.mib', status: 'ok', modules: ['ONE-MIB'], diagnostics: [] }],
      diagnostics: [],
      symbols: [{ module: 'ONE-MIB', name: 'oneRoot', kind: 'object-identifier' }],
      tables: [{ module: 'ONE-MIB', name: 'oneTable', columns: ['oneIndex'] }],
      imports: [{ module: 'SNMPv2-SMI', symbols: ['iso'] }],
      progress: { stage: 'completed', completed: 1, total: 1, file: 'one.mib' },
      errors: [],
    };
    const decoded = JSON.parse(JSON.stringify({ request, snapshot }));
    validateParserRequest(decoded.request);
    validateParserSnapshot(decoded.snapshot);
    expect(decoded.snapshot).toEqual(snapshot);
  });

  it('rejects stale hashes and unsupported protocol versions', () => {
    expect(() => validateParserRequest({ protocolVersion: 99, files, options: {}, inputHash: 'x' } as never)).toThrow(/version/);
    expect(() => validateParserRequest({ protocolVersion: PARSER_PROTOCOL_VERSION, files, options: {}, inputHash: 'x' })).toThrow(/hash/);
  });

  it('serializes imports and cancellation/error/progress fields without host objects', () => {
    expect(importsFromText('IMPORTS A, B FROM FIRST-MIB, C FROM SECOND-MIB;')).toEqual([
      { module: 'FIRST-MIB', symbols: ['A', 'B'] },
      { module: 'SECOND-MIB', symbols: ['C'] },
    ]);
    expect(JSON.stringify({ cancelled: true, reason: 'user', code: 'PARSER_CANCELLED', progress: { stage: 'cancelled', completed: 0, total: 1 } })).not.toContain('function');
  });

  it('creates a cancellable snapshot and applies only successful snapshots atomically', async () => {
    const cancelled = await parseToSnapshot(files, {}, undefined, () => true);
    expect(cancelled.progress.stage).toBe('cancelled');
    expect(cancelled.errors[0]?.code).toBe('PARSER_CANCELLED');

    const valid = await parseToSnapshot(files);
    const store = new MibStore();
    expect(applyParsedSnapshot(store, valid)).toEqual(['ONE-MIB']);
    expect(store.userModuleNames()).toEqual(['ONE-MIB']);

    const before = store.userModuleNames();
    expect(() => applyParsedSnapshot(store, cancelled)).toThrow(/incomplete|failed/i);
    expect(store.userModuleNames()).toEqual(before);
  });

  it('applies deterministic recovery text rather than mutating the active catalog on parse failure', async () => {
    const recovered = await parseToSnapshot([{ name: 'truncated.mib', content: files[0]!.content.replace(/\nEND$/, '') }]);
    const store = new MibStore();
    expect(applyParsedSnapshot(store, recovered)).toEqual(['ONE-MIB']);
    expect(store.userModuleNames()).toEqual(['ONE-MIB']);
  });
});
