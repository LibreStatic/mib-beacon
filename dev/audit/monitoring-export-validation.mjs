#!/usr/bin/env node

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const FIXTURE = join(ROOT, 'dev/monitoring-export-fixture');
const EXPORT_FIXTURES = join(ROOT, 'packages/core/src/exports/fixtures');
const PROMETHEUS_VERSION = '0.30.1';
const ZABBIX_VERSION = '7.4';

const SECRET_PATTERNS = [
  /\bcommunity\s*:\s*(?!\$\{|<SET_|replace_me)[^\s#"']+/i,
  /\b(password|passwd|secret|private_key|priv_password|auth_password)\s*:/i,
  /\b(snmpv3?_(auth|priv)_password|snmpv3?_key)\s*:/i,
  /\b(tenant[_-]?id|host[_-]?address|target[_-]?address)\s*:/i,
  /\b(?:https?|snmp):\/\/[^\s"']+@/i,
  /(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?(?![\d.])/,
];

function filesUnder(path) {
  if (!existsSync(path)) return [];
  const entry = statSync(path);
  if (entry.isFile()) return [path];
  return readdirSync(path, { withFileTypes: true }).flatMap((item) =>
    filesUnder(join(path, item.name)),
  );
}

function digestTree(paths) {
  const hash = createHash('sha256');
  for (const path of [...paths].sort()) {
    hash.update(relative(ROOT, path));
    hash.update('\0');
    hash.update(readFileSync(path));
    hash.update('\0');
  }
  return hash.digest('hex');
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function validateVersions(textByFile) {
  const prometheus = [...textByFile.entries()]
    .filter(([file]) => file.includes('/prometheus/'))
    .map(([, text]) => text)
    .join('\n');
  const zabbix = [...textByFile.entries()]
    .filter(([file]) => file.includes('/zabbix/'))
    .map(([, text]) => text)
    .join('\n');
  assert(prometheus.includes(PROMETHEUS_VERSION), `Prometheus validator must be pinned to ${PROMETHEUS_VERSION}`);
  assert(zabbix.includes(ZABBIX_VERSION), `Zabbix validator must be pinned to ${ZABBIX_VERSION}`);
}

function validateSecrets(textByFile) {
  const findings = [];
  for (const [file, text] of textByFile) {
    for (const [lineNumber, line] of text.split(/\r?\n/).entries()) {
      if (line.trimStart().startsWith('#')) continue;
      for (const pattern of SECRET_PATTERNS) {
        if (pattern.test(line) && !/\$\{[^}]+\}|<SET_IN_[A-Z]+>|replace_me/i.test(line)) {
          findings.push(`${relative(ROOT, file)}:${lineNumber + 1}`);
          break;
        }
      }
    }
  }
  assert(findings.length === 0, `secret-like values found: ${findings.join(', ')}`);
}

function maybeValidateDocker() {
  if (process.env.MONITORING_EXPORT_RUN_DOCKER !== '1') {
    console.log('Docker validators: SKIPPED (optional/external-gated; no credentials supplied).');
    return;
  }
  const result = spawnSync('docker', ['compose', '-f', join(FIXTURE, 'compose.yml'), '--profile', 'validators', 'config'], {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: 'pipe',
  });
  assert(result.status === 0, `Docker Compose config failed: ${(result.stderr || result.stdout).trim()}`);
  console.log('Docker validators: COMPOSE CONFIG OK (runtime import/generator validation remains external-gated).');
}

const paths = [...filesUnder(FIXTURE), ...filesUnder(EXPORT_FIXTURES)];
assert(paths.length > 0, 'No monitoring export fixtures found');
const textByFile = new Map(paths.map((path) => [path, readFileSync(path, 'utf8')]));
const firstDigest = digestTree(paths);
const secondDigest = digestTree(paths);
assert(firstDigest === secondDigest, 'fixture digest is not deterministic');
validateVersions(textByFile);
validateSecrets(textByFile);
maybeValidateDocker();

console.log(`Monitoring export validation: PASS (${paths.length} files, deterministic SHA-256 ${firstDigest.slice(0, 12)}…)`);
console.log(`Pinned validators: Prometheus snmp_exporter generator ${PROMETHEUS_VERSION}; Zabbix ${ZABBIX_VERSION}.`);
