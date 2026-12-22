import { maskSmi } from './mask';
import { MibStore } from './mib-store';

export type MibParseCheck =
  | { ok: true; /** Declared definitions absent after the production parse path. */ lost?: string[] }
  | { ok: false; message: string };

/** Value definitions declared in the original text, with underscore recovery applied. */
export function declaredDefinitions(content: string): string[] {
  const structure = maskSmi(content)
    .replace(/\bIMPORTS\b[^;]*;/g, ' ')
    .replace(/\bMACRO\s*::=\s*BEGIN\b[\s\S]*?\bEND\b/g, ' ');
  const names = structure.matchAll(
    /(?<![-\w])([a-z][A-Za-z0-9_-]*)\s+(?:OBJECT\s+IDENTIFIER\s*::=|(?:OBJECT-TYPE|OBJECT-IDENTITY|MODULE-IDENTITY|NOTIFICATION-TYPE|OBJECT-GROUP|NOTIFICATION-GROUP|MODULE-COMPLIANCE)(?![-\w]))/g,
  );
  return [...new Set([...names].map((match) => match[1]!.replace(/_/g, '-')))];
}

function accepted(store: MibStore, loaded: string[], content: string): MibParseCheck {
  const symbols = new Set(
    Object.values(store.exportCompiled(loaded).symbols).flatMap((module) => Object.keys(module)),
  );
  const lost = declaredDefinitions(content).filter((name) => !symbols.has(name));
  return lost.length > 0 ? { ok: true, lost } : { ok: true };
}

interface MissingImport {
  module: string;
  symbols: string[];
}

/** Parse-check in an isolated store; temporary import stubs allow compilation without mutating the catalog. */
export function parseCheckMibText(content: string): MibParseCheck {
  const isolated = new MibStore();
  // Base modules are already loaded, so checking one of them must not be a collision.
  const first = isolated.importTexts([{ name: 'resolver-check.mib', content }], {
    existing: 'skip',
  });
  if (first.loaded.length > 0) return accepted(isolated, first.loaded, content);
  if (first.errors.length === 0) return { ok: true };
  const missing = first.errors.flatMap((error) => error.missingImports ?? []);
  if (missing.length === 0 || first.errors.some((error) => error.code !== 'MIB_MISSING_IMPORTS')) {
    return { ok: false, message: first.errors[0]?.message ?? 'MIB parser rejected the document' };
  }

  const declarationBody = content
    .replace(/--[^\r\n]*/g, '')
    .replace(/\bIMPORTS\b[\s\S]*?;/i, '')
    .replace(/\b[A-Za-z][A-Za-z0-9-]*\s+(?:PIB-)?DEFINITIONS\s*::=\s*BEGIN\b/i, '')
    .replace(/\bEND\s*$/i, '')
    .trim();
  if (!declarationBody.includes('::=')) {
    return { ok: false, message: 'MIB module contains no valid declarations' };
  }

  const store = new MibStore();
  const stubs = mergeImports(missing).map(({ module, symbols }, moduleIndex) => ({
    name: `${module}.mib`,
    content: `${module} DEFINITIONS ::= BEGIN\n${symbols
      .map((symbol, symbolIndex) => `${symbol} OBJECT IDENTIFIER ::= { iso ${1000 + moduleIndex * 100 + symbolIndex} }`)
      .join('\n')}\nEND`,
  }));
  const stubResult = store.importTexts(stubs);
  if (stubResult.errors.length > 0) {
    return { ok: false, message: `could not construct dependency parse stubs: ${stubResult.errors[0]!.message}` };
  }
  const result = store.importTexts([{ name: 'resolver-check.mib', content }], {
    existing: 'skip',
  });
  return result.loaded.length > 0
    ? accepted(store, result.loaded, content)
    : { ok: false, message: result.errors[0]?.message ?? 'MIB parser rejected the document' };
}

function mergeImports(imports: MissingImport[]): MissingImport[] {
  const modules = new Map<string, Set<string>>();
  for (const item of imports) {
    const symbols = modules.get(item.module) ?? new Set<string>();
    for (const symbol of item.symbols) symbols.add(symbol);
    modules.set(item.module, symbols);
  }
  return [...modules].map(([module, symbols]) => ({ module, symbols: [...symbols] }));
}
