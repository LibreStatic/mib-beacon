import { createHash } from 'node:crypto';
import type { AddressInfo, Socket } from 'node:net';
import { createServer as createTcpServer } from 'node:net';
import ssh2 from 'ssh2';
import { afterEach, describe, expect, it } from 'vitest';
import { createInMemorySecretStore } from './secrets';
import { createNodeSshFileClient } from './ssh';

const { Server, utils } = ssh2;
const { STATUS_CODE } = utils.sftp;
const hostKey = utils.generateKeyPairSync('ed25519');
const parsed = utils.parseKey(hostKey.public);
if (parsed instanceof Error) throw parsed;
const publicBlob = (Array.isArray(parsed) ? parsed[0]! : parsed).getPublicSSH();
const paddedFingerprint = createHash('sha256').update(publicBlob).digest('base64');

interface Fixture {
  /** File names in /mibs. */
  files?: string[];
  /** Link name to resolved target; `null` dangles. */
  links?: Record<string, string | null>;
  /** Accept the listing request and never answer it. */
  hangReaddir?: boolean;
  dropOnReaddir?: boolean;
}

const cleanup: (() => void)[] = [];
afterEach(() => cleanup.splice(0).forEach((close) => close()));

async function sshServer(fixture: Fixture = {}) {
  const sockets: Socket[] = [];
  const passwords: string[] = [];
  const server = new Server({ hostKeys: [hostKey.private] }, (client) => {
    client.on('error', () => undefined);
    client.on('authentication', (context) => {
      if (context.method === 'password') passwords.push(context.password);
      if (context.method === 'password') context.accept();
      else context.reject(['password']);
    });
    client.on('ready', () => {
      client.on('session', (accept) => {
        accept().on('sftp', (acceptSftp) => {
          const sftp = acceptSftp();
          const listed = new Set<number>();
          let handles = 0;
          const attrs = (mode: number) => ({ mode, uid: 0, gid: 0, size: 1, atime: 0, mtime: 0 });
          sftp.on('REALPATH', (id, path) => {
            const name = path.slice('/mibs/'.length);
            const link = fixture.links?.[name];
            if (link === null) return sftp.status(id, STATUS_CODE.NO_SUCH_FILE);
            sftp.name(id, [{ filename: link ?? path, longname: '', attrs: attrs(0o100644) }]);
          });
          sftp.on('LSTAT', (id) => sftp.attrs(id, attrs(0o100644)));
          sftp.on('OPENDIR', (id) => {
            const handle = Buffer.alloc(4);
            handle.writeUInt32BE(handles++);
            sftp.handle(id, handle);
          });
          sftp.on('READDIR', (id, handle) => {
            if (fixture.hangReaddir) return;
            if (fixture.dropOnReaddir) return sockets.forEach((socket) => socket.destroy());
            const key = handle.readUInt32BE(0);
            if (listed.has(key)) return sftp.status(id, STATUS_CODE.EOF);
            listed.add(key);
            const names = [...(fixture.files ?? []), ...Object.keys(fixture.links ?? {})];
            sftp.name(
              id,
              names.map((filename) => ({
                filename,
                longname: filename,
                attrs: attrs(fixture.links && filename in fixture.links ? 0o120777 : 0o100644),
              })),
            );
          });
          sftp.on('CLOSE', (id) => sftp.status(id, STATUS_CODE.OK));
        });
      });
    });
  });
  // A TCP front so the test can cut the connection from the server side.
  const front = createTcpServer((socket) => {
    sockets.push(socket);
    socket.on('error', () => undefined);
    server.injectSocket(socket);
  });
  await new Promise<void>((resolve) => front.listen(0, '127.0.0.1', resolve));
  cleanup.push(() => {
    sockets.forEach((socket) => socket.destroy());
    front.close();
  });
  return { port: (front.address() as AddressInfo).port, passwords };
}

async function client() {
  const secrets = { ...createInMemorySecretStore(), isEncrypted: () => true };
  await secrets.set('password', 'fixture-password');
  return createNodeSshFileClient({ secrets });
}

const connection = (port: number) => ({
  host: '127.0.0.1',
  port,
  username: 'mib',
  credentialRef: 'password',
  credentialKind: 'password' as const,
  hostKeySha256: paddedFingerprint.replace(/=+$/, ''),
  root: '/mibs',
});

describe('node SSH file client against a local server', () => {
  it('reads the host key without sending a credential', async () => {
    const server = await sshServer();
    const probe = await (
      await client()
    ).probeHostKey({
      ...connection(server.port),
      hostKeySha256: undefined,
    });
    expect(probe).toEqual({
      fingerprintSha256: paddedFingerprint.replace(/=+$/, ''),
      status: 'requires-confirmation',
    });
    expect(server.passwords).toEqual([]);
  });

  it('never sends the password to a server with another host key', async () => {
    const server = await sshServer();
    await expect(
      (await client()).listSftp({ ...connection(server.port), hostKeySha256: 'A'.repeat(43) }),
    ).rejects.toMatchObject({ stage: 'tls-host-key' });
    expect(server.passwords).toEqual([]);
  });

  it('accepts a padded fingerprint with its prefix', async () => {
    const server = await sshServer({ files: ['IF-MIB.mib'] });
    const listing = await (
      await client()
    ).listSftp({
      ...connection(server.port),
      hostKeySha256: `SHA256:${paddedFingerprint}`,
    });
    expect(listing.entries.map((entry) => entry.name)).toEqual(['IF-MIB.mib']);
  });

  it('omits escaping and dangling links instead of failing the listing', async () => {
    const server = await sshServer({
      files: ['IF-MIB.mib'],
      links: { 'outside.mib': '/etc/passwd', 'gone.mib': null },
    });
    const listing = await (await client()).listSftp(connection(server.port));
    expect(listing.entries.map((entry) => entry.name)).toEqual(['IF-MIB.mib']);
  });

  it('applies the module filter before the entry limit', async () => {
    const files = Array.from({ length: 1_200 }, (_, index) => `M${index}-MIB.mib`);
    const server = await sshServer({ files });
    const ssh = await client();
    await expect(ssh.listSftp(connection(server.port))).resolves.toMatchObject({
      truncated: true,
    });
    const filtered = await ssh.listSftp({
      ...connection(server.port),
      filter: (name) => name === 'M1150-MIB.mib',
    });
    expect(filtered.entries.map((entry) => entry.name)).toEqual(['M1150-MIB.mib']);
    expect(filtered.truncated).toBe(false);
  }, 30_000);

  it('rejects when the connection drops after it was ready', async () => {
    const server = await sshServer({ dropOnReaddir: true });
    await expect((await client()).listSftp(connection(server.port))).rejects.toMatchObject({
      stage: 'connect',
    });
  });

  it('times out an operation the server never answers', async () => {
    const server = await sshServer({ hangReaddir: true });
    await expect(
      (await client()).listSftp({ ...connection(server.port), timeoutMs: 500 }),
    ).rejects.toMatchObject({ stage: 'timeout' });
  });

  it('rejects an abort during the handshake', async () => {
    // A peer that accepts the connection and never speaks SSH.
    const silent = createTcpServer((socket) => socket.on('error', () => undefined));
    await new Promise<void>((resolve) => silent.listen(0, '127.0.0.1', resolve));
    cleanup.push(() => silent.close());
    const controller = new AbortController();
    const pending = (await client()).listSftp({
      ...connection((silent.address() as AddressInfo).port),
      signal: controller.signal,
    });
    setTimeout(() => controller.abort(), 50);
    await expect(pending).rejects.toThrow(/aborted/);
  });
});
