import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');
/** Set by the launcher for worker processes, never by an operator. */
const INTERNAL = /^MIB_BEACON_WORKER_(GENERATION|RUN|SOCKET_PATH|TENANT_ID)$/;
const VARIABLE = /\b(?:MIB_BEACON_[A-Z_]+|DOCKER_GID)\b/g;

const sources = readdirSync(path.join(root, 'apps/server/src'), { recursive: true })
  .map(String)
  .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
  .map((file) => read(path.join('apps/server/src', file)))
  .join('\n');
const compose = read('compose.yml') + read('compose.rootful.yml');
const readme = read('README.md');
const table = readme.slice(readme.indexOf('#### Configuration variables'));
const documented = new Set(
  [...table.slice(0, table.indexOf('\n## ')).matchAll(/^\| `([A-Z_]+)`/gm)].map((m) => m[1]!),
);
const used = new Set(
  [...(sources + compose).matchAll(VARIABLE)].map((m) => m[0]).filter((v) => !INTERNAL.test(v)),
);

describe('server deployment documentation', () => {
  it('lists exactly the variables that the server and Compose read', () => {
    expect([...documented].sort()).toEqual([...used].sort());
  });

  it('passes every production setting through Compose', () => {
    for (const name of [
      'MIB_BEACON_SERVER_TRUSTED_TLS_PROXY',
      'MIB_BEACON_ALLOWED_ORIGINS',
      'MIB_BEACON_BOOTSTRAP',
      'MIB_BEACON_SERVER_METRICS',
      'MIB_BEACON_WORKER_TRAP_PORTS',
    ])
      expect(read('compose.yml')).toContain(`${name}:`);
  });

  it('keeps the secret key outside the checkout and ignored if it strays', () => {
    expect(readme).not.toContain('.secrets/');
    expect(read('.gitignore')).toContain('.secrets');
    expect(read('.dockerignore')).toContain('.secrets');
  });

  it('requires a Node version that has node:sqlite', () => {
    expect(JSON.parse(read('package.json')).engines.node).toBe('>=22.13');
    expect(readme).not.toContain('20 or newer');
    expect(read('CONTRIBUTING.md')).toContain('Node.js 22.13+');
  });
});
