/**
 * Offset-preserving SMI tokenizing helpers. Comments and quoted strings are
 * blanked so structural scans never match prose, while every index into the
 * masked text is also a valid index into the original.
 */
export function maskSmi(content: string): string {
  // One import asks for the same few texts many times.
  const known = recent.find((entry) => entry.content === content);
  if (known) return known.masked;
  const masked = mask(content);
  recent.unshift({ content, masked });
  recent.length = Math.min(recent.length, 4);
  return masked;
}

const recent: { content: string; masked: string }[] = [];

function mask(content: string): string {
  const special = /--|"/g;
  let output = '';
  let copied = 0;
  let match: RegExpExecArray | null;
  while ((match = special.exec(content))) {
    const start = match.index;
    let end: number;
    if (match[0] === '"') end = stringEnd(content, start);
    else {
      const newline = /[\r\n]/g;
      newline.lastIndex = start;
      end = newline.exec(content)?.index ?? content.length;
    }
    const blank = content.slice(start, end).replace(/[^\r\n]+/g, (run) => ' '.repeat(run.length));
    output += content.slice(copied, start) + blank;
    copied = end;
    special.lastIndex = end;
  }
  return output + content.slice(copied);
}

/** Offset just past the closing quote of the string opened at `start`. */
export function stringEnd(content: string, start: number): number {
  let index = start + 1;
  for (;;) {
    const quote = content.indexOf('"', index);
    if (quote < 0) return content.length;
    if (content[quote + 1] !== '"') return quote + 1;
    index = quote + 2;
  }
}

/** Constant-setup, logarithmic-lookup replacement for slicing up to an offset. */
export function lineCounter(content: string): (offset: number) => number {
  const breaks: number[] = [];
  for (let at = content.indexOf('\n'); at >= 0; at = content.indexOf('\n', at + 1)) breaks.push(at);
  return (offset) => {
    let low = 0;
    let high = breaks.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (breaks[middle]! < offset) low = middle + 1;
      else high = middle;
    }
    return low + 1;
  };
}

/**
 * Every `Name [PIB-]DEFINITIONS ::= BEGIN` header. It searches for the keyword and
 * reads the name backwards: a pattern that starts at the name is tried at every
 * word of the file, which stalls for seconds on large sources.
 */
export function moduleHeaders(text: string): { name: string; index: number }[] {
  const headers: { name: string; index: number }[] = [];
  for (const match of text.matchAll(/DEFINITIONS\s*::=\s*BEGIN\b/gi)) {
    const pib = text.slice(match.index - 4, match.index).toUpperCase() === 'PIB-';
    const header = nameBefore(text, pib ? match.index - 4 : match.index);
    if (header) headers.push(header);
  }
  return headers;
}

/** The identifier separated by white space from the keyword at `keyword`, if any. */
export function nameBefore(text: string, keyword: number): { name: string; index: number } | null {
  let at = keyword;
  while (at > 0 && /\s/.test(text[at - 1]!)) at -= 1;
  if (at === keyword) return null;
  const end = at;
  while (at > 0 && /[A-Za-z0-9-]/.test(text[at - 1]!)) at -= 1;
  // A name starts with a letter.
  while (at < end && !/[A-Za-z]/.test(text[at]!)) at += 1;
  return at < end ? { name: text.slice(at, end), index: at } : null;
}

export function definedModuleNames(content: string): string[] {
  return moduleHeaders(maskSmi(content)).map((header) => header.name);
}
