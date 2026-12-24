// Scan release payloads for bundled MIB documents and secrets.
//
// Every container is opened, recursively: desktop packages, mobile archives and
// app.asar. A container that cannot be opened is a violation, never a silent pass.
// External tools (ubuntu-latest names): unzip, tar, ar (binutils), bsdtar
// (libarchive-tools), 7z (p7zip-full), unsquashfs (squashfs-tools), flatpak and
// ostree.
import { Buffer } from 'node:buffer';
import {
  chmodSync,
  closeSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
  writeSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { gunzipSync } from 'node:zlib';

const forbiddenMibExtension = /\.(mib|my|smi)$/i;
// Standard IETF/IANA base modules that ship inside the net-snmp dependency.
const standardMibs =
  /(^|\/)node_modules\/net-snmp\/lib\/mibs\/(IANAifType-MIB|IF-MIB|RFC1155-SMI|RFC1158-MIB|RFC-1212|RFC1213-MIB|RFC-1215|SNMPv2-CONF|SNMPv2-MIB|SNMPv2-SMI|SNMPv2-TC)\.mib$/;
const sensitiveName =
  /(^|\/)(\.env(?:\..*)?|id_(?:rsa|dsa|ecdsa|ed25519)|google-services\.json|[^/]+\.(?:key|p12|pfx|jks|keystore))$/i;
const textExtension =
  /\.(js|cjs|mjs|bundle|json|html|xml|txt|yml|yaml|plist|md|pem|sh|conf|ini|desktop)$/i;
const secretPatterns = [
  // A header followed by key material; a bare header in parser source is not a key.
  // The lookahead exempts the throwaway Ed25519 key that ssh2 publishes to probe
  // runtime crypto support; it protects nothing.
  /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----(?:\r?\n|(?:\\r)?\\n)(?!-----|MC4CAQAwBQYDK2VwBCIEIHKj\+sVa9WcD)[A-Za-z0-9+/]/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}\b/,
  /\bAIza[0-9A-Za-z_-]{35}\b/,
];

const roots = process.argv.slice(2).map((path) => resolve(path));
if (!roots.length) throw new Error('Usage: node dev/scan-release-artifacts.mjs PATH [...]');

const temporary = [];
const violations = [];
let containers = 0;

function run(command, args, cwd) {
  return spawnSync(command, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function check(result) {
  if (result.error) throw new Error(result.error.message);
  if (result.status !== 0) {
    throw new Error((result.stderr || result.stdout || `exit ${result.status}`).trim());
  }
}

function sevenZip(path, destination) {
  const result = run('7z', ['x', '-y', '-bd', `-o${destination}`, path]);
  // 7-Zip reports the /Applications link of a disk image as an error after
  // extracting everything else.
  const errors = `${result.stdout}\n${result.stderr}`
    .split('\n')
    .filter((line) => line.startsWith('ERROR'));
  if (errors.length && errors.every((line) => /dangerous (symbolic )?link/i.test(line))) return;
  check(result);
}

/** Byte offset of the squashfs payload: the end of the ELF runtime. */
function appImagePayloadOffset(path) {
  const header = Buffer.alloc(64);
  const handle = openSync(path, 'r');
  try {
    readSync(handle, header, 0, header.length, 0);
  } finally {
    closeSync(handle);
  }
  if (header.toString('latin1', 0, 4) !== '\x7fELF' || header[4] !== 2 || header[5] !== 1) {
    throw new Error('not a 64-bit little-endian AppImage');
  }
  return (
    Number(header.readBigUInt64LE(0x28)) + header.readUInt16LE(0x3a) * header.readUInt16LE(0x3c)
  );
}

function copyFrom(path, offset, destination) {
  const source = openSync(path, 'r');
  const target = openSync(destination, 'w');
  try {
    const chunk = Buffer.alloc(4 * 1024 * 1024);
    for (let position = offset; ;) {
      const read = readSync(source, chunk, 0, chunk.length, position);
      if (!read) break;
      writeSync(target, chunk, 0, read);
      position += read;
    }
  } finally {
    closeSync(source);
    closeSync(target);
  }
}

function extractAppImage(path, destination) {
  const offset = appImagePayloadOffset(path);
  const root = join(destination, 'root');
  const result = run('unsquashfs', ['-q', '-n', '-o', String(offset), '-d', root, path]);
  if (result.error?.code !== 'ENOENT') return check(result);
  const payload = `${destination}.squashfs`;
  temporary.push(payload);
  copyFrom(path, offset, payload);
  sevenZip(payload, destination);
}

function extractAsar(path, destination) {
  const handle = openSync(path, 'r');
  try {
    // Chromium pickle: [4][header size][header pickle size][JSON length][JSON].
    const prefix = Buffer.alloc(16);
    readSync(handle, prefix, 0, 16, 0);
    const headerSize = prefix.readUInt32LE(4);
    const jsonSize = prefix.readUInt32LE(12);
    if (prefix.readUInt32LE(0) !== 4 || jsonSize > headerSize) {
      throw new Error('not an asar archive');
    }
    const json = Buffer.alloc(jsonSize);
    readSync(handle, json, 0, jsonSize, 16);
    const write = (node, directory) => {
      for (const [name, entry] of Object.entries(node.files)) {
        if (name === '..' || name.includes('/') || name.includes('\\')) {
          throw new Error(`unsafe entry name ${name}`);
        }
        const target = join(directory, name);
        if (entry.files) {
          mkdirSync(target);
          write(entry, target);
        } else if (entry.unpacked || entry.link !== undefined) {
          // Unpacked files sit beside the archive and are walked there.
          writeFileSync(target, '');
        } else {
          const content = Buffer.alloc(entry.size);
          readSync(handle, content, 0, entry.size, 8 + headerSize + Number(entry.offset));
          writeFileSync(target, content);
        }
      }
    };
    write(JSON.parse(json.toString('utf8')), destination);
  } finally {
    closeSync(handle);
  }
}

function extractFlatpak(path, destination) {
  const repository = `${destination}.repo`;
  temporary.push(repository);
  check(run('ostree', ['init', `--repo=${repository}`, '--mode=archive']));
  check(run('flatpak', ['build-import-bundle', repository, path]));
  const refs = run('ostree', ['refs', `--repo=${repository}`]);
  check(refs);
  const ref = refs.stdout.split('\n').find(Boolean);
  if (!ref) throw new Error('bundle contains no ref');
  check(run('ostree', ['checkout', `--repo=${repository}`, '-U', ref, join(destination, 'root')]));
}

/** First matching rule wins. A null extractor marks a format that cannot be opened. */
const containerRules = [
  [/\.(apk|aab|ipa|zip|jar)$/i, (path, to) => check(run('unzip', ['-qq', path, '-d', to]))],
  [/\.asar$/i, extractAsar],
  [/\.deb$/i, (path, to) => check(run('ar', ['x', path], to))],
  [
    /\.(tar|tar\.gz|tgz|tar\.xz|txz|tar\.bz2|tar\.zst)$/i,
    (path, to) => check(run('tar', ['-xf', path, '-C', to])),
  ],
  [/\.rpm$/i, (path, to) => check(run('bsdtar', ['-xf', path, '-C', to]))],
  [/\.AppImage$/i, extractAppImage],
  [/\.flatpak$/i, extractFlatpak],
  // The NSIS installer; other executables are program binaries, not containers.
  [/(^|\/)MIB-Beacon-[^/]*\.exe$/i, sevenZip],
  [/\.(dmg|7z)$/i, sevenZip],
  [/\.(msi|msix|appx|pkg|snap|rar|cab|iso|cpio|xz|bz2|zst|lzma)$/i, null],
];

function scanContent(name, label, read) {
  if (!textExtension.test(name)) return;
  const found = new Set();
  let tail = '';
  for (const chunk of read()) {
    const window = tail + chunk;
    for (const pattern of secretPatterns) if (pattern.test(window)) found.add(pattern);
    tail = window.slice(-256);
  }
  for (const pattern of found)
    violations.push(`${label}: content matches secret pattern ${pattern}`);
}

function* fileChunks(path) {
  const handle = openSync(path, 'r');
  try {
    const chunk = Buffer.alloc(4 * 1024 * 1024);
    for (;;) {
      const read = readSync(handle, chunk, 0, chunk.length, null);
      if (!read) return;
      yield chunk.toString('latin1', 0, read);
    }
  } finally {
    closeSync(handle);
  }
}

function checkName(label) {
  if (forbiddenMibExtension.test(label) && !standardMibs.test(label.replaceAll(':contents', ''))) {
    violations.push(`${label}: bundled MIB document`);
  }
  if (sensitiveName.test(label)) violations.push(`${label}: sensitive filename`);
}

function inspectFile(path, label) {
  checkName(label);
  if (/\.gz$/i.test(label) && !/\.tar\.gz$/i.test(label)) {
    const inner = label.slice(0, -3);
    checkName(inner);
    try {
      const content = gunzipSync(readFileSync(path));
      scanContent(basename(inner), inner, () => [content.toString('latin1')]);
    } catch (error) {
      violations.push(`${label}: archive could not be inspected (${error.message})`);
    }
    return;
  }
  const rule = containerRules.find(([pattern]) => pattern.test(label));
  if (!rule) return scanContent(basename(label), label, () => fileChunks(path));

  const [, extract] = rule;
  if (!extract) {
    violations.push(`${label}: archive format cannot be inspected`);
    return;
  }
  const destination = mkdtempSync(join(tmpdir(), 'mibbeacon-artifact-'));
  temporary.push(destination);
  try {
    extract(path, destination);
    if (!readdirSync(destination).length) throw new Error('no files were extracted');
  } catch (error) {
    violations.push(`${label}: archive could not be inspected (${error.message})`);
    return;
  }
  containers += 1;
  walk(destination, `${label}:contents`);
}

function walk(path, label) {
  const stat = lstatSync(path);
  // Links either point inside the tree (walked anyway) or outside the payload.
  if (stat.isSymbolicLink()) return;
  if (stat.isDirectory()) {
    if ((stat.mode & 0o700) !== 0o700) chmodSync(path, stat.mode | 0o700);
    for (const entry of readdirSync(path)) walk(join(path, entry), `${label}/${entry}`);
    return;
  }
  if (!stat.isFile()) return;
  if (!(stat.mode & 0o400)) chmodSync(path, stat.mode | 0o400);
  inspectFile(path, label);
}

try {
  for (const root of roots) {
    const shown = relative(process.cwd(), root).replaceAll('\\', '/') || basename(root);
    walk(
      realpathSync(root),
      shown.startsWith('..') ? `${basename(dirname(root))}/${basename(root)}` : shown,
    );
  }
  if (violations.length) {
    throw new Error(`Release artifact scan failed:\n- ${violations.join('\n- ')}`);
  }
  process.stdout.write(
    `Release artifact scan passed for ${roots.length} path(s), ${containers} archive(s) opened: no vendor MIB files or secrets found.\n`,
  );
} finally {
  for (const path of temporary) rmSync(path, { recursive: true, force: true });
}
