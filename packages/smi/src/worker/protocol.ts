import type { ParseDiagnostic } from '../diagnostics';
import type { MibTextFile } from '../types';

export const PARSER_PROTOCOL_VERSION = 1 as const;
export const PARSER_HASH_ALGORITHM = 'fnv1a-64' as const;

export interface ParserOptions {
  yieldEvery?: number;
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

export function hashParserInput(files: readonly MibTextFile[]): string {
  let hash = 0xcbf29ce484222325n;
  for (const file of files) {
    const value = `${file.name}\0${file.relativePath ?? ''}\0${file.content}\0`;
    for (let index = 0; index < value.length; index += 1) {
      hash ^= BigInt(value.charCodeAt(index));
      hash = BigInt.asUintN(64, hash * 0x100000001b3n);
    }
  }
  return hash.toString(16).padStart(16, '0');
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
