import { describe, expect, it } from 'vitest';
import { createInMemorySecretStore, createNodeTransport } from '@mibbeacon/transport/node';
import { FtpSource, PassiveFtpClient } from '../ftp';
import { WebDavSource } from './webdav';

/** See dev/resolver-remote-fixture/README.md. */
const enabled = process.env['MIBBEACON_REMOTE_FIXTURE'] === '1';
const port = (name: string, fallback: number) => Number(process.env[name] ?? fallback);

describe.runIf(enabled)('remote resolver source fixture', () => {
  // SSH sources require encrypted storage; the fixture password is a test value.
  const secrets = { ...createInMemorySecretStore(), isEncrypted: () => true };
  const transport = createNodeTransport({ host: 'cli-local', secrets });

  async function sshTarget(sshPort: number) {
    await secrets.set('fixture', 'mibtest');
    const target = {
      host: '127.0.0.1',
      port: sshPort,
      username: 'mibtest',
      credentialRef: 'fixture',
      credentialKind: 'password' as const,
    };
    const probe = await transport.ssh!.probeHostKey(target);
    return { ...target, hostKeySha256: probe.fingerprintSha256, root: '/srv/mibs' };
  }

  it('lists and reads over SFTP and SCP, omitting links that leave the root', async () => {
    const target = await sshTarget(port('SFTP_PORT', 22220));
    const listing = await transport.ssh!.listSftp({ ...target, path: '' });
    const names = listing.entries.map((entry) => entry.name);
    expect(names).toContain('FIXTURE-MIB.mib');
    expect(names).not.toContain('escape-link.mib');
    expect(names).not.toContain('dangling-link.mib');
    const deep = await transport.ssh!.readSftp({ ...target, path: 'deep/a/b/c/DEEP-MIB.mib' });
    expect(new TextDecoder().decode(deep)).toContain('DEEP-MIB DEFINITIONS');
    const viaScp = await transport.ssh!.readScp({ ...target, path: '-rf.mib' });
    expect(viaScp.byteLength).toBeGreaterThan(0);
  });

  it('rejects the pin of another server', async () => {
    const first = await sshTarget(port('SFTP_PORT', 22220));
    await expect(
      transport.ssh!.listSftp({ ...first, port: port('SFTP_ROTATED_PORT', 22221), path: '' }),
    ).rejects.toMatchObject({ stage: 'tls-host-key' });
  });

  it('browses and fetches over WebDAV', async () => {
    await secrets.set('webdav', 'mibtest');
    const source = new WebDavSource(
      {
        id: 'fixture-webdav',
        kind: 'webdav',
        name: 'Fixture WebDAV',
        enabled: true,
        priority: 0,
        baseUrl: `http://127.0.0.1:${port('WEBDAV_PORT', 28080)}/`,
        root: '/',
        auth: { authKind: 'basic', username: 'mibtest', passwordRef: 'webdav' },
      },
      transport.http,
      (ref) => secrets.get(ref),
    );
    const names = (await source.browse('')).map((entry) => entry.name);
    expect(names).toEqual(expect.arrayContaining(['FIXTURE-MIB.mib', 'MIB Files']));
    await expect(source.browse('MIB Files')).resolves.toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'SYSTEM-PUBLIC-MIB.mib' })]),
    );
    await expect(source.fetch('FIXTURE-MIB')).resolves.toMatchObject({ status: 'found' });
  });

  it('retrieves over FTP and refuses the self-signed FTPS certificate', async () => {
    const config = {
      id: 'fixture-ftp',
      kind: 'ftp' as const,
      name: 'Fixture FTP',
      enabled: true,
      priority: 0,
      host: '127.0.0.1',
      port: port('FTP_PORT', 22121),
      secure: 'none' as const,
      anonymous: true,
      pathTemplate: '/@mib@',
      fixedExtension: 'mib',
    };
    const client = new PassiveFtpClient(transport.tcp);
    await expect(new FtpSource(config, client).fetch('FIXTURE-MIB')).resolves.toMatchObject({
      status: 'found',
      moduleName: 'FIXTURE-MIB',
    });
    await expect(
      new FtpSource({ ...config, secure: 'ftps-explicit' }, client).fetch('FIXTURE-MIB'),
    ).rejects.toThrow(/self.signed|certificate/i);
  }, 40_000);
});
