// Documentation gate: relative links resolve, withdrawn instructions stay
// withdrawn, and Markdown is formatted.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { check, resolveConfig } from 'prettier';

const ROOT = resolve(import.meta.dirname, '..');

/** Documents that predate the format check. Remove entries as they are formatted. */
const UNFORMATTED = 'dev/docs-format-baseline.txt';

const obsoleteClaims = [
  {
    files: /^(README\.md|docs\/user\/)/,
    pattern: /^\s*(sudo\s+)?setcap\s/m,
    reason: 'file capabilities stop the packaged application from starting',
  },
  {
    files: /^(README\.md|CONTRIBUTING\.md)$/,
    pattern: /--signoff|Developer Certificate of Origin/,
    reason: 'contributions require no sign-off',
  },
  {
    files: /^(README\.md|CONTRIBUTING\.md|DESIGN\.md|SECURITY\.md|docs\/user\/)/,
    pattern: /@omc\//,
    reason: 'the package scope is @mibbeacon',
  },
];

export function brokenLinks(file, content, exists = existsSync) {
  const withoutCode = content.replace(/^```[\s\S]*?^```/gm, '').replace(/`[^`\n]*`/g, '');
  return [...withoutCode.matchAll(/\]\(\s*<?([^)\s>]+)>?[^)]*\)/g)]
    .map(([, target]) => target)
    .filter((target) => !/^([a-z][a-z0-9+.-]*:|#|\/)/i.test(target))
    .filter((target) => !exists(join(ROOT, dirname(file), decodeURI(target.split('#')[0]))));
}

export function obsoleteStatements(file, content) {
  return obsoleteClaims
    .filter(({ files, pattern }) => files.test(file) && pattern.test(content))
    .map(({ reason }) => reason);
}

async function main() {
  const files = execFileSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '*.md'],
    { cwd: ROOT, encoding: 'utf8' },
  )
    .split('\0')
    .filter((file) => file && existsSync(join(ROOT, file)));
  const unformatted = new Set(readFileSync(join(ROOT, UNFORMATTED), 'utf8').split('\n'));
  const failures = [];
  for (const file of files) {
    const content = readFileSync(join(ROOT, file), 'utf8');
    for (const target of brokenLinks(file, content))
      failures.push(`${file}: broken link ${target}`);
    for (const reason of obsoleteStatements(file, content)) {
      failures.push(`${file}: obsolete statement (${reason})`);
    }
    if (unformatted.has(file)) continue;
    const config = await resolveConfig(join(ROOT, file));
    if (!(await check(content, { ...config, filepath: file }))) {
      failures.push(`${file}: not formatted (pnpm exec prettier --write ${file})`);
    }
  }
  if (failures.length) {
    process.stderr.write(`Documentation checks failed:\n- ${failures.join('\n- ')}\n`);
    process.exitCode = 1;
  } else {
    process.stdout.write(`Documentation checks passed for ${files.length} files.\n`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
