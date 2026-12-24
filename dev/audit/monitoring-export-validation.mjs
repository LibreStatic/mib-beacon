#!/usr/bin/env node
/**
 * Validates monitoring exports.
 *
 * Always: renders sample exports from the bundled MIBs, parses them and the
 * golden fixtures as YAML, and scans the fixtures for deployment secrets.
 *
 * With MONITORING_EXPORT_RUN_DOCKER=1: runs the official snmp_exporter 0.30.1
 * generator and config check, and imports the template into a disposable
 * Zabbix 7.4. The containers are removed afterwards.
 */
/* global fetch, AbortSignal */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const FIXTURE = join(ROOT, 'dev/monitoring-export-fixture');
const EXPORT_FIXTURES = join(ROOT, 'packages/core/src/exports/fixtures');
const { parse } = createRequire(join(ROOT, 'packages/core/package.json'))('yaml');

const SECRET_PATTERNS = [
  /\bcommunity\s*:\s*(?!\$\{|<SET_|replace_me)[^\s#"']+/i,
  /\b(password|passwd|secret|private_key|priv_password|auth_password)\s*:/i,
  /\b(tenant[_-]?id|host[_-]?address|target[_-]?address)\s*:/i,
  /\b(?:https?|snmp):\/\/[^\s"']+@/i,
];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function filesUnder(path) {
  if (!existsSync(path)) return [];
  if (statSync(path).isFile()) return [path];
  return readdirSync(path).flatMap((name) => filesUnder(join(path, name)));
}

function run(command, args, env = {}) {
  const result = spawnSync(command, args, {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, ...env },
    maxBuffer: 32 * 1024 * 1024,
  });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  assert(result.status === 0, `${command} ${args.join(' ')} failed:\n${output.slice(-4000)}`);
  return result.stdout;
}

function validateFixtures() {
  const paths = filesUnder(EXPORT_FIXTURES);
  assert(paths.length > 0, 'No monitoring export fixtures found');
  for (const path of paths) {
    const text = readFileSync(path, 'utf8');
    parse(text);
    const lines = text.split(/\r?\n/);
    for (const [index, line] of lines.entries()) {
      if (/\$\{[^}]+\}|<SET_IN_[A-Z]+>|replace_me/i.test(line)) continue;
      assert(
        !SECRET_PATTERNS.some((pattern) => pattern.test(line)),
        `secret-like value in ${relative(ROOT, path)}:${index + 1}`,
      );
    }
  }
  return paths.length;
}

function generateSample(directory) {
  run('pnpm', [
    '--filter',
    '@mibbeacon/core',
    'exec',
    'tsx',
    join(FIXTURE, 'generate-sample.ts'),
    directory,
  ]);
  const generator = parse(readFileSync(join(directory, 'generator.yml'), 'utf8'));
  const [module] = Object.values(generator.modules);
  assert(Array.isArray(module.walk) && module.walk.length > 0, 'generator.yml has no walk list');
  const template = parse(readFileSync(join(directory, 'template.yaml'), 'utf8')).zabbix_export;
  assert(template.version === '7.4', 'template.yaml is not a Zabbix 7.4 export');
}

async function zabbixCall(url, method, params, token) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json-rpc',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ jsonrpc: '2.0', method, params, id: 1 }),
    signal: AbortSignal.timeout(30_000),
  });
  const payload = await response.json();
  if (payload.error) throw new Error(`${method}: ${payload.error.data ?? payload.error.message}`);
  return payload.result;
}

/** The web API answers before the server finishes creating the schema, so log-in is retried. */
async function zabbixLogin(url) {
  const deadline = Date.now() + 300_000;
  for (;;) {
    try {
      // Factory account of the throwaway instance created seconds ago.
      return await zabbixCall(url, 'user.login', { username: 'Admin', password: 'zabbix' });
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await sleep(3000);
    }
  }
}

async function importTemplate(url, source) {
  const token = await zabbixLogin(url);
  const create = { createMissing: true, updateExisting: true };
  await zabbixCall(
    url,
    'configuration.import',
    {
      format: 'yaml',
      source,
      rules: {
        template_groups: create,
        templates: create,
        items: { createMissing: true },
        discoveryRules: { createMissing: true },
        valueMaps: { createMissing: true },
      },
    },
    token,
  );
  const name = parse(source).zabbix_export.templates[0].template;
  const [template] = await zabbixCall(
    url,
    'template.get',
    { filter: { host: name }, selectItems: 'count', selectDiscoveries: 'count' },
    token,
  );
  assert(template, 'The imported template does not exist');
  assert(Number(template.items) > 0, 'The imported template has no items');
  assert(Number(template.discoveries) > 0, 'The imported template has no discovery rules');
  const prototypes = await zabbixCall(
    url,
    'itemprototype.get',
    { templateids: template.templateid, countOutput: true },
    token,
  );
  assert(Number(prototypes) > 0, 'The imported template has no item prototypes');
  return `${template.items} items, ${template.discoveries} discovery rules, ${prototypes} item prototypes`;
}

async function validateWithContainers(directory) {
  const project = process.env.MONITORING_COMPOSE_PROJECT ?? 'mibbeacon-monitoring-validate';
  const env = {
    MONITORING_WORKDIR: directory,
    MONITORING_UID: String(process.getuid?.() ?? 1000),
    MONITORING_GID: String(process.getgid?.() ?? 1000),
  };
  const compose = (...args) =>
    run('docker', ['compose', '-p', project, '-f', join(FIXTURE, 'compose.yml'), ...args], env);
  try {
    compose(
      'run',
      '--rm',
      'generator',
      'generate',
      // net-snmp rejects the TRAP-TYPE macros in one bundled RFC MIB, which the sample never uses.
      '--no-fail-on-parse-errors',
      '-g',
      '/work/generator.yml',
      '-o',
      '/work/snmp.yml',
      '-m',
      '/work/mibs',
    );
    console.log('snmp_exporter generator 0.30.1: accepted generator.yml');
    compose(
      'run',
      '--rm',
      'exporter-check',
      '--config.file=/work/snmp.yml',
      '--config.expand-environment-variables',
      '--dry-run',
    );
    console.log('snmp_exporter 0.30.1 config check: PASS');
    compose('up', '-d', 'zabbix-web');
    const address = compose('port', 'zabbix-web', '8080').trim();
    const version = await importTemplate(
      `http://${address}/api_jsonrpc.php`,
      readFileSync(join(directory, 'template.yaml'), 'utf8'),
    );
    console.log(`Zabbix 7.4 import: PASS (${version})`);
  } finally {
    compose('--profile', 'tools', 'down', '--volumes', '--remove-orphans');
  }
}

const fixtureCount = validateFixtures();
const directory = mkdtempSync(join(tmpdir(), 'mibbeacon-monitoring-'));
try {
  generateSample(directory);
  console.log(`YAML parse: PASS (${fixtureCount} golden fixtures and 2 generated exports)`);
  if (process.env.MONITORING_EXPORT_RUN_DOCKER === '1') await validateWithContainers(directory);
  else console.log('Official validators: NOT RUN (set MONITORING_EXPORT_RUN_DOCKER=1).');
} finally {
  rmSync(directory, { recursive: true, force: true });
}
