import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';

const roots: string[] = [];
const scanner = resolve(
  fileURLToPath(new URL('../dev/scan-release-artifacts.mjs', import.meta.url)),
);

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

/** Minimal asar writer: a pickled JSON header followed by the file contents. */
function writeAsar(path: string, directory: string) {
  let offset = 0;
  const contents: Buffer[] = [];
  const files: Record<string, { size: number; offset: string }> = {};
  for (const name of readdirSync(directory)) {
    const content = readFileSync(join(directory, name));
    files[name] = { size: content.length, offset: String(offset) };
    offset += content.length;
    contents.push(content);
  }
  const json = Buffer.from(JSON.stringify({ files }));
  const padded = Math.ceil(json.length / 4) * 4;
  const header = Buffer.alloc(16 + padded);
  header.writeUInt32LE(4, 0);
  header.writeUInt32LE(8 + padded, 4);
  header.writeUInt32LE(4 + padded, 8);
  header.writeUInt32LE(json.length, 12);
  json.copy(header, 16);
  writeFileSync(path, Buffer.concat([header, ...contents]));
}

function scan(name: string, content: string) {
  const root = mkdtempSync(join(tmpdir(), 'mibbeacon-scan-test-'));
  roots.push(root);
  writeFileSync(join(root, name), content);
  return spawnSync(process.execPath, [scanner, root], { encoding: 'utf8' });
}

// Each case spawns the scanner and external archive tools.
describe('release artifact scanner', { timeout: 30_000 }, () => {
  it('gives the root verification command explicit desktop, APK, and AAB payload roots', () => {
    const manifest = JSON.parse(
      readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
    ) as { scripts?: Record<string, string> };
    expect(manifest.scripts?.['verify:artifacts']).toBe(
      'node dev/scan-release-artifacts.mjs apps/desktop/out apps/mobile/android/app/build/outputs/apk/release apps/mobile/android/app/build/outputs/bundle/release',
    );
  });

  it('allows a bundled public root certificate', () => {
    const result = scan(
      'expo-root.pem',
      '-----BEGIN CERTIFICATE-----\npublic certificate data\n-----END CERTIFICATE-----\n',
    );
    expect(result.status, result.stderr).toBe(0);
  });

  it.each(['deb', 'tar.xz', 'asar'])(
    'opens a %s package and finds a MIB and a key inside it',
    (format) => {
      const root = mkdtempSync(join(tmpdir(), 'mibbeacon-scan-test-'));
      const source = mkdtempSync(join(tmpdir(), 'mibbeacon-scan-src-'));
      roots.push(root, source);
      writeFileSync(join(source, 'CISCO-EVIL.mib'), 'vendor DEFINITIONS ::= BEGIN END');
      writeFileSync(join(source, 'id_rsa'), 'private');
      const tar = (archive: string, ...members: string[]) =>
        expect(spawnSync('tar', ['-cJf', archive, '-C', source, ...members]).status).toBe(0);
      if (format === 'tar.xz') tar(join(root, 'payload.tar.xz'), 'CISCO-EVIL.mib', 'id_rsa');
      else if (format === 'asar') writeAsar(join(root, 'app.asar'), source);
      else {
        tar(join(source, 'data.tar.xz'), 'CISCO-EVIL.mib', 'id_rsa');
        expect(
          spawnSync('ar', ['rc', join(root, 'package.deb'), 'data.tar.xz'], { cwd: source }).status,
        ).toBe(0);
      }

      const result = spawnSync(process.execPath, [scanner, root], { encoding: 'utf8' });

      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain('CISCO-EVIL.mib: bundled MIB document');
      expect(result.stderr).toContain('id_rsa: sensitive filename');
    },
  );

  it.each(['broken.deb', 'installer.msi', 'broken.tar.xz', 'app.asar'])(
    'fails instead of passing when it cannot open %s',
    (name) => {
      const result = scan(name, 'not an archive');

      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain(name);
    },
  );

  it('searches text files larger than one read chunk', () => {
    const result = scan(
      'bundle.js',
      `${'x'.repeat(9 * 1024 * 1024)}-----BEGIN PRIVATE KEY-----\\nMIIEvQIBADANBg`,
    );

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('PRIVATE KEY');
  });

  it('allows the standard base modules of net-snmp and a bare key header in parser code', () => {
    const root = mkdtempSync(join(tmpdir(), 'mibbeacon-scan-test-'));
    roots.push(root);
    const mibs = join(root, 'node_modules/net-snmp/lib/mibs');
    mkdirSync(mibs, { recursive: true });
    writeFileSync(join(mibs, 'IF-MIB.mib'), 'IF-MIB DEFINITIONS ::= BEGIN END');
    writeFileSync(
      join(root, 'parser.js'),
      'const header = /^-----BEGIN OPENSSH PRIVATE KEY-----(?:\\r\\n|\\n)/;',
    );

    const result = spawnSync(process.execPath, [scanner, root], { encoding: 'utf8' });

    expect(result.status, result.stderr).toBe(0);
  });

  it('allows only the public probe key that ssh2 ships', () => {
    const probe = "'-----BEGIN PRIVATE KEY-----\\r\\nMC4CAQAwBQYDK2VwBCIEIHKj+sVa9WcD' + '/q2D'";
    expect(scan('constants.js', probe).status).toBe(0);
    expect(
      scan('other.js', probe.replace('MC4CAQAwBQYDK2VwBCIEIHKj', 'MIIEvQIBADANBg')).status,
    ).not.toBe(0);
  });

  it('rejects private key content even when stored in a pem file', () => {
    const result = scan(
      'signing.pem',
      '-----BEGIN PRIVATE KEY-----\nsecret material\n-----END PRIVATE KEY-----\n',
    );
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('PRIVATE KEY');
  });
});
