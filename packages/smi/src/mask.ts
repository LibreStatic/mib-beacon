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

export const MODULE_HEADER = /\b([A-Za-z][A-Za-z0-9-]*)\s+(?:PIB-)?DEFINITIONS\s*::=\s*BEGIN\b/gi;

export function definedModuleNames(content: string): string[] {
  return [...maskSmi(content).matchAll(MODULE_HEADER)].map((match) => match[1]!);
}
