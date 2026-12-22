import type { ParseDiagnostic } from './diagnostics';
import { definedModules, MibStore } from './mib-store';
import { normalizeMibSource, parseModules } from './parser';
import type { ImportResult, MibNodeDetail, MibTextFile } from './types';

export type MibSemanticChangeField =
  | 'name'
  | 'oid'
  | 'displayHint'
  | 'syntax'
  | 'access'
  | 'status'
  | 'description'
  | 'indexes'
  | 'augments'
  | 'enum'
  | 'range';

export interface MibSemanticSymbolDiff {
  key: string;
  kind: 'added' | 'removed' | 'changed' | 'unchanged';
  changes: {
    field: MibSemanticChangeField;
    before?: unknown;
    after?: unknown;
  }[];
}

export interface MibSemanticDiff {
  beforeModule?: string;
  afterModule?: string;
  symbols: MibSemanticSymbolDiff[];
}

export interface MibSemanticPreview {
  sourceName: string;
  valid: boolean;
  modules: string[];
  diagnostics: ParseDiagnostic[];
  symbols: MibNodeDetail[];
  /** TEXTUAL-CONVENTIONs, which have no OID and so are not tree nodes. */
  types?: MibTextualConventionDetail[];
}

export interface MibTextualConventionDetail {
  module: string;
  name: string;
  syntax?: string;
  status?: string;
  description?: string;
  displayHint?: string;
  enumValues?: Record<string, number>;
  numericRanges?: { min: number; max: number }[];
  sizeRanges?: { min: number; max: number }[];
}

export interface MibSemanticDiffResult {
  diff?: MibSemanticDiff;
  before: MibSemanticPreview;
  after: MibSemanticPreview;
  diagnostics: ParseDiagnostic[];
  /** The last valid preview callers may keep active when `after.valid` is false. */
  lastSuccessfulPreview?: MibSemanticPreview;
}

export type MibSourceInput = MibTextFile | string;

/**
 * Load a source into a catalog the way activation does: modules already loaded
 * by the user are replaced, everything else is imported next to them.
 */
export function applyMibSource(store: MibStore, file: MibTextFile): ImportResult {
  const loaded = new Set(store.userModuleNames());
  // Read the headers as replaceTexts does: parsing alone fails on unresolved imports.
  const replaced = [...definedModules(normalizeMibSource(file).content)].filter((module) =>
    loaded.has(module),
  );
  return replaced.length ? store.replaceTexts([file], replaced) : store.importTexts([file]);
}

/**
 * Parse a source in isolation and enumerate only definitions owned by it. With
 * `catalog`, imports resolve against a copy of it; the catalog is not modified.
 */
export function previewMibSource(
  source: MibSourceInput,
  name = 'workspace.mib',
  options: { catalog?: MibStore } = {},
): MibSemanticPreview {
  const input = sourceFile(source, name);
  const parsed = parseModules([input]);
  const file = parsed.files[0];
  const parseDiagnostics = file?.diagnostics ?? parsed.diagnostics;
  const parsedAlone = Boolean(file && file.status !== 'failed' && file.modules.length > 0);
  const normalized = normalizeMibSource(input);
  // A source that imports loaded modules cannot parse by itself, only in the catalog.
  const modules = parsedAlone
    ? file!.modules
    : options.catalog
      ? [...definedModules(normalized.content)]
      : (file?.modules ?? []);
  if (modules.length === 0 || (!parsedAlone && !options.catalog)) {
    return {
      sourceName: input.name,
      valid: false,
      modules,
      diagnostics: parseDiagnostics,
      symbols: [],
    };
  }

  const candidate = options.catalog?.fork() ?? new MibStore();
  const content = appendEndIfNeeded(normalized.content, modules);
  const imported = applyMibSource(candidate, { ...normalized, content });
  const diagnostics = parsedAlone
    ? parseDiagnostics
    : (imported.diagnostics ?? []).filter(({ severity }) => severity !== 'error');
  if (imported.errors.length > 0) {
    const importDiagnostics = imported.errors.flatMap((error) =>
      error.missingImports?.length
        ? error.missingImports.map((missing) => ({
            severity: 'error' as const,
            file: input.name,
            module: missing.module,
            symbol: missing.symbols.join(', '),
            message: `Missing import ${missing.symbols.join(', ')} from ${missing.module}`,
          }))
        : [{ severity: 'error' as const, file: input.name, message: error.message }],
    );
    return {
      sourceName: input.name,
      valid: false,
      modules,
      diagnostics: [...diagnostics, ...importDiagnostics],
      symbols: [],
    };
  }
  const rawFields = extractRawFields(content);
  const symbols = modules.flatMap((module) =>
    symbolsForModule(candidate, module).map((symbol) => enrichSymbol(symbol, rawFields)),
  );
  const types = textualConventions(content, modules[0]!);
  return { sourceName: input.name, valid: true, modules, diagnostics, symbols, types };
}

/** The definitions a catalog currently holds for the given user modules. */
export function loadedMibSymbols(
  catalog: MibStore,
  modules: string[],
): Pick<MibSemanticPreview, 'symbols' | 'types'> {
  const user = new Set(catalog.userModuleNames());
  const present = modules.filter((module) => user.has(module));
  const sources = new Set(present.map((module) => catalog.getSource(module)!));
  const content = [...sources].join('\n');
  const rawFields = extractRawFields(content);
  return {
    symbols: present.flatMap((module) =>
      symbolsForModule(catalog, module).map((symbol) => enrichSymbol(symbol, rawFields)),
    ),
    types: [...sources].flatMap((source) =>
      textualConventions(source, [...definedModules(source)][0]!),
    ),
  };
}

export function compareMibSymbols(
  before: Pick<MibSemanticPreview, 'symbols' | 'types'>,
  after: Pick<MibSemanticPreview, 'symbols' | 'types'>,
): MibSemanticDiff {
  const nodes = compareSymbols(before.symbols, after.symbols);
  return { ...nodes, symbols: [...nodes.symbols, ...compareTypes(before.types, after.types)] };
}

/** Compare two independently parsed sources without mutating either catalog. */
export function diffMibSources(
  before: MibSourceInput,
  after: MibSourceInput,
  options: {
    beforeName?: string;
    afterName?: string;
    lastSuccessfulPreview?: MibSemanticPreview;
    catalog?: MibStore;
  } = {},
): MibSemanticDiffResult {
  const catalog = options.catalog ? { catalog: options.catalog } : {};
  const beforePreview = previewMibSource(before, options.beforeName ?? 'before.mib', catalog);
  const afterPreview = previewMibSource(after, options.afterName ?? 'after.mib', catalog);
  const diagnostics = [...beforePreview.diagnostics, ...afterPreview.diagnostics];
  if (!beforePreview.valid || !afterPreview.valid) {
    return {
      before: beforePreview,
      after: afterPreview,
      diagnostics,
      ...(options.lastSuccessfulPreview
        ? { lastSuccessfulPreview: options.lastSuccessfulPreview }
        : beforePreview.valid
          ? { lastSuccessfulPreview: beforePreview }
          : {}),
    };
  }
  return {
    before: beforePreview,
    after: afterPreview,
    diagnostics,
    diff: compareMibSymbols(beforePreview, afterPreview),
  };
}

export const compareMibSources = diffMibSources;

function sourceFile(source: MibSourceInput, fallbackName: string): MibTextFile {
  return typeof source === 'string' ? { name: fallbackName, content: source } : source;
}

function appendEndIfNeeded(content: string, modules: string[]): string {
  const structure = content.replace(/--[^\r\n]*/g, '').replace(/"(?:""|[^"])*"/g, '""');
  return modules.length > 0 && !/\bEND\s*$/i.test(structure.trim())
    ? `${content.trimEnd()}\nEND`
    : content;
}

function symbolsForModule(store: MibStore, module: string): MibNodeDetail[] {
  const symbols = new Map<string, MibNodeDetail>();
  const queue = store.moduleChildren(module);
  const seen = new Set<string>();
  while (queue.length > 0) {
    const summary = queue.shift()!;
    const visitKey = `${summary.role}:${summary.oid}`;
    if (seen.has(visitKey)) continue;
    seen.add(visitKey);
    if (summary.role === 'module' && summary.module === module) {
      const detail = store.index.node(summary.name, module);
      if (detail) symbols.set(`${detail.module ?? module}:${detail.name}`, detail);
    }
    if (summary.childCount > 0) queue.push(...store.moduleChildren(module, summary.oid));
  }
  return [...symbols.values()].sort(compareNodes);
}

interface RawSymbolFields {
  syntax?: string;
  description?: string;
  indexes?: string[];
  augments?: string[];
  enumValues?: Record<string, number>;
  numericRanges?: { min: number; max: number }[];
  sizeRanges?: { min: number; max: number }[];
}

function extractRawFields(content: string): Map<string, RawSymbolFields> {
  const fields = new Map<string, RawSymbolFields>();
  const starts = [...content.matchAll(/(?:^|\n)[ \t]*([A-Za-z][A-Za-z0-9-]*)\s+OBJECT-TYPE\b/g)];
  for (const [index, match] of starts.entries()) {
    const name = match[1];
    if (!name || match.index === undefined) continue;
    const next = starts[index + 1]?.index ?? content.length;
    const block = content.slice(match.index, next);
    const syntaxClause = block.match(
      /\bSYNTAX\s+([\s\S]*?)(?=\n\s*(?:MAX-ACCESS|ACCESS|STATUS|DESCRIPTION|UNITS|INDEX|AUGMENTS|::=)\b)/i,
    )?.[1];
    const syntax = syntaxClause ? syntaxClause.replace(/\s+/g, ' ').trim() : undefined;
    const description = block
      .match(/\bDESCRIPTION\s+"((?:""|[^"])*)"/i)?.[1]
      ?.replaceAll('""', '"');
    const indexes = listClause(block, 'INDEX');
    const augments = listClause(block, 'AUGMENTS');
    fields.set(name, {
      ...(syntax ? { syntax } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(indexes ? { indexes } : {}),
      ...(augments ? { augments } : {}),
      ...constraints(syntax),
    });
  }
  return fields;
}

function constraints(
  syntax: string | undefined,
): Pick<RawSymbolFields, 'enumValues' | 'numericRanges' | 'sizeRanges'> {
  const members = syntax?.match(/\{\s*([^}]*)\}/)?.[1] ?? '';
  const enumValues = Object.fromEntries(
    [...members.matchAll(/([A-Za-z][A-Za-z0-9-]*)\s*\(\s*(-?\d+)\s*\)/g)].map((item) => [
      item[1]!,
      Number(item[2]),
    ]),
  );
  const ranges = [...(syntax ?? '').matchAll(/(-?\b\d+)\s*\.\.\s*(-?\d+)\b/g)].map((item) => ({
    min: Number(item[1]),
    max: Number(item[2]),
  }));
  return {
    ...(Object.keys(enumValues).length ? { enumValues } : {}),
    ...(ranges.length
      ? syntax?.toUpperCase().includes('SIZE')
        ? { sizeRanges: ranges }
        : { numericRanges: ranges }
      : {}),
  };
}

function listClause(block: string, clause: 'INDEX' | 'AUGMENTS'): string[] | undefined {
  const values = block
    .match(new RegExp(`\\b${clause}\\s*\\{([^}]*)\\}`, 'i'))?.[1]
    ?.match(/[A-Za-z][A-Za-z0-9-]*/g)
    ?.filter((value) => value.toUpperCase() !== 'IMPLIED');
  return values?.length ? values : undefined;
}

function enrichSymbol(symbol: MibNodeDetail, fields: Map<string, RawSymbolFields>): MibNodeDetail {
  const raw = fields.get(symbol.name);
  if (!raw) return symbol;
  return {
    ...symbol,
    ...(raw.syntax ? { syntax: raw.syntax } : {}),
    ...(raw.description !== undefined ? { description: raw.description } : {}),
    ...(raw.indexes ? { indexes: raw.indexes } : {}),
    ...(raw.augments ? { augments: raw.augments } : {}),
    ...(raw.enumValues ? { enumValues: raw.enumValues } : {}),
    ...(raw.numericRanges ? { numericRanges: raw.numericRanges } : {}),
    ...(raw.sizeRanges ? { sizeRanges: raw.sizeRanges } : {}),
  };
}

function compareNodes(left: MibNodeDetail, right: MibNodeDetail): number {
  return compareOids(left.oid, right.oid) || left.name.localeCompare(right.name);
}

function compareOids(left: string, right: string): number {
  const a = left.split('.').map(Number);
  const b = right.split('.').map(Number);
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const result = (a[index] ?? -1) - (b[index] ?? -1);
    if (result !== 0) return result;
  }
  return 0;
}

function textualConventions(content: string, module: string): MibTextualConventionDetail[] {
  // Mask comments so a commented-out definition is not reported.
  const source = content.replace(/("(?:""|[^"])*")|--[^\r\n]*?(?:--|(?=[\r\n])|$)/g, (_m, text) =>
    typeof text === 'string' ? text : ' ',
  );
  const starts = [
    ...source.matchAll(/(?:^|\n)[ \t]*([A-Z][A-Za-z0-9-]*)\s*::=\s*TEXTUAL-CONVENTION\b/g),
  ];
  return starts.map((match) => {
    const rest = source.slice(match.index + match[0].length);
    // The clause ends at the next assignment or at END.
    const end = rest.search(/\n[ \t]*(?:[A-Za-z][A-Za-z0-9-]*(?:\s+[A-Z][A-Z-]+)?\s*::=|END\b)/);
    const block = end < 0 ? rest : rest.slice(0, end);
    const clause = (name: string) =>
      block.match(new RegExp(`\\b${name}\\s+"((?:""|[^"])*)"`))?.[1]?.replaceAll('""', '"');
    const syntax = block
      .match(/\bSYNTAX\s+([\s\S]*)$/)?.[1]
      ?.replace(/\s+/g, ' ')
      .trim();
    const status = block.match(/\bSTATUS\s+([a-z]+)/)?.[1];
    const description = clause('DESCRIPTION');
    const displayHint = clause('DISPLAY-HINT');
    return {
      module,
      name: match[1]!,
      ...(syntax ? { syntax } : {}),
      ...(status ? { status } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(displayHint !== undefined ? { displayHint } : {}),
      ...constraints(syntax),
    };
  });
}

function compareTypes(
  before: MibTextualConventionDetail[] = [],
  after: MibTextualConventionDetail[] = [],
): MibSemanticSymbolDiff[] {
  const key = (type: MibTextualConventionDetail) => `${type.module}::${type.name}`;
  const remaining = new Map(after.map((type) => [key(type), type]));
  const rows: MibSemanticSymbolDiff[] = before.map((previous) => {
    const current = remaining.get(key(previous));
    if (!current) return { key: key(previous), kind: 'removed', changes: [] };
    remaining.delete(key(previous));
    const changes = fieldChanges([
      ['syntax', previous.syntax, current.syntax],
      ['status', previous.status, current.status],
      ['description', previous.description, current.description],
      ['displayHint', previous.displayHint, current.displayHint],
      ['enum', previous.enumValues, current.enumValues],
      [
        'range',
        { numeric: previous.numericRanges, size: previous.sizeRanges },
        { numeric: current.numericRanges, size: current.sizeRanges },
      ],
    ]);
    return { key: key(previous), kind: changes.length ? 'changed' : 'unchanged', changes };
  });
  for (const type of remaining.values()) rows.push({ key: key(type), kind: 'added', changes: [] });
  return rows.sort((left, right) => left.key.localeCompare(right.key));
}

function compareSymbols(before: MibNodeDetail[], after: MibNodeDetail[]): MibSemanticDiff {
  const beforeModule = before[0]?.module;
  const afterModule = after[0]?.module;
  const unmatched = new Map(after.map((node) => [qualifiedName(node), node]));
  const matches = new Map<MibNodeDetail, MibNodeDetail>();
  // Every name match is settled first, so an OID never steals a symbol that
  // still exists under its own name.
  for (const previous of before) {
    const current = unmatched.get(qualifiedName(previous));
    if (!current) continue;
    matches.set(previous, current);
    unmatched.delete(qualifiedName(current));
  }
  const byOid = new Map([...unmatched.values()].map((node) => [node.oid, node]));
  for (const previous of before) {
    if (matches.has(previous)) continue;
    const current = byOid.get(previous.oid);
    if (!current) continue;
    matches.set(previous, current);
    byOid.delete(previous.oid);
    unmatched.delete(qualifiedName(current));
  }

  const rows: { row: MibSemanticSymbolDiff; node: MibNodeDetail }[] = before.map((previous) => {
    const current = matches.get(previous);
    if (!current)
      return {
        row: { key: qualifiedName(previous), kind: 'removed', changes: [] },
        node: previous,
      };
    const changes = changesFor(previous, current);
    return {
      row: { key: qualifiedName(current), kind: changes.length ? 'changed' : 'unchanged', changes },
      node: current,
    };
  });
  for (const current of unmatched.values())
    rows.push({
      row: { key: qualifiedName(current), kind: 'added', changes: [] },
      node: current,
    });
  rows.sort((left, right) => compareNodes(left.node, right.node));
  return {
    ...(beforeModule ? { beforeModule } : {}),
    ...(afterModule ? { afterModule } : {}),
    symbols: rows.map(({ row }) => row),
  };
}

function qualifiedName(node: MibNodeDetail): string {
  return `${node.module ?? ''}::${node.name}`;
}

function changesFor(before: MibNodeDetail, after: MibNodeDetail): MibSemanticSymbolDiff['changes'] {
  return fieldChanges([
    ['name', before.name, after.name],
    ['oid', before.oid, after.oid],
    ['syntax', before.syntax, after.syntax],
    ['access', before.access, after.access],
    ['status', before.status, after.status],
    ['description', before.description, after.description],
    ['indexes', before.indexes, after.indexes],
    ['augments', before.augments, after.augments],
    ['enum', before.enumValues, after.enumValues],
    [
      'range',
      { numeric: before.numericRanges, size: before.sizeRanges },
      { numeric: after.numericRanges, size: after.sizeRanges },
    ],
  ]);
}

function fieldChanges(
  pairs: [MibSemanticChangeField, unknown, unknown][],
): MibSemanticSymbolDiff['changes'] {
  return pairs.flatMap(([field, previous, current]) =>
    stableValue(previous) === stableValue(current)
      ? []
      : [
          {
            field,
            ...(previous === undefined ? {} : { before: previous }),
            ...(current === undefined ? {} : { after: current }),
          },
        ],
  );
}

function stableValue(value: unknown): string {
  return JSON.stringify(value, (_key, child) =>
    child && typeof child === 'object' && !Array.isArray(child)
      ? Object.fromEntries(Object.entries(child).sort(([a], [b]) => a.localeCompare(b)))
      : child,
  );
}
