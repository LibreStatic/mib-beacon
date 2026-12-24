import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isTranslatable, scanSource } from './literal-scan';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../..');
const budgetPath = join(here, 'literal-budget.json');
const budget = JSON.parse(readFileSync(budgetPath, 'utf8')) as Record<string, number>;

function sources(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    // Catalogs are the one place where copy belongs.
    if (statSync(path).isDirectory()) return name === 'i18n' ? [] : sources(path);
    return /\.tsx?$/.test(name) && !/\.(test|d)\.tsx?$/.test(name) ? [path] : [];
  });
}

function scanAll() {
  const result = new Map<string, ReturnType<typeof scanSource>>();
  for (const directory of ['packages/app/src', 'packages/ui/src']) {
    for (const path of sources(join(root, directory))) {
      const literals = scanSource(path, readFileSync(path, 'utf8'));
      if (literals.length) result.set(relative(root, path), literals);
    }
  }
  return result;
}

describe('literal scanner', () => {
  it('finds visible copy in JSX, visible properties and messages', () => {
    const found = scanSource(
      'sample.tsx',
      `const a = <View accessibilityLabel={open ? 'Close panel' : 'Open panel'}>Hello there</View>;
       const b = { title: \`Saved \${name} profile\` };
       toast('Could not save');`,
    ).map(({ text }) => text);
    expect(found).toEqual([
      'Close panel',
      'Open panel',
      'Hello there',
      'Saved … profile',
      'Could not save',
    ]);
  });

  it('ignores catalog keys, identifiers and protocol terms', () => {
    expect(
      scanSource(
        'sample.tsx',
        `const a = <Button title={t('shell.save')} testID="save-row">GET</Button>;`,
      ),
    ).toEqual([]);
    for (const text of ['SNMPv3 OID', '1.3.6.1.2.1', 'application/json', 'sysDescr', '—']) {
      expect(isTranslatable(text), text).toBe(false);
    }
  });
});

describe('raw literal budget', () => {
  const actual = scanAll();

  it('adds no untranslated literal to any file', () => {
    if (process.env.UPDATE_LITERAL_BUDGET === '1') {
      // Only ever lowers a budget; a new literal still fails below.
      for (const file of Object.keys(budget)) {
        const count = actual.get(file)?.length ?? 0;
        if (count === 0) delete budget[file];
        else budget[file] = Math.min(budget[file]!, count);
      }
      writeFileSync(budgetPath, `${JSON.stringify(budget, null, 2)}\n`);
    }
    const over = [...actual]
      .filter(([file, literals]) => literals.length > (budget[file] ?? 0))
      .map(
        ([file, literals]) =>
          `${file}: ${literals.length} > ${budget[file] ?? 0}\n` +
          literals.map(({ line, text }) => `  ${line}: ${text}`).join('\n'),
      );
    expect(over.join('\n'), 'Move the copy to i18n/locales and translate it').toBe('');
  });

  it('keeps every budget as low as the file really is', () => {
    const slack = Object.entries(budget)
      .filter(([file, limit]) => (actual.get(file)?.length ?? 0) < limit)
      .map(([file, limit]) => `${file}: ${actual.get(file)?.length ?? 0} < ${limit}`);
    expect(slack, 'Run with UPDATE_LITERAL_BUDGET=1 to lower the budget').toEqual([]);
    expect(Object.keys(budget).filter((file) => !existsSync(join(root, file)))).toEqual([]);
  });
});
