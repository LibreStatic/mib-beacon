import type { ParseDiagnostic } from './diagnostics';
import { MibStore } from './mib-store';
import { normalizeMibSource } from './normalize';
import type { ImportResult, MibTextFile } from './types';
import {
  importsFromText,
  PARSER_HASH_ALGORITHM,
  PARSER_PROTOCOL_VERSION,
  hashParserInput,
  validateParserSnapshot,
  type ParserError,
  type ParserProgress,
  type ParserSnapshot,
  type ParserSymbol,
  type ParserTable,
  type ParserOptions,
} from './worker/protocol';

export { normalizeMibSource, type NormalizedMibSource } from './normalize';

export interface ParsedFile {
  name: string;
  status: 'ok' | 'recovered-with-diagnostics' | 'failed';
  modules: string[];
  diagnostics: ParseDiagnostic[];
}

export interface ParsedBatch {
  loaded: string[];
  files: ParsedFile[];
  diagnostics: ParseDiagnostic[];
}

export interface IncrementalParseOptions {
  yieldEvery?: number;
  onProgress?: (progress: { completed: number; total: number; file: ParsedFile }) => void;
}

export function parseModules(input: MibTextFile[]): ParsedBatch {
  const store = new MibStore();
  return batchFromFiles(input.map((source) => parseSource(store, source)));
}

export async function parseModulesIncremental(
  input: MibTextFile[],
  options: IncrementalParseOptions = {},
): Promise<ParsedBatch> {
  const store = new MibStore();
  const files: ParsedFile[] = [];
  const yieldEvery = Math.max(1, options.yieldEvery ?? 1);
  for (const [index, source] of input.entries()) {
    const file = parseSource(store, source);
    files.push(file);
    options.onProgress?.({ completed: index + 1, total: input.length, file });
    if ((index + 1) % yieldEvery === 0 && index + 1 < input.length) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }
  return batchFromFiles(files);
}

/**
 * Parse into a JSON-safe result. The live catalog is never passed across this
 * boundary; its compiled modules may be supplied as context, and the compiled
 * output is installed on the owner side without parsing again.
 */
export async function parseToSnapshot(
  input: MibTextFile[],
  options: ParserOptions = {},
  signalProgress?: (progress: ParserProgress) => void,
  isCancelled: () => boolean = () => false,
): Promise<ParserSnapshot> {
  const inputHash = hashParserInput(input);
  const errors: ParserError[] = [];
  const total = input.length;
  const progress = (value: ParserProgress) => signalProgress?.({ ...value });
  progress({ stage: 'queued', completed: 0, total });

  const store = new MibStore();
  if (options.context) store.installCompiled(options.context);
  const before = store.userModuleNames();
  let result: ImportResult = { loaded: [], errors: [] };
  if (!isCancelled()) {
    let lastYield = Date.now();
    try {
      result = options.replaceModules?.length
        ? store.replaceTexts(input, options.replaceModules)
        : await store.importTextsResumable(input, {
            isCancelled,
            onFile: (completed, file) => progress({ stage: 'parsing', completed, total, file }),
            yieldToHost: async () => {
              if (Date.now() - lastYield < 30) return;
              await new Promise<void>((resolve) => setTimeout(resolve, 0));
              lastYield = Date.now();
            },
          });
    } catch (error) {
      if (!isCancelled()) throw error;
    }
  }

  const cancelled = isCancelled();
  if (cancelled) {
    errors.push({ code: 'PARSER_CANCELLED', message: 'Parser job cancelled' });
    result = { loaded: [], errors: [] };
  }
  for (const error of result.errors) {
    errors.push({
      code: 'PARSER_FAILED',
      message: error.message.slice(0, 1_000),
      ...(input.some((file) => file.name === error.name) ? { file: error.name } : {}),
    });
  }
  const after = new Set(store.userModuleNames());
  const compiled = store.exportCompiled(result.loaded);
  const normalizationDiagnostics: ParseDiagnostic[][] = [];
  const parsedFiles = cancelled
    ? []
    : input.map((file): ParsedFile => {
        const diagnostics = (result.diagnostics ?? []).filter((item) => item.file === file.name);
        const modules = compiled.documents.find((doc) => doc.content === file.content)?.modules;
        return {
          name: file.name,
          status: !modules
            ? 'failed'
            : diagnostics.length > 0
              ? 'recovered-with-diagnostics'
              : 'ok',
          modules: modules ? [...modules] : [],
          diagnostics,
        };
      });
  const normalizedFiles = input.map((file) => {
    const { diagnostics, ...normalized } = normalizeMibSource(file);
    normalizationDiagnostics.push(diagnostics);
    return normalized;
  });
  const stage: ParserProgress['stage'] = cancelled
    ? 'cancelled'
    : result.loaded.length === 0 && errors.length > 0
      ? 'failed'
      : 'completed';
  const last = parsedFiles.at(-1)?.name;
  const terminal: ParserProgress = {
    stage,
    completed: parsedFiles.length,
    total,
    ...(last ? { file: last } : {}),
  };
  progress(terminal);
  return {
    protocolVersion: PARSER_PROTOCOL_VERSION,
    hashAlgorithm: PARSER_HASH_ALGORITHM,
    inputHash,
    files: input.map((file) => ({ ...file })),
    normalizedFiles,
    loaded: [...result.loaded],
    parsedFiles,
    diagnostics: result.diagnostics ?? [],
    symbols: options.reviewOnly ? [] : extractSymbols(normalizedFiles, parsedFiles),
    tables: options.reviewOnly ? [] : extractTables(normalizedFiles, parsedFiles),
    imports: options.reviewOnly
      ? []
      : normalizedFiles.flatMap((file) => importsFromText(file.content)),
    normalizationDiagnostics,
    progress: terminal,
    errors,
    ...(options.reviewOnly ? {} : { compiled }),
    removed: before.filter((module) => !after.has(module)),
    result,
  };
}

/** Install a validated, completed snapshot; the live store is untouched on failure. */
export function applyParsedSnapshot(store: MibStore, snapshot: ParserSnapshot): string[] {
  validateParserSnapshot(snapshot);
  if (snapshot.progress.stage !== 'completed' || !snapshot.compiled) {
    throw new Error('Cannot apply an incomplete or failed parser snapshot');
  }
  const candidate = store.fork();
  candidate.remove(snapshot.removed ?? []);
  const taken = new Set(candidate.userModuleNames());
  const duplicate = snapshot.loaded.find((module) => taken.has(module));
  if (duplicate) throw new Error(`Parser snapshot rejected: ${duplicate} is already loaded`);
  candidate.installCompiled(snapshot.compiled);
  store.adopt(candidate);
  return [...snapshot.loaded];
}

function extractSymbols(files: MibTextFile[], parsedFiles: ParsedFile[]): ParserSymbol[] {
  const result: ParserSymbol[] = [];
  for (const file of files) {
    const modules = parsedFiles.find((parsed) => parsed.name === file.name)?.modules ?? [];
    for (const match of file.content.matchAll(/\b([A-Za-z][A-Za-z0-9-]*)\s+(OBJECT IDENTIFIER|OBJECT-TYPE|OBJECT-IDENTITY|NOTIFICATION-TYPE|MODULE-IDENTITY)\b/gi)) {
      const module = modules[0];
      const kind = symbolKind(match[2]);
      if (module && match[1]) result.push({ module, name: match[1], kind });
    }
  }
  return result;
}

function symbolKind(value: string | undefined): ParserSymbol['kind'] {
  switch (value?.toUpperCase()) {
    case 'OBJECT IDENTIFIER': return 'object-identifier';
    case 'OBJECT-TYPE': return 'object-type';
    case 'OBJECT-IDENTITY': return 'object-identity';
    case 'NOTIFICATION-TYPE': return 'notification';
    case 'MODULE-IDENTITY': return 'module-identity';
    default: return 'other';
  }
}

function extractTables(files: MibTextFile[], parsedFiles: ParsedFile[]): ParserTable[] {
  const tables: ParserTable[] = [];
  for (const file of files) {
    const module = parsedFiles.find((parsed) => parsed.name === file.name)?.modules[0];
    if (!module) continue;
    for (const match of file.content.matchAll(/\b([A-Za-z][A-Za-z0-9-]*)\s+OBJECT-TYPE\b([\s\S]*?)(?=\n[A-Za-z][A-Za-z0-9-]*\s+(?:OBJECT|MODULE|NOTIFICATION)|\nEND\b)/gi)) {
      const body = match[2] ?? '';
      if (!/\bINDEX\b|\bAUGMENTS\b/i.test(body)) continue;
      const columns = [...body.matchAll(/\b([A-Za-z][A-Za-z0-9-]*)\b/g)].map((item) => item[1]!).filter((name) => !/^(OBJECT|TYPE|INDEX|AUGMENTS)$/i.test(name));
      tables.push({ module, name: match[1]!, columns: [...new Set(columns)].slice(0, 32) });
    }
  }
  return tables;
}

function parseSource(store: MibStore, source: MibTextFile): ParsedFile {
  const result = store.importTexts([source]);
  const diagnostics = [...(result.diagnostics ?? [])].filter((item) => item.severity !== 'error');
  if (result.loaded.length > 0) {
    return {
      name: source.name,
      status: diagnostics.length > 0 ? 'recovered-with-diagnostics' : 'ok',
      modules: result.loaded,
      diagnostics,
    };
  }
  for (const error of result.errors) {
    if (error.missingImports?.length) {
      for (const missing of error.missingImports) {
        diagnostics.push({
          severity: 'error',
          file: source.name,
          module: missing.module,
          symbol: missing.symbols.join(', '),
          message: `Missing import ${missing.symbols.join(', ')} from ${missing.module}`,
        });
      }
    } else {
      diagnostics.push({ severity: 'error', file: source.name, message: error.message });
    }
  }
  return { name: source.name, status: 'failed', modules: [], diagnostics };
}

function batchFromFiles(files: ParsedFile[]): ParsedBatch {
  return {
    loaded: files.flatMap((file) => file.modules),
    files,
    diagnostics: files.flatMap((file) => file.diagnostics),
  };
}
