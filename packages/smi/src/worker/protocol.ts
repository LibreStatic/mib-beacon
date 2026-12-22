import type { ParseDiagnostic } from '../diagnostics';
import type { CompiledMibs } from '../mib-store';
import type { ImportResult, MibTextFile } from '../types';

export const PARSER_PROTOCOL_VERSION = 1 as const;
export const PARSER_HASH_ALGORITHM = 'fnv1a-64' as const;

export interface ParserOptions {
  yieldEvery?: number;
  /** Already compiled user modules the batch may import from. Never reparsed. */
  context?: CompiledMibs;
  /** Loaded modules the batch replaces. */
  replaceModules?: string[];
  /**
   * Review only: leaves out the compiled modules and the symbol tables, which are
   * large enough to stall the receiving thread while they are deserialized.
   */
  reviewOnly?: boolean;
}

export interface ParserProgress {
  stage: 'queued' | 'parsing' | 'completed' | 'cancelled' | 'failed';
  completed: number;
  total: number;
  file?: string;
}

export interface ParserImport {
  module: string;
  symbols: string[];
}

export interface ParserSymbol {
  module: string;
  name: string;
  kind: 'object-identifier' | 'object-type' | 'object-identity' | 'notification' | 'module-identity' | 'other';
}

export interface ParserTable {
  module: string;
  name: string;
  entry?: string;
  columns: string[];
}

export interface ParserError {
  code: 'PARSER_PROTOCOL_VERSION' | 'PARSER_INPUT_HASH' | 'PARSER_CANCELLED' | 'PARSER_FAILED';
  message: string;
  file?: string;
}

export interface ParserCancellation {
  cancelled: boolean;
  reason?: string;
}

export interface ParserJobRequest {
  protocolVersion: typeof PARSER_PROTOCOL_VERSION;
  files: MibTextFile[];
  options: ParserOptions;
  inputHash: string;
}

export interface ParserSnapshot {
  protocolVersion: typeof PARSER_PROTOCOL_VERSION;
  hashAlgorithm: typeof PARSER_HASH_ALGORITHM;
  inputHash: string;
  files: MibTextFile[];
  /** Parser-effective text after deterministic recovery, still JSON-safe. */
  normalizedFiles: MibTextFile[];
  loaded: string[];
  parsedFiles: { name: string; status: 'ok' | 'recovered-with-diagnostics' | 'failed'; modules: string[]; diagnostics: ParseDiagnostic[] }[];
  diagnostics: ParseDiagnostic[];
  symbols: ParserSymbol[];
  tables: ParserTable[];
  imports: ParserImport[];
  progress: ParserProgress;
  errors: ParserError[];
  /** Compiled modules added by this job; installable without parsing again. */
  compiled?: CompiledMibs;
  /** Source recovery notes per file, so the receiver does not normalize again. */
  normalizationDiagnostics?: ParseDiagnostic[][];
  /** Context modules that a replacement removed. */
  removed?: string[];
  result?: ImportResult;
}

export interface ParserJobProgress {
  protocolVersion: typeof PARSER_PROTOCOL_VERSION;
  inputHash: string;
  progress: ParserProgress;
}

export interface ParserJobResult {
  protocolVersion: typeof PARSER_PROTOCOL_VERSION;
  snapshot: ParserSnapshot;
}

let lastHash: { fields: string[]; hash: string } | undefined;

/**
 * FNV-1a 64 over UTF-16 code units, computed in four 16-bit limbs: a BigInt per
 * character blocks the owner thread for seconds on multi-megabyte sources.
 */
export function hashParserInput(files: readonly MibTextFile[]): string {
  // The fields are read one by one: concatenating them would copy every source first.
  const fields = files.flatMap((file) => [file.name, file.relativePath ?? '', file.content]);
  // The receiver hashes the same input again, on the thread that must stay responsive;
  // comparing strings is far cheaper than hashing them.
  if (
    lastHash &&
    lastHash.fields.length === fields.length &&
    lastHash.fields.every((value, index) => value === fields[index])
  )
    return lastHash.hash;
  // Offset basis 0xcbf29ce484222325; the FNV prime is 0x100000001b3.
  let h0 = 0x2325;
  let h1 = 0x8422;
  let h2 = 0x9ce4;
  let h3 = 0xcbf2;
  // The limbs stay plain locals; captured by a closure the loop is far slower.
  for (const value of fields) {
    for (let index = 0; index <= value.length; index += 1) {
      // The position past the end stands for the NUL that separates the fields.
      h0 ^= index < value.length ? value.charCodeAt(index) : 0;
      const t0 = h0 * 0x1b3;
      const t1 = h1 * 0x1b3 + (t0 >>> 16);
      const t2 = h2 * 0x1b3 + h0 * 0x100 + (t1 >>> 16);
      const t3 = h3 * 0x1b3 + h1 * 0x100 + (t2 >>> 16);
      h0 = t0 & 0xffff;
      h1 = t1 & 0xffff;
      h2 = t2 & 0xffff;
      h3 = t3 & 0xffff;
    }
  }
  const hash = [h3, h2, h1, h0].map((limb) => limb.toString(16).padStart(4, '0')).join('');
  lastHash = { fields, hash };
  return hash;
}

export function validateParserRequest(request: ParserJobRequest): void {
  if (request.protocolVersion !== PARSER_PROTOCOL_VERSION) {
    throw new Error(`Unsupported parser protocol version: ${String(request.protocolVersion)}`);
  }
  if (request.inputHash !== hashParserInput(request.files)) {
    throw new Error('Parser input hash does not match the supplied files');
  }
}

export function validateParserSnapshot(snapshot: ParserSnapshot): void {
  if (snapshot.protocolVersion !== PARSER_PROTOCOL_VERSION) {
    throw new Error(`Unsupported parser protocol version: ${String(snapshot.protocolVersion)}`);
  }
  if (snapshot.hashAlgorithm !== PARSER_HASH_ALGORITHM) {
    throw new Error(`Unsupported parser hash algorithm: ${String(snapshot.hashAlgorithm)}`);
  }
  if (snapshot.normalizedFiles.length !== snapshot.files.length) {
    throw new Error('Parser snapshot normalized file count does not match its input');
  }
  if (snapshot.inputHash !== hashParserInput(snapshot.files)) {
    throw new Error('Parser snapshot input hash does not match its files');
  }
}

export function importsFromText(content: string): ParserImport[] {
  const imports: ParserImport[] = [];
  for (const clause of content.matchAll(/\bIMPORTS\b([\s\S]*?);/gi)) {
    for (const group of clause[1]?.matchAll(/([^;]+?)\s+FROM\s+([A-Za-z][A-Za-z0-9-]*)/gi) ?? []) {
      const symbols = group[1]?.split(',').map((symbol) => symbol.trim()).filter(Boolean) ?? [];
      if (group[2] && symbols.length > 0) imports.push({ module: group[2], symbols });
    }
  }
  return imports;
}
