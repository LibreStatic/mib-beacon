import type { ParseDiagnostic } from './diagnostics';
import { MibStore } from './mib-store';
import { normalizeMibSource, parseModules } from './parser';
import type { MibNodeDetail, MibTextFile } from './types';

export type MibSemanticChangeField =
  | 'oid'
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

/** Parse source in a fresh catalog and enumerate only definitions owned by it. */
export function previewMibSource(
  source: MibSourceInput,
  name = 'workspace.mib',
): MibSemanticPreview {
  const input = sourceFile(source, name);
  const parsed = parseModules([input]);
  const file = parsed.files[0];
  const diagnostics = file?.diagnostics ?? parsed.diagnostics;
  const modules = file?.modules ?? [];
  if (!file || file.status === 'failed' || modules.length === 0) {
    return { sourceName: input.name, valid: false, modules, diagnostics, symbols: [] };
  }

  const normalized = normalizeMibSource(input);
  const candidate = new MibStore();
  const content = appendEndIfNeeded(normalized.content, modules);
  const imported = candidate.importTexts([{ ...normalized, content }]);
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
  return { sourceName: input.name, valid: true, modules, diagnostics, symbols };
}

/** Compare two independently parsed sources without mutating either catalog. */
export function diffMibSources(
  before: MibSourceInput,
  after: MibSourceInput,
  options: {
    beforeName?: string;
    afterName?: string;
    lastSuccessfulPreview?: MibSemanticPreview;
  } = {},
): MibSemanticDiffResult {
  const beforePreview = previewMibSource(before, options.beforeName ?? 'before.mib');
  const afterPreview = previewMibSource(after, options.afterName ?? 'after.mib');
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
    diff: compareSymbols(beforePreview.symbols, afterPreview.symbols),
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
    const enumValues = syntax?.match(/\{\s*([^}]*)\}/)?.[1]
      ? Object.fromEntries(
          [
            ...(syntax.match(/\{\s*([^}]*)\}/)?.[1] ?? '').matchAll(
              /([A-Za-z][A-Za-z0-9-]*)\s*\(\s*(-?\d+)\s*\)/g,
            ),
          ].map((item) => [item[1]!, Number(item[2])]),
        )
      : undefined;
    const ranges = [...(syntax ?? '').matchAll(/\b(\d+)\s*\.\.\s*(\d+)\b/g)].map((item) => ({
      min: Number(item[1]),
      max: Number(item[2]),
    }));
    fields.set(name, {
      ...(syntax ? { syntax } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(indexes ? { indexes } : {}),
      ...(augments ? { augments } : {}),
      ...(enumValues && Object.keys(enumValues).length ? { enumValues } : {}),
      ...(ranges.length
        ? syntax?.toUpperCase().includes('SIZE')
          ? { sizeRanges: ranges }
          : { numericRanges: ranges }
        : {}),
    });
  }
  return fields;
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

function compareSymbols(before: MibNodeDetail[], after: MibNodeDetail[]): MibSemanticDiff {
  const beforeModule = before[0]?.module;
  const afterModule = after[0]?.module;
  const remainingAfter = new Map(after.map((node) => [qualifiedName(node), node]));
  const byOid = new Map(after.map((node) => [node.oid, node]));
  const rows: MibSemanticSymbolDiff[] = [];

  for (const previous of before) {
    const sameName = remainingAfter.get(qualifiedName(previous));
    const current = sameName ?? byOid.get(previous.oid);
    if (!current) {
      rows.push({ key: qualifiedName(previous), kind: 'removed', changes: [] });
      continue;
    }
    remainingAfter.delete(qualifiedName(current));
    byOid.delete(current.oid);
    const changes = changesFor(previous, current);
    rows.push({
      key: qualifiedName(current),
      kind: changes.length > 0 ? 'changed' : 'unchanged',
      changes,
    });
  }
  for (const current of remainingAfter.values())
    rows.push({ key: qualifiedName(current), kind: 'added', changes: [] });
  rows.sort((left, right) => {
    const leftNode =
      after.find((node) => qualifiedName(node) === left.key) ??
      before.find((node) => qualifiedName(node) === left.key);
    const rightNode =
      after.find((node) => qualifiedName(node) === right.key) ??
      before.find((node) => qualifiedName(node) === right.key);
    return leftNode && rightNode
      ? compareNodes(leftNode, rightNode)
      : left.key.localeCompare(right.key);
  });
  return {
    ...(beforeModule ? { beforeModule } : {}),
    ...(afterModule ? { afterModule } : {}),
    symbols: rows,
  };
}

function qualifiedName(node: MibNodeDetail): string {
  return `${node.module ?? ''}::${node.name}`;
}

function changesFor(before: MibNodeDetail, after: MibNodeDetail): MibSemanticSymbolDiff['changes'] {
  const pairs: [MibSemanticChangeField, unknown, unknown][] = [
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
  ];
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
