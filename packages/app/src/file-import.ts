import { Unzip, UnzipInflate, unzip } from 'fflate';
import { translateNow } from './i18n/runtime';
import ClientMibParser from './vendor-net-snmp-mib-parser.js';
import { BASE_MIBS as CLIENT_BASE_MIBS } from './client-base-mibs.generated';
import type {
  ParserProgress as SmiParserProgress,
  ParserSnapshot,
} from '../../smi/src/worker/protocol';
import { normalizeMibSource } from '../../smi/src/normalize';
import { maskSmi, moduleHeaders, nameBefore } from '../../smi/src/mask';

export type AppParserProgressStage =
  'queued' | 'parsing' | 'applying' | 'completed' | 'cancelled' | 'failed';

export type ParserExecutionMode = 'worker' | 'direct' | 'fallback' | 'resumable';

export interface ParserProgressSnapshot {
  handleId: string | null;
  stage: AppParserProgressStage | null;
  completed: number;
  total: number;
  file?: string;
  mode: ParserExecutionMode | null;
  message?: string;
  /** The renderer only ever builds an isolated review until the engine commits atomically. */
  confirmedCatalogVisible: true;
  sequence: number;
}

export interface ParserProgressEvent {
  handleId: string;
  stage: AppParserProgressStage;
  completed: number;
  total: number;
  file?: string;
  mode?: ParserExecutionMode;
  message?: string;
  /** Optional for callers that replay or test transport events. */
  sequence?: number;
}

export interface ParserProgressController {
  readonly handleId: string;
  publish(event: Omit<ParserProgressEvent, 'handleId' | 'sequence'>): boolean;
  setMode(mode: ParserExecutionMode): boolean;
  attachCancellation(cancel: (reason?: string) => void): void;
  cancel(reason?: string): boolean;
  isCancelled(): boolean;
  isCurrent(): boolean;
  complete(file?: string): boolean;
  fail(message: string): boolean;
}

const EMPTY_PARSER_PROGRESS: ParserProgressSnapshot = {
  handleId: null,
  stage: null,
  completed: 0,
  total: 0,
  mode: null,
  confirmedCatalogVisible: true,
  sequence: 0,
};

let parserProgressSnapshot = EMPTY_PARSER_PROGRESS;
let parserProgressSequence = 0;
let activeParserProgress: ParserProgressController | null = null;
const parserProgressListeners = new Set<() => void>();

const parserStageRank = (stage: AppParserProgressStage): number => {
  switch (stage) {
    case 'queued':
      return 0;
    case 'parsing':
      return 1;
    case 'applying':
      return 2;
    case 'completed':
    case 'cancelled':
    case 'failed':
      return 3;
  }
};

const parserTerminal = (stage: AppParserProgressStage | null) =>
  stage === 'completed' || stage === 'cancelled' || stage === 'failed';

function notifyParserProgress(): void {
  for (const listener of parserProgressListeners) listener();
}

export function subscribeParserProgress(listener: () => void): () => void {
  parserProgressListeners.add(listener);
  return () => parserProgressListeners.delete(listener);
}

export function getParserProgressSnapshot(): ParserProgressSnapshot {
  return parserProgressSnapshot;
}

/**
 * Accept only monotonic events for the current parser handle. This is the app
 * boundary in addition to the worker client's protocol guard: a late event
 * from a superseded import can never replace the current progress or catalog.
 */
export function acceptParserProgressEvent(event: ParserProgressEvent): boolean {
  const current = parserProgressSnapshot;
  if (!current.handleId || current.handleId !== event.handleId) return false;
  if (parserTerminal(current.stage)) return false;
  const sequence = event.sequence ?? current.sequence + 1;
  if (!Number.isInteger(sequence) || sequence <= current.sequence) return false;
  if (!Number.isInteger(event.total) || event.total < 0 || event.total !== current.total)
    return false;
  if (!Number.isInteger(event.completed) || event.completed < 0 || event.completed > event.total)
    return false;
  if (current.stage && parserStageRank(event.stage) < parserStageRank(current.stage)) return false;
  parserProgressSnapshot = {
    handleId: current.handleId,
    stage: event.stage,
    completed: event.completed,
    total: event.total,
    ...(event.file ? { file: event.file } : {}),
    mode: event.mode ?? current.mode,
    ...(event.message ? { message: event.message } : {}),
    confirmedCatalogVisible: true,
    sequence,
  };
  notifyParserProgress();
  return true;
}

export function beginParserProgress(
  total: number,
  mode: ParserExecutionMode = 'direct',
): ParserProgressController {
  activeParserProgress?.cancel(translateNow('mibEditor.superseded'));
  const handleId = `parser-import-${Date.now().toString(36)}-${(++parserProgressSequence).toString(36)}`;
  let sequence = 0;
  let cancelled = false;
  let cancellation: ((reason?: string) => void) | undefined;
  let terminal = false;
  const boundedTotal = Number.isInteger(total) && total >= 0 ? total : 0;
  parserProgressSnapshot = {
    handleId,
    stage: 'queued',
    completed: 0,
    total: boundedTotal,
    mode,
    confirmedCatalogVisible: true,
    sequence,
  };
  notifyParserProgress();

  const controller: ParserProgressController = {
    handleId,
    publish(event) {
      if (terminal || cancelled) return false;
      sequence += 1;
      const accepted = acceptParserProgressEvent({ ...event, handleId, sequence });
      if (!accepted) sequence -= 1;
      return accepted;
    },
    setMode(nextMode) {
      return this.publish({
        stage: parserProgressSnapshot.stage ?? 'queued',
        completed: parserProgressSnapshot.completed,
        total: boundedTotal,
        mode: nextMode,
      });
    },
    attachCancellation(cancel) {
      cancellation = cancel;
      if (cancelled) cancel(translateNow('mibEditor.cancelledBeforeDispatch'));
    },
    cancel(reason = translateNow('mibEditor.parserCancelled')) {
      if (terminal || cancelled || !this.isCurrent()) return false;
      cancelled = true;
      cancellation?.(reason);
      terminal = true;
      sequence += 1;
      const accepted = acceptParserProgressEvent({
        handleId,
        sequence,
        stage: 'cancelled',
        completed: parserProgressSnapshot.completed,
        total: boundedTotal,
        mode: parserProgressSnapshot.mode ?? mode,
        message: reason,
      });
      if (!accepted) sequence -= 1;
      return accepted;
    },
    isCancelled: () => cancelled,
    isCurrent: () => parserProgressSnapshot.handleId === handleId,
    complete(file) {
      if (terminal || cancelled || !this.isCurrent()) return false;
      terminal = true;
      sequence += 1;
      const accepted = acceptParserProgressEvent({
        handleId,
        sequence,
        stage: 'completed',
        completed: boundedTotal,
        total: boundedTotal,
        ...(file ? { file } : {}),
        mode: parserProgressSnapshot.mode ?? mode,
      });
      if (!accepted) sequence -= 1;
      return accepted;
    },
    fail(message) {
      if (terminal || cancelled || !this.isCurrent()) return false;
      terminal = true;
      sequence += 1;
      const accepted = acceptParserProgressEvent({
        handleId,
        sequence,
        stage: 'failed',
        completed: parserProgressSnapshot.completed,
        total: boundedTotal,
        mode: parserProgressSnapshot.mode ?? mode,
        message,
      });
      if (!accepted) sequence -= 1;
      return accepted;
    },
  };
  activeParserProgress = controller;
  return controller;
}

export function cancelActiveParserImport(reason?: string): boolean {
  return activeParserProgress?.cancel(reason) ?? false;
}

let engineParse: { handleId: string; controller: ParserProgressController } | null = null;

/** Show the engine's own parse of an accepted import in the same progress model as the review. */
export function publishEngineParserProgress(
  handleId: string,
  event: {
    stage: AppParserProgressStage;
    completed: number;
    total: number;
    file?: string;
    mode?: ParserExecutionMode;
  },
): void {
  if (
    engineParse?.handleId !== handleId ||
    !engineParse.controller.isCurrent() ||
    event.total !== parserProgressSnapshot.total ||
    (event.stage === 'queued' && parserTerminal(parserProgressSnapshot.stage))
  ) {
    engineParse = {
      handleId,
      controller: beginParserProgress(event.total, event.mode ?? 'direct'),
    };
  }
  const { stage, completed, total, file, mode } = event;
  engineParse.controller.publish({
    stage,
    completed,
    total,
    ...(file ? { file } : {}),
    ...(mode ? { mode } : {}),
  });
}

export interface ParserWorkerJobLike {
  readonly promise: Promise<{ snapshot: ParserSnapshot }>;
  cancel(reason?: string): void;
}

export interface ParserWorkerClientLike {
  parseFiles(
    files: readonly { name: string; content: string; relativePath?: string }[],
    options?: {
      yieldEvery?: number;
      reviewOnly?: boolean;
      onProgress?: (progress: SmiParserProgress) => void;
    },
  ): ParserWorkerJobLike;
}

export interface FileImportParserOptions {
  /** Test seam and host-provided client; null explicitly models unavailable worker. */
  parserWorkerClient?: ParserWorkerClientLike | null;
}

let defaultParserWorkerClientPromise: Promise<ParserWorkerClientLike | null> | null = null;

function webParserWorkerIsAvailable(): boolean {
  const global = globalThis as typeof globalThis & {
    Worker?: unknown;
    navigator?: { product?: string };
  };
  return global.navigator?.product !== 'ReactNative' && typeof global.Worker === 'function';
}

async function defaultParserWorkerClient(): Promise<ParserWorkerClientLike | null> {
  if (!webParserWorkerIsAvailable()) return null;
  if (!defaultParserWorkerClientPromise) {
    defaultParserWorkerClientPromise = import('../../smi/src/worker/web-client')
      .then(({ createWebParserClient }) => createWebParserClient())
      .catch(() => null);
  }
  return defaultParserWorkerClientPromise;
}

function workerUnavailable(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? (error as { code?: unknown }).code
      : undefined;
  return (
    code === 'PARSER_WORKER_UNAVAILABLE' ||
    (error instanceof Error &&
      /worker is unavailable|could not create parser worker/i.test(error.message))
  );
}

function parserCancelledError(reason = translateNow('mibEditor.parserCancelled')): Error {
  const error = new Error(reason);
  error.name = 'ParserImportCancelledError';
  return error;
}

export const FILE_IMPORT_LIMITS = {
  maxCandidateBytes: 5 * 1024 * 1024,
  maxCompressedArchiveBytes: 25 * 1024 * 1024,
  maxExpandedBytes: 50 * 1024 * 1024,
  maxCandidates: 1000,
  maxCompressionRatio: 100,
} as const;

export interface RawSelectedFile {
  /** Acquisition identity; display paths are not unique (especially drag/drop). */
  id?: string;
  name: string;
  relativePath?: string;
  bytes: Uint8Array;
}

export type MibTextEncoding = 'utf-8' | 'latin1';

export interface PreparedMibCandidate {
  id: string;
  name: string;
  path: string;
  relativePath: string;
  text: string;
  encoding: MibTextEncoding;
  size: number;
  archive?: string;
  archiveId?: string;
}

export type FileImportRejectionReason =
  | 'hidden-or-system'
  | 'unsupported-extension'
  | 'candidate-too-large'
  | 'archive-too-large'
  | 'expanded-limit-exceeded'
  | 'candidate-limit-exceeded'
  | 'compression-ratio-exceeded'
  | 'encrypted-archive'
  | 'invalid-archive'
  | 'unsafe-path'
  | 'symlink'
  | 'nested-archive'
  | 'binary-content'
  | 'html-content'
  | 'non-smi-content';

export interface FileImportRejection {
  path: string;
  reason: FileImportRejectionReason;
  message: string;
}

export interface PreparedFileImport {
  candidates: PreparedMibCandidate[];
  rejections: FileImportRejection[];
  totalBytes: number;
}

export interface FileReviewModuleInfo {
  name: string;
  objectCount: number;
  isBase: boolean;
}
export interface LocalMibImport {
  module: string;
  symbols: string[];
  external: boolean;
}

export function dependencyResolverGate(
  missingCount: number,
  settings: { enabled: boolean; autoResolveImports: boolean } | null,
): { blocked: boolean; message: string | null } {
  if (missingCount === 0) return { blocked: false, message: null };
  if (!settings) return { blocked: true, message: translateNow('mibEditor.checkingResolver') };
  if (!settings.enabled || !settings.autoResolveImports) {
    return { blocked: true, message: translateNow('mibEditor.resolverOff') };
  }
  return { blocked: false, message: null };
}

export function focusFileImportReviewHeading(
  platform: string,
  target: { focus?: () => void } | null,
  focusNative: () => void,
): void {
  if (platform === 'web') {
    target?.focus?.();
    return;
  }
  focusNative();
}

export interface FileReviewCollision {
  module: string;
  kind: 'base' | 'loaded-user' | 'batch-duplicate';
  replacementGroup?: string[];
}
export interface FileImportReviewFile {
  id: string;
  path: string;
  candidate: PreparedMibCandidate;
  modules: string[];
  imports: LocalMibImport[];
  warnings: string[];
  errors: string[];
  collisions: FileReviewCollision[];
  blocked: boolean;
}
export interface FileImportReview {
  files: FileImportReviewFile[];
  loadedModules: string[];
  rejections: (FileImportRejection | FileAcquisitionRejection)[];
  totalBytes: number;
  /** Candidate IDs, never display paths. */
  duplicateDefinitions: { module: string; files: string[] }[];
  externalMissingImports: { module: string; symbols: string[]; requestedBy: string[] }[];
  replacementGroups: string[][];
}

/** Preserve code/newlines while masking SMI comments and multiline doubled-quote strings. */

/** Renderer-safe lexical scan. It intentionally does not parse or execute SMI. */
export function scanMibMetadata(text: string): {
  modules: string[];
  imports: { module: string; symbols: string[] }[];
} {
  const source = maskSmi(text);
  const modules = moduleHeaders(source)
    .map((header) => header.name)
    .filter((module, index, all) => all.indexOf(module) === index);
  const imports: { module: string; symbols: string[] }[] = [];
  for (const match of source.matchAll(/\bIMPORTS\b([\s\S]*?);/gi)) {
    const block = match[1]!;
    const tokens = block.match(/[A-Za-z][A-Za-z0-9-]*|,/g) ?? [];
    let symbols: string[] = [];
    for (let index = 0; index < tokens.length; index += 1) {
      const token = tokens[index]!;
      if (token.toUpperCase() !== 'FROM') {
        if (token !== ',') symbols.push(token);
        continue;
      }
      const module = tokens[index + 1];
      if (module) imports.push({ module, symbols: [...new Set(symbols)] });
      symbols = [];
      index += 1;
    }
  }
  return { modules, imports };
}

export function structuralMibDiagnostics(text: string): string[] {
  const source = maskSmi(text);
  const errors: string[] = [];
  const starts = moduleHeaders(source);
  const ends = [...source.matchAll(/\bEND\b/g)];
  if (starts.length === 0) errors.push(translateNow('mibEditor.noBoundary'));
  if (ends.length < starts.length) errors.push(translateNow('mibEditor.missingEnd'));
  if (ends.length > starts.length) errors.push(translateNow('mibEditor.strayEnd'));

  const stack: { char: '(' | '{'; offset: number }[] = [];
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (char === '(' || char === '{') stack.push({ char, offset: index });
    if (char === ')' || char === '}') {
      const expected = char === ')' ? '(' : '{';
      if (stack.at(-1)?.char === expected) stack.pop();
      else errors.push(translateNow('mibEditor.unbalancedAt', { char, offset: index }));
    }
  }
  for (const item of stack)
    errors.push(translateNow('mibEditor.unbalancedAt', { char: item.char, offset: item.offset }));

  const importCount = [...source.matchAll(/\bIMPORTS\b/gi)].length;
  const terminatedImportCount = [...source.matchAll(/\bIMPORTS\b[\s\S]*?;/gi)].length;
  if (terminatedImportCount < importCount) errors.push(translateNow('mibEditor.importsSemicolon'));

  const declarationSource = maskImportClauses(source);
  // The macro is searched first: a pattern starting at the name is tried at every word.
  const declarations = [
    ...declarationSource.matchAll(
      /\b(MODULE-IDENTITY|OBJECT-TYPE|OBJECT\s+IDENTIFIER|NOTIFICATION-TYPE|TRAP-TYPE|TEXTUAL-CONVENTION|OBJECT-GROUP|NOTIFICATION-GROUP|MODULE-COMPLIANCE)\b/gi,
    ),
  ].flatMap((match) => {
    const header = nameBefore(declarationSource, match.index);
    return header ? [{ ...header, macro: match[1]! }] : [];
  });
  for (let index = 0; index < declarations.length; index += 1) {
    const declaration = declarations[index]!;
    const end = declarations[index + 1]?.index ?? declarationSource.search(/\bEND\b/g);
    const boundary = end > declaration.index ? end : declarationSource.length;
    if (!declarationSource.slice(declaration.index, boundary).includes('::=')) {
      errors.push(
        translateNow('mibEditor.missingAssignment', {
          name: declaration.name,
          macro: declaration.macro,
        }),
      );
    }
  }
  return [...new Set(errors)];
}

function maskImportClauses(source: string): string {
  return source.replace(/\bIMPORTS\b[\s\S]*?(?:;|(?=\bEND\b)|$)/gi, (clause) =>
    clause.replace(/[^\r\n]/g, ' '),
  );
}

function hasRealDeclaration(text: string): boolean {
  const source = maskImportClauses(maskSmi(text))
    .replace(/\b[A-Za-z][A-Za-z0-9-]*\s+(?:PIB-)?DEFINITIONS\s*::=\s*BEGIN\b/gi, ' ')
    .replace(/\bEND\b/gi, ' ');
  return source.includes('::=');
}

const CLIENT_BASE_BY_NAME = new Map(CLIENT_BASE_MIBS.map((mib) => [mib.name, mib]));

function requiredBaseMibs(candidates: readonly PreparedMibCandidate[]) {
  const required = new Set<string>();
  const visit = (module: string) => {
    if (required.has(module)) return;
    const base = CLIENT_BASE_BY_NAME.get(module);
    if (!base) return;
    required.add(module);
    for (const dependency of scanMibMetadata(base.content).imports) visit(dependency.module);
  };
  for (const candidate of candidates)
    for (const item of scanMibMetadata(effective(candidate).content).imports) visit(item.module);
  return CLIENT_BASE_MIBS.filter((mib) => required.has(mib.name));
}

function dependencyStubs(
  candidates: readonly PreparedMibCandidate[],
): { name: string; content: string }[] {
  const imports = new Map<string, Set<string>>();
  for (const candidate of candidates) {
    for (const item of scanMibMetadata(effective(candidate).content).imports) {
      if (CLIENT_BASE_BY_NAME.has(item.module)) continue;
      const symbols = imports.get(item.module) ?? new Set<string>();
      item.symbols.forEach((symbol) => symbols.add(symbol));
      imports.set(item.module, symbols);
    }
  }
  const usage = candidates
    .map((candidate) => maskImportClauses(maskSmi(effective(candidate).content)))
    .join('\n');
  return [...imports].map(([module, symbols], moduleIndex) => ({
    name: `${module}.stub`,
    content: `${module} DEFINITIONS ::= BEGIN\n${[...symbols]
      .map((symbol, symbolIndex) => {
        const escaped = symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(`\\bSYNTAX\\s+(?:SEQUENCE\\s+OF\\s+)?${escaped}\\b`, 'i').test(usage)) {
          return `${symbol} ::= TEXTUAL-CONVENTION\n STATUS current\n DESCRIPTION "Client validation dependency stub"\n SYNTAX OCTET STRING`;
        }
        return `${symbol} OBJECT IDENTIFIER ::= { iso ${1000 + moduleIndex * 100 + symbolIndex} }`;
      })
      .join('\n')}\nEND`,
  }));
}

function parseSemanticBatch(candidates: readonly PreparedMibCandidate[]): string | null {
  try {
    if (candidates.some((candidate) => !hasRealDeclaration(effective(candidate).content))) {
      return translateNow('mibEditor.noDeclaration');
    }
    const parser = new ClientMibParser();
    for (const base of requiredBaseMibs(candidates))
      parser.ParseModule(`${base.name}.base`, base.content);
    parser.Serialize();
    for (const stub of dependencyStubs(candidates)) parser.ParseModule(stub.name, stub.content);
    parser.Serialize();
    for (const candidate of candidates)
      parser.ParseModule(candidate.id, effective(candidate).content);
    parser.Serialize();
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

export interface SemanticMibDiagnosticsOptions {
  onProgress?: (progress: { completed: number; total: number; file?: string }) => void;
  isCancelled?: () => boolean;
}

/** Full client-side node-net-snmp semantic parse; isolated, async-yielded, and filesystem-free. */
export async function semanticMibDiagnostics(
  candidates: readonly PreparedMibCandidate[],
  options: SemanticMibDiagnosticsOptions = {},
): Promise<Map<string, string[]>> {
  const result = new Map<string, string[]>();
  for (const [index, candidate] of candidates.entries()) {
    if (options.isCancelled?.()) throw parserCancelledError();
    await yieldToHost();
    if (options.isCancelled?.()) throw parserCancelledError();
    options.onProgress?.({ completed: index, total: candidates.length, file: candidate.name });
    const error = parseSemanticBatch([candidate]);
    if (error) result.set(candidate.id, [translateNow('mibEditor.smiParseFailed', { error })]);
    options.onProgress?.({ completed: index + 1, total: candidates.length, file: candidate.name });
  }
  if (candidates.length > 1 && result.size === 0) {
    if (options.isCancelled?.()) throw parserCancelledError();
    await yieldToHost();
    if (options.isCancelled?.()) throw parserCancelledError();
    const batchError = parseSemanticBatch(candidates);
    if (batchError) {
      for (const candidate of candidates)
        result.set(candidate.id, [
          translateNow('mibEditor.batchParseFailed', { error: batchError }),
        ]);
    }
  }
  return result;
}

const groupKey = (modules: readonly string[]) => [...modules].sort().join('|');

const normalizedCandidates = new WeakMap<
  PreparedMibCandidate,
  ReturnType<typeof normalizeMibSource>
>();

const scans = new WeakMap<
  PreparedMibCandidate,
  ReturnType<typeof scanMibMetadata> & { structuralErrors: string[] }
>();

function reviewScan(candidate: PreparedMibCandidate) {
  let scan = scans.get(candidate);
  if (!scan) {
    const { content } = effective(candidate);
    scan = { ...scanMibMetadata(content), structuralErrors: structuralMibDiagnostics(content) };
    scans.set(candidate, scan);
  }
  return scan;
}

/** Takes over the worker's recovered sources so this thread does not redo that work. */
function rememberNormalized(
  candidates: readonly PreparedMibCandidate[],
  snapshot: ParserSnapshot,
): void {
  if (!snapshot.normalizationDiagnostics || snapshot.normalizedFiles.length !== candidates.length)
    return;
  for (const [index, candidate] of candidates.entries()) {
    normalizedCandidates.set(candidate, {
      ...snapshot.normalizedFiles[index]!,
      diagnostics: snapshot.normalizationDiagnostics[index] ?? [],
    });
  }
}

/** What the engine will actually parse; the reviewed and imported text stays original. */
function effective(candidate: PreparedMibCandidate) {
  let result = normalizedCandidates.get(candidate);
  if (!result) {
    result = normalizeMibSource({ name: candidate.name, content: candidate.text });
    normalizedCandidates.set(candidate, result);
  }
  return result;
}

export function buildFileImportReview(
  prepared: PreparedFileImport,
  acquisitionRejections: readonly FileAcquisitionRejection[],
  loadedModules: readonly FileReviewModuleInfo[],
  replacementGroupsByModule: ReadonlyMap<string, string[]>,
  semanticErrors: ReadonlyMap<string, string[]> = new Map(),
): FileImportReview {
  const loaded = new Map(loadedModules.map((module) => [module.name, module]));
  const scans = prepared.candidates.map((candidate) => ({ candidate, ...reviewScan(candidate) }));
  const definitions = new Map<string, string[]>();
  for (const scan of scans)
    for (const module of scan.modules)
      definitions.set(module, [...(definitions.get(module) ?? []), scan.candidate.id]);
  const batchModules = new Set(definitions.keys());
  const external = new Map<string, { symbols: Set<string>; requestedBy: Set<string> }>();
  const files = scans.map(({ candidate, modules, imports, structuralErrors }) => {
    const collisions: FileReviewCollision[] = [];
    for (const module of modules) {
      const existing = loaded.get(module);
      if (existing)
        collisions.push({
          module,
          kind: existing.isBase ? 'base' : 'loaded-user',
          ...(!existing.isBase
            ? { replacementGroup: replacementGroupsByModule.get(module) ?? [module] }
            : {}),
        });
      if ((definitions.get(module)?.length ?? 0) > 1)
        collisions.push({ module, kind: 'batch-duplicate' });
    }
    const resolvedImports = imports.map((item) => {
      const isExternal = !loaded.has(item.module) && !batchModules.has(item.module);
      if (isExternal) {
        const value = external.get(item.module) ?? {
          symbols: new Set<string>(),
          requestedBy: new Set<string>(),
        };
        item.symbols.forEach((symbol) => value.symbols.add(symbol));
        value.requestedBy.add(candidate.id);
        external.set(item.module, value);
      }
      return { ...item, external: isExternal };
    });
    const errors = [
      ...(modules.length ? [] : [translateNow('mibEditor.noModuleDecl')]),
      ...structuralErrors,
      ...(semanticErrors.get(candidate.id) ?? []),
    ];
    return {
      id: candidate.id,
      path: candidate.path,
      candidate,
      modules,
      imports: resolvedImports,
      warnings: [
        ...(candidate.encoding === 'latin1' ? [translateNow('mibEditor.latin1')] : []),
        ...effective(candidate).diagnostics.map((diagnostic) => diagnostic.message),
      ],
      errors,
      collisions,
      blocked: errors.length > 0 || collisions.some((collision) => collision.kind === 'base'),
    };
  });
  const replacementGroups = [
    ...new Map(
      [...replacementGroupsByModule.values()].map((group) => [groupKey(group), [...group].sort()]),
    ).values(),
  ];
  return {
    files,
    loadedModules: [...loaded.keys()],
    rejections: [...prepared.rejections, ...acquisitionRejections],
    totalBytes: prepared.totalBytes,
    duplicateDefinitions: [...definitions]
      .filter(([, owners]) => owners.length > 1)
      .map(([module, owners]) => ({ module, files: owners })),
    externalMissingImports: [...external].map(([module, value]) => ({
      module,
      symbols: [...value.symbols],
      requestedBy: [...value.requestedBy],
    })),
    replacementGroups,
  };
}

/** Builds review data locally; the callback receives module names only, never file content. */
function workerSafeForReview(candidates: readonly PreparedMibCandidate[]): boolean {
  // The worker owns a fresh MibStore. It can therefore validate standalone
  // files and bundled base imports, but it does not have the confirmed user's
  // modules or an ordered view of intra-batch dependencies. Those inputs stay
  // on the existing isolated direct path instead of producing false errors.
  return candidates.every((candidate) =>
    scanMibMetadata(candidate.text).imports.every((item) => CLIENT_BASE_BY_NAME.has(item.module)),
  );
}

function semanticDiagnosticsFromSnapshot(
  candidates: readonly PreparedMibCandidate[],
  snapshot: ParserSnapshot,
): Map<string, string[]> {
  const result = new Map<string, string[]>();
  const idByName = new Map(candidates.map((candidate) => [candidate.path, candidate.id]));
  for (const [index, file] of snapshot.parsedFiles.entries()) {
    const candidate = candidates[index];
    const id = candidate?.id ?? idByName.get(file.name);
    if (!id) continue;
    const diagnostics = file.diagnostics
      .filter((diagnostic) => diagnostic.severity === 'error')
      .map((diagnostic) => diagnostic.message);
    if (file.status === 'failed' && diagnostics.length === 0)
      diagnostics.push(translateNow('mibEditor.workerCouldNot'));
    if (diagnostics.length) result.set(id, [...new Set(diagnostics)]);
  }
  for (const error of snapshot.errors) {
    if (error.code === 'PARSER_CANCELLED') continue;
    const id = error.file ? idByName.get(error.file) : undefined;
    if (id) {
      result.set(id, [...new Set([...(result.get(id) ?? []), error.message])]);
      continue;
    }
    const targets =
      snapshot.parsedFiles.length > 0
        ? snapshot.parsedFiles
            .map((file, index) => candidates[index]?.id ?? idByName.get(file.name))
            .filter((value): value is string => Boolean(value))
        : candidates.map((candidate) => candidate.id);
    for (const target of targets)
      result.set(target, [...new Set([...(result.get(target) ?? []), error.message])]);
  }
  return result;
}

async function semanticDiagnosticsForImport(
  candidates: readonly PreparedMibCandidate[],
  progress: ParserProgressController,
  options: FileImportParserOptions,
): Promise<Map<string, string[]>> {
  const direct = () =>
    semanticMibDiagnostics(candidates, {
      isCancelled: () => progress.isCancelled(),
      onProgress: ({ completed, total, file }) => {
        progress.publish({ stage: 'parsing', completed, total, ...(file ? { file } : {}) });
      },
    });

  if (!workerSafeForReview(candidates)) {
    progress.setMode('direct');
    return direct();
  }

  const worker =
    options.parserWorkerClient === undefined
      ? await defaultParserWorkerClient()
      : options.parserWorkerClient;
  if (!worker) {
    progress.setMode('fallback');
    return direct();
  }

  progress.setMode('worker');
  const files = candidates.map((candidate) => ({
    name: candidate.path,
    relativePath: candidate.relativePath,
    content: candidate.text,
  }));
  let job: ParserWorkerJobLike;
  try {
    job = worker.parseFiles(files, {
      yieldEvery: 1,
      reviewOnly: true,
      onProgress: (event) => {
        if (progress.isCancelled()) return;
        // The worker's completed event is an internal terminal marker. Keep
        // the app in parsing until the validated snapshot reaches applying.
        const stage =
          event.stage === 'queued' || event.stage === 'parsing' ? event.stage : 'parsing';
        progress.publish({
          stage,
          completed: event.completed,
          total: event.total,
          ...(event.file ? { file: event.file } : {}),
        });
      },
    });
    progress.attachCancellation((reason) => job.cancel(reason));
    const result = await job.promise;
    if (progress.isCancelled()) throw parserCancelledError();
    rememberNormalized(candidates, result.snapshot);
    return semanticDiagnosticsFromSnapshot(candidates, result.snapshot);
  } catch (error) {
    if (progress.isCancelled()) throw parserCancelledError();
    if (workerUnavailable(error)) {
      // Only construction/capability failure falls back. A crashed or
      // protocol-invalid worker remains a visible failed operation and is not
      // silently retried against potentially hostile input.
      progress.setMode('fallback');
      return direct();
    }
    throw error;
  }
}

export async function stageAcquiredFileImport(
  acquisition: Extract<AcquisitionResult, { status: 'selected' }>,
  loadedModules: readonly FileReviewModuleInfo[],
  replacementGroup: (moduleName: string) => Promise<string[] | null>,
  options: FileImportParserOptions = {},
): Promise<FileImportReview> {
  const prepared = await prepareFileImport(acquisition.files);
  const progress = beginParserProgress(prepared.candidates.length);
  try {
    const semanticErrors = await semanticDiagnosticsForImport(
      prepared.candidates,
      progress,
      options,
    );
    if (progress.isCancelled()) throw parserCancelledError();
    progress.publish({
      stage: 'applying',
      completed: prepared.candidates.length,
      total: prepared.candidates.length,
      mode: getParserProgressSnapshot().mode ?? 'direct',
    });
    // One file per turn, so the interface keeps painting between large sources.
    for (const candidate of prepared.candidates) {
      await yieldToHost();
      reviewScan(candidate);
    }
    if (progress.isCancelled()) throw parserCancelledError();
    const loadedUsers = new Set(
      loadedModules.filter((module) => !module.isBase).map((module) => module.name),
    );
    const colliding = new Set(
      prepared.candidates
        .flatMap((candidate) => reviewScan(candidate).modules)
        .filter((module) => loadedUsers.has(module)),
    );
    const groups = new Map<string, string[]>();
    await Promise.all(
      [...colliding].map(async (module) => {
        if (progress.isCancelled()) return;
        groups.set(module, (await replacementGroup(module)) ?? [module]);
      }),
    );
    if (progress.isCancelled()) throw parserCancelledError();
    const review = buildFileImportReview(
      prepared,
      acquisition.rejections ?? [],
      loadedModules,
      groups,
      semanticErrors,
    );
    progress.complete(review.files.at(-1)?.candidate.name);
    return review;
  } catch (error) {
    if (
      progress.isCancelled() ||
      (error instanceof Error && error.name === 'ParserImportCancelledError')
    ) {
      progress.cancel(error instanceof Error ? error.message : undefined);
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    progress.fail(message);
    throw error;
  }
}

export function selectedExternalMissingImports(
  review: FileImportReview,
  selectedIds: ReadonlySet<string>,
): { module: string; symbols: string[]; requestedBy: string[] }[] {
  const selected = review.files.filter((file) => selectedIds.has(file.id));
  const available = new Set([...review.loadedModules, ...selected.flatMap((file) => file.modules)]);
  const missing = new Map<string, { symbols: Set<string>; requestedBy: Set<string> }>();
  for (const file of selected) {
    for (const item of file.imports) {
      if (available.has(item.module)) continue;
      const value = missing.get(item.module) ?? {
        symbols: new Set<string>(),
        requestedBy: new Set<string>(),
      };
      item.symbols.forEach((symbol) => value.symbols.add(symbol));
      value.requestedBy.add(file.id);
      missing.set(item.module, value);
    }
  }
  return [...missing].map(([module, value]) => ({
    module,
    symbols: [...value.symbols],
    requestedBy: [...value.requestedBy],
  }));
}

export function createInitialFileSelection(review: FileImportReview): Set<string> {
  const duplicateFiles = new Set(
    review.duplicateDefinitions.flatMap((duplicate) => duplicate.files),
  );
  return new Set(
    review.files
      .filter(
        (file) =>
          !file.blocked &&
          !duplicateFiles.has(file.id) &&
          !file.collisions.some((collision) => collision.kind === 'loaded-user'),
      )
      .map((file) => file.id),
  );
}

export function validateFileImportSelection(
  review: FileImportReview,
  selectedPaths: ReadonlySet<string>,
  replacementGroupKeys: ReadonlySet<string>,
): {
  files: { name: string; relativePath: string; content: string }[];
  replaceModules: string[];
  errors: string[];
} {
  const selected = review.files.filter((file) => selectedPaths.has(file.id));
  const errors: string[] = [];
  for (const file of selected) {
    if (file.blocked) errors.push(translateNow('mibEditor.cannotImport', { path: file.path }));
    for (const collision of file.collisions.filter((item) => item.kind === 'loaded-user')) {
      if (!replacementGroupKeys.has(groupKey(collision.replacementGroup ?? [collision.module]))) {
        errors.push(translateNow('mibEditor.alreadyLoadedChoose', { module: collision.module }));
      }
    }
  }
  for (const duplicate of review.duplicateDefinitions) {
    const count = duplicate.files.filter((id) => selectedPaths.has(id)).length;
    if (count !== 1)
      errors.push(translateNow('mibEditor.chooseOneDefines', { module: duplicate.module }));
  }
  const incoming = new Set(selected.flatMap((file) => file.modules));
  const replaceModules: string[] = [];
  for (const group of review.replacementGroups) {
    if (!replacementGroupKeys.has(groupKey(group))) continue;
    if (!group.every((module) => incoming.has(module))) {
      errors.push(translateNow('mibEditor.mustProvideAll', { modules: group.join(', ') }));
    } else replaceModules.push(...group);
  }
  if (selected.length === 0 && errors.length === 0)
    errors.push(translateNow('mibEditor.chooseValid'));
  return {
    files: errors.length
      ? []
      : selected.map(({ candidate }) => ({
          name: candidate.name,
          relativePath: candidate.path,
          content: candidate.text,
        })),
    replaceModules: errors.length ? [] : [...new Set(replaceModules)],
    errors: [...new Set(errors)],
  };
}

export function retainedFileReviewAction(
  handleId: string,
  status?: { handleId: string; state: string } | null,
): 'wait' | 'discard' | 'reopen' {
  if (!status || status.handleId !== handleId) return 'wait';
  if (status.state === 'done') return 'discard';
  if (['partial', 'incomplete', 'error', 'cancelled', 'expired'].includes(status.state))
    return 'reopen';
  return 'wait';
}

export type FileImportLimits = typeof FILE_IMPORT_LIMITS;

const acceptedExtensions = new Set(['', '.mib', '.my', '.smi', '.txt', '.asn1']);
const systemNames = new Set(['thumbs.db', 'desktop.ini', '.ds_store', '__macosx']);
const zipSignatures = new Set([0x04034b50, 0x06054b50, 0x08074b50]);

const normalizeSlashes = (path: string) => path.replaceAll('\\', '/').replace(/^\.\//, '');

const safePath = (path: string) => {
  const normalized = normalizeSlashes(path);
  if (!normalized || normalized.startsWith('/') || /^[a-zA-Z]:\//.test(normalized)) return null;
  const parts = normalized.split('/');
  if (parts.some((part) => part === '' || part === '.' || part === '..')) return null;
  return parts.join('/');
};

const isHiddenOrSystem = (path: string) =>
  normalizeSlashes(path)
    .split('/')
    .some((part) => part.startsWith('.') || systemNames.has(part.toLowerCase()));

const extensionOf = (path: string) => {
  const name = normalizeSlashes(path).split('/').at(-1) ?? '';
  const dot = name.lastIndexOf('.');
  return dot <= 0 ? '' : name.slice(dot).toLowerCase();
};

const readU16 = (bytes: Uint8Array, offset: number) =>
  (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8);
const readU32 = (bytes: Uint8Array, offset: number) =>
  (readU16(bytes, offset) | (readU16(bytes, offset + 2) << 16)) >>> 0;

interface ZipEntryMetadata {
  name: string;
  compressed: number;
  expanded: number;
  encrypted: boolean;
  symlink: boolean;
}

function zipMetadata(bytes: Uint8Array): ZipEntryMetadata[] {
  const result: ZipEntryMetadata[] = [];
  for (let offset = 0; offset <= bytes.length - 46; offset += 1) {
    if (readU32(bytes, offset) !== 0x02014b50) continue;
    const nameLength = readU16(bytes, offset + 28);
    const extraLength = readU16(bytes, offset + 30);
    const commentLength = readU16(bytes, offset + 32);
    const end = offset + 46 + nameLength + extraLength + commentLength;
    if (end > bytes.length) throw new Error(translateNow('mibEditor.truncatedZip'));
    const name = decodeMibBytes(bytes.subarray(offset + 46, offset + 46 + nameLength)).text;
    const madeBy = readU16(bytes, offset + 4);
    const external = readU32(bytes, offset + 38);
    const unixMode = external >>> 16;
    result.push({
      name,
      compressed: readU32(bytes, offset + 20),
      expanded: readU32(bytes, offset + 24),
      encrypted: (readU16(bytes, offset + 8) & 1) !== 0,
      symlink: madeBy >>> 8 === 3 && (unixMode & 0xf000) === 0xa000,
    });
    offset = end - 1;
  }
  if (result.length === 0) throw new Error(translateNow('mibEditor.noZipEntries'));
  return result;
}

function isZip(bytes: Uint8Array, path: string) {
  return (
    extensionOf(path) === '.zip' || (bytes.length >= 4 && zipSignatures.has(readU32(bytes, 0)))
  );
}

export function decodeMibBytes(bytes: Uint8Array): { text: string; encoding: MibTextEncoding } {
  const content =
    bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf
      ? bytes.subarray(3)
      : bytes;
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(content), encoding: 'utf-8' };
  } catch {
    return { text: new TextDecoder('latin1').decode(content), encoding: 'latin1' };
  }
}

function contentRejection(
  text: string,
  bytes: Uint8Array,
): Pick<FileImportRejection, 'reason' | 'message'> | null {
  // A plain loop: a callback per byte stalls the interface on large sources.
  let control = 0;
  for (let index = 0; index < bytes.length; index += 1) {
    const byte = bytes[index]!;
    if (byte < 9 || (byte > 13 && byte < 32)) control += 1;
  }
  if (bytes.includes(0) || control > Math.max(4, bytes.length / 50)) {
    return { reason: 'binary-content', message: translateNow('mibEditor.binaryContent') };
  }
  if (/^\s*(?:<!doctype\s+html|<html\b)/i.test(text))
    return { reason: 'html-content', message: translateNow('mibEditor.htmlResponse') };
  if (moduleHeaders(text).length === 0)
    return { reason: 'non-smi-content', message: translateNow('mibEditor.noSmiDecl') };
  return null;
}

const expandedLimitError = (limit: number) =>
  Object.assign(new Error(translateNow('mibEditor.expandedLimit', { limit })), {
    code: 'EXPANDED_LIMIT',
  });
// fflate's central-directory reader inflates into buffers of the declared size,
// so a false size truncates instead of growing; reject any total over the limit.
const unzipWorker = (bytes: Uint8Array, limits: UnzipLimits) =>
  new Promise<Record<string, Uint8Array>>((resolve, reject) => {
    unzip(bytes, (error, data) => {
      if (error) return reject(error);
      const total = Object.values(data).reduce((sum, entry) => sum + entry.length, 0);
      if (total > limits.maxExpandedBytes) reject(expandedLimitError(limits.maxExpandedBytes));
      else resolve(data);
    });
  });
const yieldToHost = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Bounds on the bytes actually inflated; the sizes declared by an archive are not trusted. */
export interface UnzipLimits {
  maxExpandedBytes: number;
}

async function unzipReactNative(
  bytes: Uint8Array,
  limits: UnzipLimits,
): Promise<Record<string, Uint8Array>> {
  const files: Record<string, Uint8Array> = {};
  let failure: unknown;
  let expanded = 0;
  const streams: Promise<void>[] = [];
  const archive = new Unzip((file) => {
    const chunks: Uint8Array[] = [];
    streams.push(
      new Promise<void>((resolve, reject) => {
        file.ondata = (error, chunk, final) => {
          if (error) {
            failure = error;
            reject(error);
            return;
          }
          expanded += chunk.length;
          if (expanded > limits.maxExpandedBytes) {
            failure = expandedLimitError(limits.maxExpandedBytes);
            chunks.length = 0;
            file.terminate();
            reject(failure);
            return;
          }
          if (chunk.length) chunks.push(chunk);
          if (final) {
            const size = chunks.reduce((sum, item) => sum + item.length, 0);
            const output = new Uint8Array(size);
            let offset = 0;
            for (const item of chunks) {
              output.set(item, offset);
              offset += item.length;
            }
            files[file.name] = output;
            resolve();
          }
        };
        try {
          file.start();
        } catch (error) {
          failure = error;
          reject(error);
        }
      }),
    );
  });
  archive.register(UnzipInflate);
  // A small compressed chunk also bounds output work for highly-compressible
  // MIB bundles. Yield before every push so React Native never requires Worker.
  const chunkBytes = 1024;
  for (let offset = 0; offset < bytes.length; offset += chunkBytes) {
    await yieldToHost();
    const end = Math.min(bytes.length, offset + chunkBytes);
    try {
      archive.push(bytes.subarray(offset, end), end === bytes.length);
    } catch (error) {
      failure ??= error;
    }
    if (failure) {
      // Settle every stream before reporting so none rejects unobserved.
      await Promise.allSettled(streams.map((stream) => Promise.race([stream, yieldToHost()])));
      throw failure;
    }
  }
  await Promise.all(streams);
  if (failure) throw failure;
  return files;
}

export type UnzipRuntime = 'worker' | 'react-native';
const detectedUnzipRuntime = (): UnzipRuntime =>
  typeof navigator !== 'undefined' && navigator.product === 'ReactNative'
    ? 'react-native'
    : 'worker';

export const unzipForRuntime = (
  bytes: Uint8Array,
  runtime: UnzipRuntime = detectedUnzipRuntime(),
  limits: UnzipLimits = FILE_IMPORT_LIMITS,
): Promise<Record<string, Uint8Array>> =>
  runtime === 'react-native' ? unzipReactNative(bytes, limits) : unzipWorker(bytes, limits);

export async function prepareFileImport(
  inputs: readonly RawSelectedFile[],
  overrides: Partial<FileImportLimits> = {},
): Promise<PreparedFileImport> {
  const limits = { ...FILE_IMPORT_LIMITS, ...overrides };
  const candidates: PreparedMibCandidate[] = [];
  const rejections: FileImportRejection[] = [];
  let totalBytes = 0;
  let seen = 0;
  const reject = (path: string, reason: FileImportRejectionReason, message: string) =>
    rejections.push({ path, reason, message });

  const usedIds = new Set<string>();
  const uniqueId = (requested: string) => {
    let id = requested;
    let suffix = 2;
    while (usedIds.has(id)) id = `${requested}#${suffix++}`;
    usedIds.add(id);
    return id;
  };
  const sources = inputs.map((input, index) => ({
    ...input,
    id: uniqueId(input.id ?? `source-${index + 1}`),
  }));

  const acceptCandidate = (
    input: RawSelectedFile & { id: string },
    path: string,
    archive?: { path: string; id: string },
    count = true,
  ) => {
    if (count) seen += 1;
    if (seen > limits.maxCandidates)
      return reject(
        path,
        'candidate-limit-exceeded',
        translateNow('mibEditor.candidateLimit', { limit: limits.maxCandidates }),
      );
    if (isHiddenOrSystem(path))
      return reject(path, 'hidden-or-system', translateNow('mibEditor.hiddenSkipped'));
    if (!acceptedExtensions.has(extensionOf(path)))
      return reject(path, 'unsupported-extension', translateNow('mibEditor.unsupportedExt'));
    if (input.bytes.length > limits.maxCandidateBytes)
      return reject(
        path,
        'candidate-too-large',
        translateNow('mibEditor.candidateBytes', { limit: limits.maxCandidateBytes }),
      );
    if (totalBytes + input.bytes.length > limits.maxExpandedBytes)
      return reject(
        path,
        'expanded-limit-exceeded',
        translateNow('mibEditor.importBytes', { limit: limits.maxExpandedBytes }),
      );
    const decoded = decodeMibBytes(input.bytes);
    const invalid = contentRejection(decoded.text, input.bytes);
    if (invalid) return reject(path, invalid.reason, invalid.message);
    totalBytes += input.bytes.length;
    candidates.push({
      id: input.id,
      name: input.name,
      relativePath: path,
      path,
      text: decoded.text,
      encoding: decoded.encoding,
      size: input.bytes.length,
      ...(archive ? { archive: archive.path, archiveId: archive.id } : {}),
    });
  };

  const expandArchive = async (input: RawSelectedFile & { id: string }, path: string) => {
    if (input.bytes.length > limits.maxCompressedArchiveBytes)
      return reject(
        path,
        'archive-too-large',
        translateNow('mibEditor.archiveBytes', { limit: limits.maxCompressedArchiveBytes }),
      );
    let metadata: ZipEntryMetadata[];
    try {
      metadata = zipMetadata(input.bytes);
    } catch (error) {
      return reject(
        path,
        'invalid-archive',
        error instanceof Error ? error.message : translateNow('mibEditor.invalidZip'),
      );
    }
    if (metadata.length + seen > limits.maxCandidates)
      return reject(
        path,
        'candidate-limit-exceeded',
        translateNow('mibEditor.candidateLimit', { limit: limits.maxCandidates }),
      );
    seen += metadata.length;
    if (metadata.some((entry) => entry.encrypted))
      return reject(path, 'encrypted-archive', translateNow('mibEditor.encryptedZip'));
    if (
      metadata.some(
        (entry) =>
          entry.expanded > 0 &&
          entry.expanded / Math.max(1, entry.compressed) > limits.maxCompressionRatio,
      )
    )
      return reject(
        path,
        'compression-ratio-exceeded',
        translateNow('mibEditor.ratioLimit', { limit: limits.maxCompressionRatio }),
      );
    const expanded = metadata.reduce((sum, entry) => sum + entry.expanded, 0);
    if (expanded > limits.maxExpandedBytes - totalBytes)
      return reject(
        path,
        'expanded-limit-exceeded',
        translateNow('mibEditor.expandedLimit', { limit: limits.maxExpandedBytes }),
      );
    let entries: Record<string, Uint8Array>;
    try {
      entries = await unzipForRuntime(input.bytes, undefined, {
        maxExpandedBytes: limits.maxExpandedBytes - totalBytes,
      });
    } catch (error) {
      const overLimit = (error as { code?: unknown })?.code === 'EXPANDED_LIMIT';
      return reject(
        path,
        overLimit ? 'expanded-limit-exceeded' : 'invalid-archive',
        error instanceof Error ? error.message : translateNow('mibEditor.invalidZip'),
      );
    }
    const metadataByName = new Map(metadata.map((entry) => [normalizeSlashes(entry.name), entry]));
    let entryIndex = 0;
    for (const [rawName, bytes] of Object.entries(entries)) {
      const ordinal = entryIndex++;
      if (ordinal > 0 && ordinal % 25 === 0) await yieldToHost();
      const entryName = safePath(rawName);
      const attributed = `${path}/${normalizeSlashes(rawName)}`;
      if (!entryName) {
        reject(attributed, 'unsafe-path', translateNow('mibEditor.traversalEntry'));
        continue;
      }
      if (rawName.endsWith('/')) continue;
      const entryPath = `${path}/${entryName}`;
      if (metadataByName.get(normalizeSlashes(rawName))?.symlink) {
        reject(entryPath, 'symlink', translateNow('mibEditor.symlinks'));
        continue;
      }
      if (isZip(bytes, entryName)) {
        reject(entryPath, 'nested-archive', translateNow('mibEditor.nestedZip'));
        continue;
      }
      acceptCandidate(
        {
          id: uniqueId(`${input.id}:entry:${ordinal}`),
          name: entryName.split('/').at(-1) ?? entryName,
          relativePath: entryPath,
          bytes,
        },
        entryPath,
        { path, id: input.id },
        false,
      );
    }
  };

  for (const input of sources) {
    const requestedPath = input.relativePath || input.name;
    const path = safePath(requestedPath);
    if (!path) {
      reject(requestedPath, 'unsafe-path', translateNow('mibEditor.traversalFile'));
      continue;
    }
    if (isHiddenOrSystem(path)) {
      reject(path, 'hidden-or-system', translateNow('mibEditor.hiddenSkipped'));
      continue;
    }
    if (isZip(input.bytes, path)) await expandArchive(input, path);
    else acceptCandidate(input, path);
  }
  return { candidates, rejections, totalBytes };
}

export type FileAcquisitionRejectionReason =
  | FileImportRejectionReason
  | 'aggregate-limit-exceeded'
  | 'directory-cycle'
  | 'directory-depth-exceeded'
  | 'read-failed';
export interface FileAcquisitionRejection {
  path: string;
  reason: FileAcquisitionRejectionReason;
  message: string;
}

export type AcquisitionResult =
  | { status: 'selected'; files: RawSelectedFile[]; rejections?: FileAcquisitionRejection[] }
  | { status: 'cancelled'; files: [] }
  | { status: 'unsupported'; files: []; message: string };

export interface AcquisitionOptions extends Partial<FileImportLimits> {
  maxDepth?: number;
}
interface AcquisitionState {
  count: number;
  bytes: number;
  rejections: FileAcquisitionRejection[];
}
let acquisitionId = 0;
const nextAcquisitionId = () =>
  `acquired-${Date.now().toString(36)}-${(++acquisitionId).toString(36)}`;

export async function acquireWithVisibleFailure(
  acquire: () => Promise<AcquisitionResult>,
  label: string,
): Promise<AcquisitionResult> {
  try {
    return await acquire();
  } catch (error) {
    return {
      status: 'selected',
      files: [],
      rejections: [
        {
          path: label,
          reason: 'read-failed',
          message: error instanceof Error ? error.message : String(error),
        },
      ],
    };
  }
}

const acquisitionLimits = (options: AcquisitionOptions = {}) => ({
  ...FILE_IMPORT_LIMITS,
  maxDepth: 32,
  ...options,
});

function reserveAcquisition(
  path: string,
  size: number | undefined,
  state: AcquisitionState,
  limits: ReturnType<typeof acquisitionLimits>,
) {
  const reject = (reason: FileAcquisitionRejectionReason, message: string) => {
    state.rejections.push({ path, reason, message });
    return false;
  };
  if (isHiddenOrSystem(path))
    return reject('hidden-or-system', translateNow('mibEditor.hiddenSkipped'));
  const extension = extensionOf(path);
  if (!acceptedExtensions.has(extension) && extension !== '.zip')
    return reject('unsupported-extension', translateNow('mibEditor.unsupportedExt'));
  const byteLimit =
    extension === '.zip' ? limits.maxCompressedArchiveBytes : limits.maxCandidateBytes;
  if (size !== undefined && size > byteLimit)
    return reject(
      extension === '.zip' ? 'archive-too-large' : 'candidate-too-large',
      translateNow('mibEditor.fileBytes', { limit: byteLimit }),
    );
  if (state.count >= limits.maxCandidates)
    return reject(
      'candidate-limit-exceeded',
      translateNow('mibEditor.selectionCandidates', { limit: limits.maxCandidates }),
    );
  state.count += 1;
  if (size !== undefined && state.bytes + size > limits.maxExpandedBytes)
    return reject(
      'aggregate-limit-exceeded',
      translateNow('mibEditor.selectionBytes', { limit: limits.maxExpandedBytes }),
    );
  if (size !== undefined) state.bytes += size;
  return true;
}

function validateReadBytes(
  path: string,
  bytes: Uint8Array,
  declaredSize: number | undefined,
  state: AcquisitionState,
  limits: ReturnType<typeof acquisitionLimits>,
) {
  const byteLimit =
    extensionOf(path) === '.zip' ? limits.maxCompressedArchiveBytes : limits.maxCandidateBytes;
  if (bytes.length > byteLimit) {
    state.rejections.push({
      path,
      reason: extensionOf(path) === '.zip' ? 'archive-too-large' : 'candidate-too-large',
      message: translateNow('mibEditor.fileBytes', { limit: byteLimit }),
    });
    return false;
  }
  const additional = Math.max(0, bytes.length - (declaredSize ?? 0));
  if (state.bytes + additional > limits.maxExpandedBytes) {
    state.rejections.push({
      path,
      reason: 'aggregate-limit-exceeded',
      message: translateNow('mibEditor.selectionBytes', { limit: limits.maxExpandedBytes }),
    });
    return false;
  }
  state.bytes += additional;
  return true;
}

async function readSelectedFile(
  file: File,
  path: string,
  state: AcquisitionState,
  limits: ReturnType<typeof acquisitionLimits>,
) {
  if (!reserveAcquisition(path, file.size, state, limits)) return null;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!validateReadBytes(path, bytes, file.size, state, limits)) return null;
    return { id: nextAcquisitionId(), name: file.name, relativePath: path, bytes };
  } catch (error) {
    state.rejections.push({
      path,
      reason: 'read-failed',
      message: error instanceof Error ? error.message : translateNow('mibEditor.couldNotRead'),
    });
    return null;
  }
}

async function browserFiles(
  files: FileList | readonly File[],
  limits: ReturnType<typeof acquisitionLimits>,
  state: AcquisitionState,
): Promise<RawSelectedFile[]> {
  const output: RawSelectedFile[] = [];
  for (const file of Array.from(files)) {
    const path = ('webkitRelativePath' in file && file.webkitRelativePath) || file.name;
    const selected = await readSelectedFile(file, path, state, limits);
    if (selected) output.push(selected);
  }
  return output;
}

async function inputPicker(
  directory: boolean,
  owner: Document = document,
  options: AcquisitionOptions = {},
): Promise<AcquisitionResult> {
  return new Promise((resolve) => {
    const input = owner.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = '.mib,.my,.smi,.txt,.asn1,.zip';
    if (directory) input.setAttribute('webkitdirectory', '');
    input.style.display = 'none';
    owner.body?.appendChild(input);
    let settled = false;
    let readingSelection = false;
    let focusTimer: ReturnType<typeof setTimeout> | undefined;
    const window = owner.defaultView;
    const clearFocusTimer = () => {
      if (focusTimer !== undefined) clearTimeout(focusTimer);
      focusTimer = undefined;
    };
    const cleanup = () => {
      clearFocusTimer();
      input.removeEventListener('change', onSelection);
      input.removeEventListener('input', onSelection);
      input.removeEventListener('cancel', onCancel);
      window?.removeEventListener('focus', onFocus);
      input.remove();
    };
    const finish = (result: AcquisitionResult) => {
      if (!settled) {
        settled = true;
        cleanup();
        resolve(result);
      }
    };
    const onSelection = () => {
      if (settled || readingSelection) return;
      readingSelection = true;
      clearFocusTimer();
      const state: AcquisitionState = { count: 0, bytes: 0, rejections: [] };
      void browserFiles(input.files ?? [], acquisitionLimits(options), state)
        .then((files) =>
          finish(
            files.length || state.rejections.length
              ? {
                  status: 'selected',
                  files,
                  ...(state.rejections.length ? { rejections: state.rejections } : {}),
                }
              : { status: 'cancelled', files: [] },
          ),
        )
        .catch((error) =>
          finish({
            status: 'selected',
            files: [],
            rejections: [
              {
                path: directory
                  ? translateNow('mibEditor.folderPicker')
                  : translateNow('mibEditor.filePicker'),
                reason: 'read-failed',
                message: error instanceof Error ? error.message : String(error),
              },
            ],
          }),
        );
    };
    const onCancel = () => finish({ status: 'cancelled', files: [] });
    const onFocus = () => {
      clearFocusTimer();
      focusTimer = setTimeout(() => {
        focusTimer = undefined;
        if (!settled && !readingSelection && !input.files?.length) onCancel();
      }, 1_000);
    };
    input.addEventListener('change', onSelection);
    input.addEventListener('input', onSelection);
    input.addEventListener('cancel', onCancel);
    window?.addEventListener('focus', onFocus);
    input.click();
  });
}

export const pickWebFiles = (owner?: Document, options?: AcquisitionOptions) =>
  inputPicker(false, owner, options);
export const pickWebDirectory = (owner?: Document, options?: AcquisitionOptions) =>
  inputPicker(true, owner, options);

interface LegacyEntry {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  file?: (ok: (file: File) => void, fail?: (error: unknown) => void) => void;
  createReader?: () => {
    readEntries: (ok: (entries: LegacyEntry[]) => void, fail?: (error: unknown) => void) => void;
  };
}

const legacyFile = (entry: LegacyEntry) =>
  new Promise<File>((resolve, reject) => entry.file?.(resolve, reject));
const legacyEntries = (reader: ReturnType<NonNullable<LegacyEntry['createReader']>>) =>
  new Promise<LegacyEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));

async function walkLegacy(
  entry: LegacyEntry,
  parent: string,
  output: RawSelectedFile[],
  state: AcquisitionState,
  limits: ReturnType<typeof acquisitionLimits>,
) {
  const path = parent ? `${parent}/${entry.name}` : entry.name;
  if (entry.isFile) {
    const file = await legacyFile(entry);
    const selected = await readSelectedFile(file, path, state, limits);
    if (selected) output.push(selected);
  } else if (entry.isDirectory && entry.createReader) {
    const reader = entry.createReader();
    for (;;) {
      const children = await legacyEntries(reader);
      if (children.length === 0) break;
      for (const child of children) await walkLegacy(child, path, output, state, limits);
    }
  }
}

type FsHandle = {
  kind: 'file' | 'directory';
  name: string;
  getFile?: () => Promise<File>;
  values?: () => AsyncIterable<FsHandle>;
};
async function walkHandle(
  handle: FsHandle,
  parent: string,
  output: RawSelectedFile[],
  state: AcquisitionState,
  limits: ReturnType<typeof acquisitionLimits>,
) {
  const path = parent ? `${parent}/${handle.name}` : handle.name;
  if (handle.kind === 'file' && handle.getFile) {
    const file = await handle.getFile();
    const selected = await readSelectedFile(file, path, state, limits);
    if (selected) output.push(selected);
  } else if (handle.kind === 'directory' && handle.values) {
    for await (const child of handle.values()) await walkHandle(child, path, output, state, limits);
  }
}

export async function collectWebDataTransfer(
  dataTransfer: DataTransfer,
  options: AcquisitionOptions = {},
): Promise<AcquisitionResult> {
  const output: RawSelectedFile[] = [];
  const state: AcquisitionState = { count: 0, bytes: 0, rejections: [] };
  const limits = acquisitionLimits(options);
  for (const item of Array.from(dataTransfer.items ?? [])) {
    const modern = (
      item as DataTransferItem & { getAsFileSystemHandle?: () => Promise<FsHandle | null> }
    ).getAsFileSystemHandle;
    if (modern) {
      const handle = await modern.call(item);
      if (handle) await walkHandle(handle, '', output, state, limits);
      continue;
    }
    const legacy = (
      item as DataTransferItem & { webkitGetAsEntry?: () => LegacyEntry | null }
    ).webkitGetAsEntry?.();
    if (legacy) {
      await walkLegacy(legacy, '', output, state, limits);
      continue;
    }
    const file = item.getAsFile?.();
    if (file) output.push(...(await browserFiles([file], limits, state)));
  }
  if (output.length === 0 && dataTransfer.files?.length)
    output.push(...(await browserFiles(dataTransfer.files, limits, state)));
  return output.length
    ? {
        status: 'selected',
        files: output,
        ...(state.rejections.length ? { rejections: state.rejections } : {}),
      }
    : state.rejections.length
      ? { status: 'selected', files: [], rejections: state.rejections }
      : { status: 'cancelled', files: [] };
}

export interface NativePickerDependencies {
  pick: () => Promise<{
    canceled: boolean;
    assets: { name: string; uri: string; size?: number }[];
  }>;
  readBytes: (uri: string) => Promise<Uint8Array>;
}

export async function pickNativeFiles(
  dependencies: NativePickerDependencies,
  options: AcquisitionOptions = {},
): Promise<AcquisitionResult> {
  const result = await dependencies.pick();
  if (result.canceled || result.assets.length === 0) return { status: 'cancelled', files: [] };
  const files: RawSelectedFile[] = [];
  const state: AcquisitionState = { count: 0, bytes: 0, rejections: [] };
  const limits = acquisitionLimits(options);
  for (const asset of result.assets) {
    if (!reserveAcquisition(asset.name, asset.size, state, limits)) continue;
    let bytes: Uint8Array;
    try {
      bytes = await dependencies.readBytes(asset.uri);
    } catch (error) {
      state.rejections.push({
        path: asset.name,
        reason: 'read-failed',
        message: error instanceof Error ? error.message : translateNow('mibEditor.couldNotRead'),
      });
      continue;
    }
    if (!validateReadBytes(asset.name, bytes, asset.size, state, limits)) continue;
    files.push({ id: nextAcquisitionId(), name: asset.name, relativePath: asset.name, bytes });
  }
  return {
    status: 'selected',
    files,
    ...(state.rejections.length ? { rejections: state.rejections } : {}),
  };
}

export interface NativeDirectoryDependencies {
  requestDirectory: () => Promise<string | null>;
  list: (
    uri: string,
  ) => Promise<{ uri: string; name: string; directory: boolean; size?: number }[]>;
  readBytes: (uri: string) => Promise<Uint8Array>;
}

export async function pickNativeDirectory(
  platform: 'android' | 'ios',
  dependencies: NativeDirectoryDependencies,
  options: AcquisitionOptions = {},
): Promise<AcquisitionResult> {
  if (platform === 'ios')
    return { status: 'unsupported', files: [], message: translateNow('mibEditor.iosNoFolders') };
  const root = await dependencies.requestDirectory();
  if (!root) return { status: 'cancelled', files: [] };
  const files: RawSelectedFile[] = [];
  const state: AcquisitionState = { count: 0, bytes: 0, rejections: [] };
  const limits = acquisitionLimits(options);
  const visited = new Set<string>();
  const walk = async (uri: string, parent: string, depth: number): Promise<void> => {
    if (visited.has(uri)) {
      state.rejections.push({
        path: parent || uri,
        reason: 'directory-cycle',
        message: translateNow('mibEditor.alreadyVisited'),
      });
      return;
    }
    if (depth > limits.maxDepth) {
      state.rejections.push({
        path: parent || uri,
        reason: 'directory-depth-exceeded',
        message: translateNow('mibEditor.dirDepth', { limit: limits.maxDepth }),
      });
      return;
    }
    visited.add(uri);
    let entries: Awaited<ReturnType<NativeDirectoryDependencies['list']>>;
    try {
      entries = await dependencies.list(uri);
    } catch (error) {
      state.rejections.push({
        path: parent || uri,
        reason: 'read-failed',
        message: error instanceof Error ? error.message : translateNow('mibEditor.couldNotList'),
      });
      return;
    }
    for (const entry of entries) {
      const path = parent ? `${parent}/${entry.name}` : entry.name;
      if (isHiddenOrSystem(path)) {
        state.rejections.push({
          path,
          reason: 'hidden-or-system',
          message: translateNow('mibEditor.hiddenSkipped'),
        });
        continue;
      }
      if (entry.directory) await walk(entry.uri, path, depth + 1);
      else if (reserveAcquisition(path, entry.size, state, limits)) {
        let bytes: Uint8Array;
        try {
          bytes = await dependencies.readBytes(entry.uri);
        } catch (error) {
          state.rejections.push({
            path,
            reason: 'read-failed',
            message:
              error instanceof Error ? error.message : translateNow('mibEditor.couldNotRead'),
          });
          continue;
        }
        if (!validateReadBytes(path, bytes, entry.size, state, limits)) continue;
        files.push({ id: nextAcquisitionId(), name: entry.name, relativePath: path, bytes });
      }
    }
  };
  await walk(root, '', 0);
  return files.length || state.rejections.length
    ? {
        status: 'selected',
        files,
        ...(state.rejections.length ? { rejections: state.rejections } : {}),
      }
    : { status: 'cancelled', files: [] };
}
