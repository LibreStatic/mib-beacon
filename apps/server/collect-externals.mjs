// Copies the native modules that esbuild leaves external, with their production
// dependencies, into a flat node_modules directory for the runtime images.
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const target = process.argv[2];
if (!target) throw new Error('Usage: node collect-externals.mjs <node_modules directory>');

const root = path.resolve(import.meta.dirname, '../..');
const copied = new Set();

function findPackage(name, fromDirectory) {
  for (const base of createRequire(path.join(fromDirectory, 'package.json')).resolve.paths(name)) {
    const candidate = path.join(base, name);
    if (existsSync(path.join(candidate, 'package.json'))) return realpathSync(candidate);
  }
  throw new Error(`Runtime dependency ${name} was not found from ${fromDirectory}`);
}

function copy(name, fromDirectory) {
  if (copied.has(name)) return;
  copied.add(name);
  const source = findPackage(name, fromDirectory);
  const manifest = JSON.parse(readFileSync(path.join(source, 'package.json'), 'utf8'));
  cpSync(source, path.join(target, name), { recursive: true, dereference: true });
  for (const dependency of Object.keys(manifest.dependencies ?? {})) copy(dependency, source);
}

mkdirSync(target, { recursive: true });
// cpu-features is an optional accelerator of ssh2 and is skipped when it is not installed.
copy('argon2', path.join(root, 'packages/control-plane'));
console.log(`Copied runtime externals: ${[...copied].join(', ')}`);
