/// <reference path="./net-snmp.d.ts" />
import snmp from 'net-snmp';
import type { ModuleStore } from 'net-snmp';
import type { ParseDiagnostic } from './diagnostics';
import { definedModuleNames, maskSmi, moduleHeaders } from './mask';
import { normalizeMibSource } from './normalize';
import { OidIndex } from './oid-index';
import { BASE_MIBS } from './base-mibs.generated';
import type {
  ImportResult,
  MibFilesInspection,
  MibTextFile,
  ModuleDependency,
  ModuleInfo,
  ModuleTreeNode,
  ModuleView,
} from './types';

/** A retained source document whose modules are already compiled. */
export interface CompiledDocument {
  /** Original text; normalization is applied only to what the parser sees. */
  content: string;
  modules: string[];
  diagnostics: ParseDiagnostic[];
}

/** JSON-safe compiled modules that can cross a worker boundary and be installed without parsing. */
export interface CompiledMibs {
  documents: CompiledDocument[];
  symbols: Record<string, Record<string, unknown>>;
  /** MACRO definitions introduced by user modules. */
  macros: Record<string, unknown>;
}

export interface ImportOptions {
  /** What to do with definitions that are already loaded (or repeated in the batch). */
  existing?: 'reject' | 'skip';
  /** Called once per input file that reached a final outcome. */
  onFile?: (completed: number, name: string) => void;
}

/** The parts of net-snmp's private parser state this store manages. */
interface ParserInternals {
  Modules: Record<string, Record<string, unknown>>;
  MACROS: string[];
  CharBuffer: { Table: object; ModuleName: object };
  SymbolBuffer: object;
  ParseModule(name: string, content: string): void;
  ParseLine(name: string, line: string, row: number): void;
  Serialize(): void;
  [macro: string]: unknown;
}

const internals = (store: ModuleStore) => store.parser as unknown as ParserInternals;

/** Lines handed to the parser between two cooperative yield points. */
const RESUMABLE_LINES = 1_000;

let baseSnapshot:
  | { modules: ParserInternals['Modules']; macros: Record<string, unknown>; hints: Record<string, string> }
  | undefined;

/** The bundled base corpus is compiled once per process and shared read-only. */
function compiledBase() {
  if (baseSnapshot) return baseSnapshot;
  const store = snmp.createModuleStore({ baseModules: [] });
  for (const mib of BASE_MIBS) {
    try {
      store.parser.ParseModule(mib.name, mib.content);
    } catch {
      /* a base module failing to parse is non-fatal; others still load */
    }
  }
  store.parser.Serialize();
  const parser = internals(store);
  baseSnapshot = {
    modules: { ...parser.Modules },
    macros: Object.fromEntries(parser.MACROS.map((name) => [name, parser[name]])),
    hints: Object.assign({}, ...BASE_MIBS.map((mib) => displayHints(mib.content))),
  };
  return baseSnapshot;
}

interface PlannedFile {
  file: MibTextFile;
  diagnostics: ParseDiagnostic[];
  documents: { module: string; content: string }[];
  imports: ParsedImport[];
  failed: boolean;
}

interface ParsedImport {
  module: string;
  symbols: string[];
}

/** Read the simple token grammar of an SMI IMPORTS clause without invoking net-snmp. */
function parseImports(content: string): ParsedImport[] {
  content = maskSmi(content);
  const imports: ParsedImport[] = [];
  for (const clause of content.matchAll(/\bIMPORTS\b([\s\S]*?);/gi)) {
    const tokens = clause[1]?.replace(/--[^\r\n]*/g, '').match(/[A-Za-z][A-Za-z0-9-]*|,/g);
    if (!tokens) continue;
    let symbols: string[] = [];
    for (let index = 0; index < tokens.length; index += 1) {
      const token = tokens[index]!;
      if (token === ',') continue;
      if (token.toUpperCase() !== 'FROM') {
        symbols.push(token);
        continue;
      }
      const module = tokens[index + 1];
      if (module && module !== ',') {
        imports.push({ module, symbols });
        index += 1;
      }
      symbols = [];
    }
  }
  return imports;
}

export function definedModules(content: string): Set<string> {
  return new Set(definedModuleNames(content));
}

function displayHints(content: string): Record<string, string> {
  const hints: Record<string, string> = {};
  const masked = maskSmi(content);
  const syntax = /\bSYNTAX\b/gi;
  for (const match of masked.matchAll(
    /\b([A-Za-z][A-Za-z0-9-]*)\s*::=\s*TEXTUAL-CONVENTION\b/gi,
  )) {
    // A convention's clauses end at its own SYNTAX; searching further would borrow
    // the DISPLAY-HINT of a later convention.
    const start = match.index + match[0].length;
    syntax.lastIndex = start;
    const end = syntax.exec(masked)?.index ?? masked.length;
    const clause = /\bDISPLAY-HINT\b/i.exec(masked.slice(start, end));
    if (!clause) continue;
    const hint = /^DISPLAY-HINT\s+"([^"]+)"/i.exec(content.slice(start + clause.index, end));
    if (hint?.[1]) hints[match[1]!] = hint[1];
  }
  return hints;
}

function splitModuleTexts(content: string): { module: string; content: string }[] {
  const headers = moduleHeaders(maskSmi(content));
  return headers.map((header, index) => ({
    module: header.name,
    content: content.slice(header.index, headers[index + 1]?.index ?? content.length),
  }));
}

/** Dependency-first order; strongly-connected members remain adjacent and are
 * all registered before the single Serialize pass resolves their references. */
function orderModuleTexts(
  documents: { module: string; content: string }[],
): { module: string; content: string }[] {
  const byModule = new Map(documents.map((document) => [document.module, document]));
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const ordered: { module: string; content: string }[] = [];
  const visit = (module: string): void => {
    if (visited.has(module) || visiting.has(module)) return;
    visiting.add(module);
    const document = byModule.get(module);
    for (const dependency of parseImports(document?.content ?? '')) {
      const isOidDependency = dependency.symbols.some((symbol) =>
        new RegExp(`::=\\s*\\{\\s*${symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(
          document?.content ?? '',
        ),
      );
      // net-snmp resolves OIDs while compiling each module. Type references
      // can remain symbolic, so hard OID providers determine SCC order.
      if (isOidDependency && byModule.has(dependency.module)) visit(dependency.module);
    }
    visiting.delete(module);
    visited.add(module);
    if (document) ordered.push(document);
  };
  for (const document of documents) visit(document.module);
  return ordered;
}

/**
 * Wraps node-net-snmp's ModuleStore with what it lacks:
 *  - parsing MIBs from raw text (any platform — no fs)
 *  - unload (rebuild from retained sources)
 *  - an OID tree index for browsing/search/name-resolution
 *
 * Parsing from text mirrors ModuleStore.loadFromFile, which is just
 * fs.readFileSync + parser.ParseModule (verified against 3.26.3). We create the
 * store with NO base modules and load the base set from the bundled BASE_MIBS
 * corpus via ParseModule, because net-snmp's own loadBaseModules() uses
 * fs.readFileSync — which does not exist in React Native.
 */
export class MibStore {
  private store!: ModuleStore;
  private baseModuleNames!: Set<string>;
  /** Retained original sources of user-loaded MIBs, keyed by module name. */
  private sources = new Map<string, string>();
  /** Normalization diagnostics, keyed by retained source. */
  private diagnostics = new Map<string, ParseDiagnostic[]>();
  /** Persisted documents that could not be restored; kept so they are never deleted. */
  private unrestored: { name: string; content: string }[] = [];
  readonly index = new OidIndex();

  constructor(options: { deferIndex?: boolean } = {}) {
    this.resetStore();
    if (!options.deferIndex) this.reindex();
  }

  private resetStore(): void {
    const base = compiledBase();
    this.store = snmp.createModuleStore({ baseModules: [] });
    const parser = internals(this.store);
    Object.assign(parser.Modules, base.modules);
    for (const [name, definition] of Object.entries(base.macros)) {
      parser[name] = definition;
      parser.MACROS.push(name);
    }
    this.baseModuleNames = new Set(Object.keys(base.modules));
  }

  /**
   * Parse one or more MIB texts. Every file is recovered with the same
   * deterministic normalization; a defective file is reported and left out
   * while the others still load. Already loaded modules are never redefined.
   */
  importTexts(files: MibTextFile[], options: ImportOptions = {}): ImportResult {
    const steps = this.importSteps(files, options);
    for (;;) {
      const step = steps.next();
      if (step.done) return step.value;
    }
  }

  /**
   * Cooperative variant for hosts without a parser worker. Call it on a staged
   * store (see fork): a cancelled import leaves that store incomplete.
   */
  async importTextsResumable(
    files: MibTextFile[],
    options: ImportOptions & { yieldToHost?: () => Promise<void>; isCancelled?: () => boolean } = {},
  ): Promise<ImportResult> {
    const pause =
      options.yieldToHost ?? (() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
    const steps = this.importSteps(files, options);
    for (;;) {
      if (options.isCancelled?.()) throw new Error('Parser job cancelled');
      const step = steps.next();
      if (step.done) return step.value;
      await pause();
    }
  }

  private *importSteps(
    files: MibTextFile[],
    options: ImportOptions,
  ): Generator<undefined, ImportResult> {
    const existing = options.existing ?? 'reject';
    const loaded: string[] = [];
    const errors: ImportResult['errors'] = [];
    const diagnostics: ParseDiagnostic[] = [];
    const plan: PlannedFile[] = [];
    let completed = 0;
    const done = (entry: PlannedFile) => options.onFile?.(++completed, entry.file.name);
    const fail = (
      entry: PlannedFile,
      message: string,
      extra: Partial<ImportResult['errors'][number]> = {},
    ) => {
      entry.failed = true;
      errors.push({ name: entry.file.name, code: 'MIB_PARSE_FAILED', message, ...extra });
      diagnostics.push({ severity: 'error', file: entry.file.name, message });
      done(entry);
    };

    for (const file of files) {
      const normalized = normalizeMibSource(file);
      diagnostics.push(...normalized.diagnostics);
      const entry: PlannedFile = {
        file,
        diagnostics: normalized.diagnostics,
        documents: splitModuleTexts(normalized.content),
        imports: parseImports(normalized.content),
        failed: false,
      };
      plan.push(entry);
      if (entry.documents.length === 0) fail(entry, 'no MIB module definition found in file');
      else if (
        entry.documents.some(({ content }) => !/\bEND\s*$/i.test(maskSmi(content).trim()))
      )
        fail(entry, 'MIB module definition has no terminating END statement');
      yield;
    }

    const owners = new Map<string, PlannedFile[]>();
    for (const entry of plan) {
      if (entry.failed) continue;
      for (const { module } of entry.documents)
        owners.set(module, [...(owners.get(module) ?? []), entry]);
    }
    if (existing === 'reject') {
      for (const [module, entries] of owners) {
        if (entries.length < 2) continue;
        const names = entries.map((entry) => entry.file.name).join(', ');
        const message = `duplicate module definition ${module}: ${names}`;
        errors.push({ name: names, code: 'MIB_PARSE_FAILED', message });
        diagnostics.push({ severity: 'error', file: names, module, message });
        for (const entry of new Set(entries)) {
          if (!entry.failed) done(entry);
          entry.failed = true;
        }
      }
    }
    const claimed = new Set(Object.keys(internals(this.store).Modules));
    for (const entry of plan) {
      if (entry.failed) continue;
      const taken = entry.documents.filter(({ module }) => claimed.has(module));
      if (taken.length > 0 && existing === 'reject') {
        const names = taken.map(({ module }) => module).join(', ');
        fail(
          entry,
          `${names} ${taken.length > 1 ? 'are' : 'is'} already loaded; unload it first or review the file to replace it`,
          { code: 'MIB_ALREADY_LOADED' },
        );
        continue;
      }
      entry.documents = entry.documents.filter(({ module }) => !claimed.has(module));
      for (const { module } of entry.documents) claimed.add(module);
    }

    const available = new Set(Object.keys(internals(this.store).Modules));
    const batch = new Set(plan.flatMap((entry) => entry.documents.map(({ module }) => module)));
    for (const entry of plan) {
      if (entry.failed) continue;
      const missingImports = entry.imports.filter(
        (item) => !available.has(item.module) && !batch.has(item.module),
      );
      if (missingImports.length === 0) continue;
      const list = missingImports
        .map(({ module, symbols }) => `${module} (${symbols.join(', ')})`)
        .join('; ');
      fail(entry, `Import dependencies first: ${list}`, {
        code: 'MIB_MISSING_IMPORTS',
        missingImports,
      });
    }
    // Files that depend on a rejected batch member cannot compile either.
    const unmet = (entry: PlannedFile) => {
      const providers = new Set(
        plan.flatMap((other) => (other.failed ? [] : other.documents.map(({ module }) => module))),
      );
      return entry.imports.find(
        (item) => !available.has(item.module) && !providers.has(item.module),
      );
    };
    for (let changed = true; changed; ) {
      changed = false;
      for (const entry of plan) {
        if (entry.failed) continue;
        const missing = unmet(entry);
        if (!missing) continue;
        fail(entry, `depends on ${missing.module}, which could not be imported`);
        changed = true;
      }
    }

    const pending = plan.filter((entry) => !entry.failed && entry.documents.length > 0);
    const accept = (entry: PlannedFile, added: Set<string>) => {
      const modules = entry.documents.map(({ module }) => module).filter((m) => added.has(m));
      if (modules.length === 0) return fail(entry, 'no MIB module definition found in file');
      for (const module of modules) {
        this.sources.set(module, entry.file.content);
        loaded.push(module);
      }
      this.diagnostics.set(entry.file.content, entry.diagnostics);
      done(entry);
    };
    if (pending.length > 0) {
      const ordered = orderModuleTexts(pending.flatMap((entry) => entry.documents));
      try {
        const added = yield* this.compile(ordered);
        for (const entry of pending) accept(entry, added);
      } catch {
        // Isolate the defective file(s) so the rest of the batch still loads.
        const rank = new Map(ordered.map(({ module }, index) => [module, index]));
        const position = (entry: PlannedFile) =>
          Math.max(...entry.documents.map(({ module }) => rank.get(module)!));
        for (const entry of [...pending].sort((a, b) => position(a) - position(b))) {
          const missing = unmet(entry);
          if (missing) {
            fail(entry, `depends on ${missing.module}, which could not be imported`);
            continue;
          }
          try {
            accept(entry, yield* this.compile(entry.documents));
          } catch (e) {
            fail(entry, (e as Error).message ?? String(e));
          }
          yield;
        }
      }
    }
    if (loaded.length > 0) this.reindex();
    return { loaded, errors, ...(diagnostics.length > 0 ? { diagnostics } : {}) };
  }

  /** Compile module texts as one unit; on failure the store is left unchanged. */
  private *compile(
    documents: { module: string; content: string }[],
  ): Generator<undefined, Set<string>> {
    const parser = internals(this.store);
    const before = new Set(Object.keys(parser.Modules));
    const macros = parser.MACROS.length;
    const added = () => Object.keys(parser.Modules).filter((name) => !before.has(name));
    try {
      for (const document of documents) {
        parser.ParseModule(document.module, '');
        const lines = document.content.split('\n');
        for (let row = 0; row < lines.length; row += 1) {
          parser.ParseLine(document.module, lines[row]!, row);
          if ((row + 1) % RESUMABLE_LINES === 0) yield;
        }
        yield;
      }
      parser.Serialize();
      // The parser registers a phantom empty module (even named "undefined")
      // for unparseable input; prune those instead of reporting them loaded.
      for (const name of added()) {
        if (name === 'undefined' || Object.keys(parser.Modules[name]!).length === 0)
          delete parser.Modules[name];
      }
      return new Set(added());
    } catch (error) {
      for (const name of added()) delete parser.Modules[name];
      parser.MACROS.length = macros;
      throw error;
    } finally {
      // Serialize() re-reads every retained table, so drop what is compiled.
      parser.CharBuffer.Table = {};
      parser.CharBuffer.ModuleName = {};
      parser.SymbolBuffer = {};
    }
  }

  /**
   * Restore persisted documents. Anything that cannot be loaded is retained so
   * that a later persist never deletes it.
   */
  restore(rows: { name: string; content: string }[]): ImportResult {
    const result = this.importTexts(rows, { existing: 'skip' });
    const kept = new Set(this.sources.values());
    this.unrestored = rows
      .filter((row) => !kept.has(row.content))
      .map(({ name, content }) => ({ name, content }));
    return result;
  }

  /** Unrestored documents that no explicit import has superseded yet. */
  unrestoredDocuments(): { name: string; content: string }[] {
    const loaded = new Set(Object.keys(internals(this.store).Modules));
    return this.unrestored.filter((document) => {
      const modules = [...definedModules(document.content)];
      return modules.length === 0 || modules.some((module) => !loaded.has(module));
    });
  }

  exportCompiled(moduleNames: readonly string[] = this.userModuleNames()): CompiledMibs {
    const parser = internals(this.store);
    const base = compiledBase();
    const documents = new Map<string, CompiledDocument>();
    const symbols: CompiledMibs['symbols'] = {};
    for (const module of moduleNames) {
      const content = this.sources.get(module);
      if (content === undefined) continue;
      const document = documents.get(content) ?? {
        content,
        modules: [],
        diagnostics: this.diagnostics.get(content) ?? [],
      };
      document.modules.push(module);
      documents.set(content, document);
      symbols[module] = parser.Modules[module]!;
    }
    return {
      documents: [...documents.values()],
      symbols,
      macros: Object.fromEntries(
        parser.MACROS.filter((name) => !(name in base.macros)).map((name) => [name, parser[name]]),
      ),
    };
  }

  /** Install modules compiled elsewhere (worker or another store) without parsing. */
  installCompiled(compiled: CompiledMibs): string[] {
    const parser = internals(this.store);
    const installed: string[] = [];
    for (const [name, definition] of Object.entries(compiled.macros)) {
      parser[name] = definition;
      if (!parser.MACROS.includes(name)) parser.MACROS.push(name);
    }
    for (const document of compiled.documents) {
      for (const module of document.modules) {
        if (this.baseModuleNames.has(module))
          throw new Error(`${module} is a base module and cannot be replaced`);
        parser.Modules[module] = compiled.symbols[module]!;
        this.sources.set(module, document.content);
        installed.push(module);
      }
      this.diagnostics.set(document.content, document.diagnostics);
    }
    this.reindex();
    return installed;
  }

  /** Drop user modules (and nothing else) from this store. */
  remove(moduleNames: Iterable<string>): void {
    const parser = internals(this.store);
    let removed = false;
    for (const module of moduleNames) {
      if (!this.sources.delete(module)) continue;
      delete parser.Modules[module];
      removed = true;
    }
    if (removed) this.reindex();
  }

  /** User modules that import, directly or transitively, from any of the given modules. */
  dependents(moduleName: string): string[] {
    const removed = new Set(this.replacementGroup(moduleName) ?? [moduleName]);
    const found: string[] = [];
    for (let changed = true; changed; ) {
      changed = false;
      for (const [module, content] of this.sources) {
        if (removed.has(module)) continue;
        const normalized = normalizeMibSource({ name: module, content }).content;
        if (!parseImports(normalized).some((item) => removed.has(item.module))) continue;
        for (const peer of this.replacementGroup(module) ?? [module]) {
          if (removed.has(peer)) continue;
          removed.add(peer);
          found.push(peer);
          changed = true;
        }
      }
    }
    return found.sort();
  }

  /** Analyze a prospective batch using only its text and current metadata. */
  /**
   * Whether any file imports a module that is neither loaded nor part of the batch,
   * judged from the text as written. Far cheaper than {@link inspectFiles}.
   */
  hasExternalImports(files: MibTextFile[]): boolean {
    const known = new Set([
      ...this.listModules().map((module) => module.name),
      ...files.flatMap((file) => [...definedModules(file.content)]),
    ]);
    return files.some((file) => parseImports(file.content).some((item) => !known.has(item.module)));
  }

  inspectFiles(input: MibTextFile[]): MibFilesInspection {
    const notes: ParseDiagnostic[][] = [];
    const files = input.map((file) => {
      const { diagnostics, ...normalized } = normalizeMibSource(file);
      notes.push(diagnostics);
      return normalized;
    });
    const loaded = new Map(this.listModules().map((module) => [module.name, module]));
    const definitions = new Map<string, string[]>();
    for (const file of files) {
      for (const { module } of splitModuleTexts(file.content)) {
        const owners = definitions.get(module) ?? [];
        owners.push(file.name);
        definitions.set(module, owners);
      }
    }
    const batchModules = new Set(definitions.keys());
    const duplicateDefinitions = [...definitions]
      .filter(([, owners]) => owners.length > 1)
      .map(([module, owners]) => ({ module, files: owners }));
    const external = new Map<string, { symbols: Set<string>; requestedBy: Set<string> }>();
    const inspectedFiles = files.map((file, fileIndex) => {
      const modules = [...definedModules(file.content)];
      const imports = parseImports(file.content).map((item) => {
        const isExternal = !loaded.has(item.module) && !batchModules.has(item.module);
        if (isExternal) {
          const aggregate = external.get(item.module) ?? {
            symbols: new Set<string>(),
            requestedBy: new Set<string>(),
          };
          item.symbols.forEach((symbol) => aggregate.symbols.add(symbol));
          aggregate.requestedBy.add(file.name);
          external.set(item.module, aggregate);
        }
        return { ...item, external: isExternal };
      });
      const collisions = modules.flatMap((module) => {
        const result: {
          module: string;
          kind: 'base' | 'loaded-user' | 'batch-duplicate';
          replacementGroup?: string[];
        }[] = [];
        const existing = loaded.get(module);
        if (existing) {
          const source = this.sources.get(module);
          const replacementGroup = source
            ? [...this.sources].filter(([, content]) => content === source).map(([name]) => name)
            : undefined;
          result.push({
            module,
            kind: existing.isBase ? 'base' : 'loaded-user',
            ...(replacementGroup ? { replacementGroup } : {}),
          });
        }
        if ((definitions.get(module)?.length ?? 0) > 1) {
          result.push({ module, kind: 'batch-duplicate' });
        }
        return result;
      });
      const errors = modules.length === 0 ? ['No MIB module definition found'] : [];
      return {
        name: file.name,
        ...(file.relativePath ? { relativePath: file.relativePath } : {}),
        modules,
        imports,
        warnings: notes[fileIndex]!.map((diagnostic) => diagnostic.message),
        errors,
        collisions,
      };
    });
    return {
      files: inspectedFiles,
      duplicateDefinitions,
      externalMissingImports: [...external].map(([module, value]) => ({
        module,
        symbols: [...value.symbols],
        requestedBy: [...value.requestedBy],
      })),
      replacementGroups: [...new Set(this.sources.values())].map((source) => ({
        modules: [...this.sources]
          .filter(([, content]) => content === source)
          .map(([module]) => module),
      })),
    };
  }

  /** Replace loaded user modules by building an isolated candidate catalog. */
  replaceTexts(files: MibTextFile[], replaceModules: string[]): ImportResult {
    const requested = new Set(replaceModules);
    for (const moduleName of [...requested]) {
      if (this.baseModuleNames.has(moduleName)) {
        throw new Error(`${moduleName} is a base module and cannot be replaced`);
      }
      if (!this.sources.has(moduleName)) {
        throw new Error(`${moduleName} is not a loaded user module`);
      }
      const source = this.sources.get(moduleName);
      for (const [peer, peerSource] of this.sources) {
        if (peerSource === source) requested.add(peer);
      }
    }
    const incoming = new Set(
      files.flatMap((file) => [...definedModules(normalizeMibSource(file).content)]),
    );
    for (const moduleName of requested) {
      if (!incoming.has(moduleName)) {
        return {
          loaded: [],
          errors: [
            {
              name: files.map((file) => file.name).join(', '),
              code: 'MIB_PARSE_FAILED',
              message: `replacement batch does not define ${moduleName}`,
            },
          ],
        };
      }
    }
    // Modules that import a replaced module must be recompiled against it.
    const dependents = [...requested].flatMap((module) => this.dependents(module));
    const stale = new Set(dependents.filter((module) => !incoming.has(module)));
    const recompile = [...new Map([...stale].map((m) => [this.sources.get(m)!, m]))].map(
      ([content, name]) => ({ name, content }),
    );
    const candidate = this.fork();
    candidate.remove([...requested, ...dependents]);
    const result = candidate.importTexts([...recompile, ...files]);
    if (result.errors.length > 0) return { loaded: [], errors: result.errors };
    this.adopt(candidate);
    return { ...result, loaded: [...incoming] };
  }

  /** Build an isolated, equivalent catalog for transactional operations. */
  fork(): MibStore {
    const candidate = new MibStore({ deferIndex: true });
    candidate.installCompiled(this.exportCompiled());
    candidate.unrestored = [...this.unrestored];
    return candidate;
  }

  /** Atomically swap parser/index state after external persistence succeeds. */
  adopt(candidate: MibStore): void {
    this.store = candidate.store;
    this.baseModuleNames = candidate.baseModuleNames;
    this.sources = new Map(candidate.sources);
    this.diagnostics = new Map(candidate.diagnostics);
    this.unrestored = [...candidate.unrestored];
    // The candidate is discarded, so its already built index moves over.
    this.index.replaceWith(candidate.index);
  }

  userSources(): { name: string; content: string }[] {
    return [...this.sources].map(([name, content]) => ({ name, content }));
  }

  /** Unique source documents, named by a stable owning module for persistence. */
  userSourceDocuments(): { name: string; content: string; modules: string[] }[] {
    return [...new Set(this.sources.values())].map((content) => {
      const modules = [...this.sources]
        .filter(([, source]) => source === content)
        .map(([module]) => module)
        .sort();
      return { name: modules[0]!, content, modules };
    });
  }

  /** User-module names sharing the same retained source document. */
  replacementGroup(moduleName: string): string[] | null {
    const source = this.sources.get(moduleName);
    if (!source) return null;
    return [...this.sources]
      .filter(([, content]) => content === source)
      .map(([module]) => module)
      .sort();
  }

  /** Unload a user module; modules depending on it are only removed on request. */
  unload(moduleName: string, options: { withDependents?: boolean } = {}): void {
    if (this.baseModuleNames.has(moduleName)) {
      throw new Error(`${moduleName} is a base module and cannot be unloaded`);
    }
    const group = this.replacementGroup(moduleName);
    if (!group) return;
    const dependents = this.dependents(moduleName);
    if (dependents.length > 0 && !options.withDependents) {
      throw new Error(
        `Cannot unload ${moduleName}: ${dependents.join(', ')} ${dependents.length > 1 ? 'depend' : 'depends'} on it. Unload them together.`,
      );
    }
    this.remove([...group, ...dependents]);
  }

  listModules(): ModuleInfo[] {
    return this.store
      .getModuleNames(true)
      .map((name) => {
        const entries = Object.values(this.store.getModule(name) ?? {});
        const identity = entries.find(
          (entry) => entry && typeof entry === 'object' && entry.MACRO === 'MODULE-IDENTITY',
        );
        const revisions = identity?.['REVISIONS-DESCRIPTIONS'];
        const revision = Array.isArray(revisions)
          ? revisions.find(
              (item): item is { type: string; value: string } =>
                !!item &&
                typeof item === 'object' &&
                item.type === 'REVISION' &&
                typeof item.value === 'string',
            )?.value
          : undefined;
        const lastUpdated = identity?.['LAST-UPDATED'];
        const organization = identity?.ORGANIZATION;
        return {
          name,
          objectCount: entries.filter((e) => e && typeof e === 'object' && e.OID).length,
          isBase: this.baseModuleNames.has(name),
          ...(typeof lastUpdated === 'string' ? { lastUpdated } : {}),
          ...(revision ? { revision } : {}),
          ...(typeof organization === 'string' ? { organization } : {}),
          ...this.parseSummary(name),
        };
      })
      .sort((a, b) => Number(a.isBase) - Number(b.isBase) || a.name.localeCompare(b.name));
  }

  private parseSummary(module: string): Pick<ModuleInfo, 'parseStatus' | 'diagnosticCount'> {
    const content = this.sources.get(module);
    if (content === undefined) return {};
    const diagnostics = this.diagnostics.get(content) ?? [];
    return {
      parseStatus: diagnostics.some(({ severity }) => severity === 'recovered')
        ? 'recovered'
        : diagnostics.length > 0
          ? 'warnings'
          : 'ok',
      diagnosticCount: diagnostics.length,
    };
  }

  module(moduleName: string): ModuleView | null {
    const module = this.listModules().find((item) => item.name === moduleName);
    const raw = this.store.getModule(moduleName) as
      (Record<string, unknown> & { IMPORTS?: Record<string, string[]> }) | undefined;
    if (!module || !raw) return null;
    const loaded = new Set(this.store.getModuleNames(true));
    const dependencies: ModuleDependency[] = Object.entries(raw.IMPORTS ?? {})
      .map(([name, symbols]) => ({ name, symbols: [...symbols], loaded: loaded.has(name) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const content = this.sources.get(moduleName);
    const diagnostics = content === undefined ? [] : (this.diagnostics.get(content) ?? []);
    return { module, dependencies, ...(diagnostics.length > 0 ? { diagnostics } : {}) };
  }

  moduleChildren(moduleName: string, oid?: string): ModuleTreeNode[] {
    const view = this.module(moduleName);
    if (!view) return [];
    return this.index.moduleChildren(moduleName, view.dependencies, oid);
  }

  /** Raw source of a user-loaded module (for persistence). */
  getSource(moduleName: string): string | undefined {
    return this.sources.get(moduleName);
  }

  userModuleNames(): string[] {
    return [...this.sources.keys()];
  }

  private reindex(): void {
    const hints = Object.assign(
      {},
      compiledBase().hints,
      ...[...new Set(this.sources.values())].map(displayHints),
    ) as Record<string, string>;
    this.index.rebuild(this.store.getModules(true), hints);
  }
}
