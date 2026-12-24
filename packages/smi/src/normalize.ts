import type { ParseDiagnostic } from './diagnostics';
import { definedModuleNames, lineCounter, maskSmi, stringEnd } from './mask';
import type { MibTextFile } from './types';

export interface NormalizedMibSource extends MibTextFile {
  diagnostics: ParseDiagnostic[];
}

/** Hard bound per file so hostile input cannot allocate one diagnostic per byte. */
export const MAX_DIAGNOSTICS_PER_FILE = 100;

interface Collector {
  list: ParseDiagnostic[];
  dropped: number;
}

function add(collector: Collector, diagnostic: ParseDiagnostic): void {
  if (collector.list.length < MAX_DIAGNOSTICS_PER_FILE) collector.list.push(diagnostic);
  else collector.dropped += 1;
}

/**
 * The single deterministic recovery pass applied to every MIB before parsing,
 * on every host. The result is only fed to the parser: callers retain and
 * persist the original text.
 */
export function normalizeMibSource(source: MibTextFile): NormalizedMibSource {
  const collector: Collector = { list: [], dropped: 0 };
  const file = source.name;
  const note = (line: number, message: string, recovery: string) =>
    add(collector, { severity: 'recovered', file, line, message, recovery });
  let content = source.content;
  if (content.startsWith('\uFEFF')) {
    content = content.slice(1);
    note(1, 'Stripped UTF-8 byte-order mark', 'stripped UTF-8 BOM');
  }
  if (content.includes('\r')) {
    content = content.replace(/\r\n?/g, '\n');
    note(1, 'Normalized CR/CRLF line endings', 'normalized line endings');
  }
  const firstLine = (pattern: RegExp) => lineCounter(content)(Math.max(0, content.search(pattern)));
  if (content.includes('\t')) {
    note(firstLine(/\t/), 'Expanded tab characters', 'expanded tab characters');
    content = content.replace(/\t/g, '  ');
  }
  if (content.includes('\f')) {
    note(firstLine(/\f/), 'Replaced formfeed page break', 'replaced formfeed with newline');
    content = content.replace(/\f/g, '\n');
  }
  content = removeControlCharacters(content, note);
  content = replaceUnderscores(content, note);
  content = injectEnterprisesImport(content, file, collector);
  content = rewriteCounter64Import(content, file, collector);
  content = repairDescriptions(content, file, collector);
  content = dropUnresolvedOidAssignments(content, file, collector);
  content = appendMissingEnd(content, file, collector);
  addMacroCompatibilityDiagnostics(content, file, collector);
  if (collector.dropped > 0)
    collector.list.push({
      severity: 'warning',
      file,
      message: `${collector.dropped} further diagnostics were omitted`,
    });
  return { ...source, content, diagnostics: collector.list };
}

type Note = (line: number, message: string, recovery: string) => void;

function removeControlCharacters(content: string, note: Note): string {
  // eslint-disable-next-line no-control-regex -- these are the exact invalid SMI bytes we remove
  const pattern = /[\u0000-\u0008\u000B\u000E-\u001F\u007F]/g;
  const found = new Map<string, { offset: number; count: number }>();
  const result = content.replace(pattern, (character: string, offset: number) => {
    const entry = found.get(character);
    if (entry) entry.count += 1;
    else found.set(character, { offset, count: 1 });
    return '';
  });
  if (found.size === 0) return content;
  const lineAt = lineCounter(content);
  for (const [character, { offset, count }] of found) {
    const code = character.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0');
    note(
      lineAt(offset),
      `Removed control character U+${code}${count > 1 ? ` (${count} occurrences)` : ''}`,
      `removed control character U+${code}`,
    );
  }
  return result;
}

function replaceUnderscores(content: string, note: Note): string {
  if (!content.includes('_')) return content;
  const masked = maskSmi(content);
  const lineAt = lineCounter(content);
  const identifiers = /[A-Za-z][A-Za-z0-9_-]*/g;
  const seen = new Set<string>();
  let output = '';
  let copied = 0;
  let match: RegExpExecArray | null;
  while ((match = identifiers.exec(masked))) {
    const identifier = match[0];
    if (!identifier.includes('_')) continue;
    if (!seen.has(identifier)) {
      seen.add(identifier);
      note(
        lineAt(match.index),
        `Replaced underscores in identifier ${identifier}`,
        `replaced underscore in identifier ${identifier}`,
      );
    }
    output += content.slice(copied, match.index) + identifier.replace(/_/g, '-');
    copied = match.index + identifier.length;
  }
  return output + content.slice(copied);
}

function injectEnterprisesImport(content: string, file: string, collector: Collector): string {
  const masked = maskSmi(content);
  if (!/\{\s*enterprises\b/.test(masked)) return content;
  if (/(?<![-\w])enterprises\s+OBJECT\s+IDENTIFIER\b/.test(masked)) return content;
  const clause = /\bIMPORTS\b([^;]*);/.exec(masked);
  if (clause && /(?<![-\w])enterprises(?![-\w])/.test(clause[1]!)) return content;
  let at: number;
  let inserted: string;
  if (clause) {
    at = clause.index + 'IMPORTS'.length;
    inserted = '\n  enterprises FROM SNMPv2-SMI\n';
  } else {
    const header = /\b(?:PIB-)?DEFINITIONS\s*::=\s*BEGIN\b/.exec(masked);
    if (!header) return content;
    at = header.index + header[0].length;
    inserted = '\nIMPORTS enterprises FROM SNMPv2-SMI;';
  }
  add(collector, {
    severity: 'recovered',
    file,
    module: 'SNMPv2-SMI',
    symbol: 'enterprises',
    message: 'Injected omitted well-known enterprises import',
    recovery: 'injected enterprises import from SNMPv2-SMI',
  });
  return content.slice(0, at) + inserted + content.slice(at);
}

function rewriteCounter64Import(content: string, file: string, collector: Collector): string {
  const masked = maskSmi(content);
  const clause = /\bIMPORTS\b([^;]*);/.exec(masked);
  if (!clause) return content;
  const bodyStart = clause.index + 'IMPORTS'.length;
  const groups = /([^;]*?)\bFROM\s+([A-Za-z][A-Za-z0-9-]*)/g;
  let group: RegExpExecArray | null;
  while ((group = groups.exec(clause[1]!))) {
    const symbol = /(?<![-\w])Counter64(?![-\w])/.exec(group[1]!);
    const provider = group[2]!;
    if (!symbol || provider === 'SNMPv2-SMI') continue;
    add(collector, {
      severity: 'recovered',
      file,
      module: 'SNMPv2-SMI',
      line: lineCounter(content)(bodyStart + group.index + symbol.index),
      symbol: 'Counter64',
      message: `Counter64 was imported from ${provider}; its standard provider is SNMPv2-SMI`,
      recovery: `rewrote Counter64 import from ${provider} to SNMPv2-SMI`,
    });
    const names = group[1]!.split(',').map((name) => name.trim()).filter(Boolean);
    const rest = names.filter((name) => name !== 'Counter64');
    const replacement = `\n  Counter64 FROM SNMPv2-SMI${rest.length ? `\n  ${rest.join(', ')} FROM ${provider}` : ''}`;
    const from = bodyStart + group.index;
    return content.slice(0, from) + replacement + content.slice(from + group[0].length);
  }
  return content;
}

/** Clauses that may legitimately follow a closing DESCRIPTION quote. */
const AFTER_DESCRIPTION =
  /^(?:::=|[}{;,]|$|(?:REFERENCE|DEFVAL|INDEX|AUGMENTS|SYNTAX|REVISION|STATUS|DESCRIPTION|UNITS|MAX-ACCESS|MIN-ACCESS|ACCESS|WRITE-SYNTAX|OBJECT|OBJECTS|GROUP|MODULE|MANDATORY-GROUPS|NOTIFICATIONS|CREATION-REQUIRES|INCLUDES|SUPPORTS|VARIATION|ENTERPRISE|VARIABLES|END)(?![-\w]))/;
/** Followers strong enough to prove where an unbalanced string really ends. */
const DEFINITE_END = /^(?:::=|(?:REFERENCE|DEFVAL|INDEX|AUGMENTS|SYNTAX|REVISION)(?![-\w]))/;

function nextCode(content: string, offset: number): string {
  const skip = /(?:\s+|--[^\n]*)*/y;
  skip.lastIndex = offset;
  skip.exec(content);
  return content.slice(skip.lastIndex, skip.lastIndex + 24);
}

/**
 * Escape bare quotes inside DESCRIPTION strings. Strings are delimited with the
 * SMI tokenizer; text is only modified when the tokenizer's closing quote is
 * followed by prose and an unambiguous end of clause exists further on.
 */
function repairDescriptions(content: string, file: string, collector: Collector): string {
  const tokens = /--[^\n]*|"/g;
  let lineAt: ((offset: number) => number) | undefined;
  let output = '';
  let copied = 0;
  let match: RegExpExecArray | null;
  while ((match = tokens.exec(content))) {
    if (match[0] !== '"') continue;
    const open = match.index;
    let end = stringEnd(content, open);
    tokens.lastIndex = end;
    if (!/\bDESCRIPTION\s*$/.test(content.slice(Math.max(0, open - 80), open))) continue;
    if (AFTER_DESCRIPTION.test(nextCode(content, end))) continue;
    let close = -1;
    for (let at = content.indexOf('"', end); at >= 0; at = content.indexOf('"', at + 1)) {
      if (DEFINITE_END.test(nextCode(content, at + 1))) {
        close = at;
        break;
      }
    }
    if (close < 0) continue;
    const body = content.slice(open + 1, close);
    // Another definition inside the candidate body means the guess is wrong.
    if (/::=|\b(?:OBJECT-TYPE|DESCRIPTION|TEXTUAL-CONVENTION|NOTIFICATION-TYPE)\b/.test(body)) continue;
    lineAt ??= lineCounter(content);
    add(collector, {
      severity: 'recovered',
      file,
      line: lineAt(open),
      message: 'Escaped unbalanced quotes in DESCRIPTION',
      recovery: 'sanitized DESCRIPTION string',
    });
    const escaped = body.replace(/"+/g, (run) => (run.length % 2 ? `${run}"` : run));
    output += content.slice(copied, open + 1) + escaped;
    copied = close;
    end = close + 1;
    tokens.lastIndex = end;
  }
  return output + content.slice(copied);
}

const DEFINING_MACROS =
  'OBJECT\\s+IDENTIFIER|OBJECT-TYPE|MODULE-IDENTITY|OBJECT-IDENTITY|NOTIFICATION-TYPE|OBJECT-GROUP|NOTIFICATION-GROUP|MODULE-COMPLIANCE|AGENT-CAPABILITIES';

function dropUnresolvedOidAssignments(content: string, file: string, collector: Collector): string {
  const masked = maskSmi(content);
  const known = new Set(['iso', 'ccitt', 'joint-iso-ccitt', 'itu-t']);
  for (const match of masked.matchAll(
    new RegExp(`(?<![-\\w])([A-Za-z][A-Za-z0-9-]*)\\s+(?:${DEFINING_MACROS})(?![-\\w])`, 'g'),
  ))
    known.add(match[1]!);
  for (const clause of masked.matchAll(/\bIMPORTS\b([^;]*);/g))
    for (const name of clause[1]!.match(/[A-Za-z][A-Za-z0-9-]*/g) ?? []) known.add(name);
  const assignments =
    /(?<![-\w])([A-Za-z][A-Za-z0-9-]*)\s+OBJECT\s+IDENTIFIER\s*::=\s*\{\s*([A-Za-z][A-Za-z0-9-]*)\s+\d+\s*\}/g;
  let lineAt: ((offset: number) => number) | undefined;
  let output = '';
  let copied = 0;
  let match: RegExpExecArray | null;
  while ((match = assignments.exec(masked))) {
    const [whole, symbol, parent] = match as unknown as [string, string, string];
    if (known.has(parent)) continue;
    lineAt ??= lineCounter(content);
    add(collector, {
      severity: 'warning',
      file,
      line: lineAt(match.index),
      symbol,
      message: `Dropped ${symbol} because parent ${parent} cannot be resolved`,
      recovery: 'kept loadable objects and dropped unresolved object',
    });
    output += content.slice(copied, match.index);
    copied = match.index + whole.length;
  }
  return output + content.slice(copied);
}

function appendMissingEnd(content: string, file: string, collector: Collector): string {
  const masked = maskSmi(content);
  const module = definedModuleNames(content)[0];
  if (!module || /\bEND\s*$/.test(masked)) return content;
  const result = `${content.trimEnd()}\nEND`;
  add(collector, {
    severity: 'recovered',
    file,
    module,
    line: result.split('\n').length,
    message: 'Appended missing terminating END statement',
    recovery: 'appended terminating END',
  });
  return result;
}

function addMacroCompatibilityDiagnostics(content: string, file: string, collector: Collector): void {
  // IMPORTS and MACRO definitions name macros without declaring anything.
  const structure = maskSmi(content)
    .replace(/\bIMPORTS\b[^;]*;/g, (clause) => clause.replace(/[^\n]/g, ' '))
    .replace(/\bMACRO\s*::=\s*BEGIN\b[\s\S]*?\bEND\b/g, (body) => body.replace(/[^\n]/g, ' '));
  const module = definedModuleNames(content)[0];
  const identities = [...structure.matchAll(/(?<![-\w])MODULE-IDENTITY(?![-\w])/g)].length;
  const warn = (message: string, recovery: string, extra: Partial<ParseDiagnostic> = {}) =>
    add(collector, { severity: 'warning', file, module, message, recovery, ...extra });
  const hasObjects = /(?<![-\w])OBJECT-TYPE(?![-\w])/.test(structure);
  if (hasObjects && identities === 0)
    warn(
      'Module defines managed objects without a MODULE-IDENTITY declaration',
      'accepted module without MODULE-IDENTITY',
    );
  else if (identities > definedModuleNames(content).length)
    warn(
      `Module contains ${identities} MODULE-IDENTITY declarations`,
      'accepted duplicate MODULE-IDENTITY declarations',
    );
  if (
    /(?<![-\w])ACCESS(?![-\w])/.test(structure) &&
    /(?<![-\w])MAX-ACCESS(?![-\w])/.test(structure) &&
    !/(?<![-\w])AGENT-CAPABILITIES(?![-\w])/.test(structure)
  )
    warn(
      'Module mixes SMIv1 ACCESS with SMIv2 MAX-ACCESS clauses',
      'accepted mixed SMIv1 and SMIv2 access macros',
    );
  const lineAt = lineCounter(structure);
  for (const match of structure.matchAll(
    /(?:^|\n) *([A-Z][A-Za-z0-9-]*)\s+(?:OBJECT IDENTIFIER|OBJECT-TYPE|OBJECT-IDENTITY|NOTIFICATION-TYPE|MODULE-IDENTITY)\b/g,
  ))
    warn(
      `Value identifier ${match[1]} starts with an uppercase letter`,
      'accepted uppercase value identifier',
      { line: lineAt(match.index! + 1), symbol: match[1] },
    );
}
