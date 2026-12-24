import { describe, expect, it } from 'vitest';
import type { TcpSocket, TcpSocketFactory } from '@mibbeacon/transport';
import { PassiveFtpClient } from './ftp';

/**
 * A server that answers MLSD and LIST with the given listings. With `mlsd: null` it does not
 * know MLSD and resets the open data connection, as vsftpd does.
 */
function server(listings: { mlsd: string | null; list?: string }) {
  const commands: string[] = [];
  let send: (text: string) => void = () => undefined;
  let data: { send(text: string): void; close(): void; reset(): void } | undefined;
  const socket = (): TcpSocket => {
    const onData = new Set<(bytes: Uint8Array) => void>();
    const onClose = new Set<() => void>();
    const onError = new Set<(error: Error) => void>();
    const emit = (text: string) =>
      onData.forEach((listener) => listener(new TextEncoder().encode(text)));
    let control = false;
    return {
      async connect(port) {
        control = port === 21;
        if (control) {
          send = emit;
          // After the client has attached its reader.
          setTimeout(() => emit('220 ready\r\n'), 5);
        } else
          data = {
            send: emit,
            close: () => onClose.forEach((listener) => listener()),
            reset: () => onError.forEach((listener) => listener(new Error('read ECONNRESET'))),
          };
      },
      async startTls() {},
      async write(bytes) {
        const command = new TextDecoder().decode(bytes).trim();
        const verb = command.split(' ')[0]!;
        commands.push(verb);
        queueMicrotask(() => {
          if (verb === 'USER') send('230 logged in\r\n');
          else if (verb === 'TYPE') send('200 ok\r\n');
          else if (verb === 'PASV') send('227 Entering Passive Mode (127,0,0,1,4,1)\r\n');
          else if (verb === 'MLSD' && listings.mlsd === null) {
            send('500 Unknown command.\r\n');
            data!.reset();
          } else if (verb === 'MLSD' || verb === 'LIST') {
            send('150 opening\r\n');
            queueMicrotask(() => {
              data!.send((verb === 'MLSD' ? listings.mlsd : listings.list) ?? '');
              data!.close();
              send('226 done\r\n');
            });
          } else send('221 bye\r\n');
        });
      },
      onData: (listener) => (onData.add(listener), () => onData.delete(listener)),
      onError: (listener) => (onError.add(listener), () => onError.delete(listener)),
      onClose: (listener) => (onClose.add(listener), () => onClose.delete(listener)),
      async end() {},
    };
  };
  const factory: TcpSocketFactory = { create: socket };
  return { factory, commands };
}

const list = (factory: TcpSocketFactory) =>
  new PassiveFtpClient(factory).list({
    host: 'ftp.example.test',
    secure: 'none',
    path: '/mibs',
    timeoutMs: 1_000,
  });

describe('FTP directory listing formats', () => {
  it.each([
    ['ProFTPD', 'modify=20250101000000;perm=adfr;size=42;type=file;unique=1; IF-MIB.mib'],
    ['Pure-FTPd', 'type=file;size=42;sizd=42;modify=20250101000000;UNIX.mode=0644; IF-MIB.mib'],
    ['IIS and FileZilla', 'Modify=20250101000000.123;Size=42;Type=File; IF-MIB.mib'],
  ])('reads %s MLSD facts in any order and case', async (_name, line) => {
    const fixture = server({
      mlsd: `Type=cdir;Modify=20250101000000; .\r\n${line}\r\ntype=dir;modify=20250101000000; vendor\r\n`,
    });
    const result = await list(fixture.factory);
    expect(result.entries).toEqual([
      expect.objectContaining({ name: 'IF-MIB.mib', kind: 'file', size: 42 }),
      expect.objectContaining({ name: 'vendor', kind: 'directory' }),
    ]);
    expect(fixture.commands).not.toContain('LIST');
  });

  // An unhandled rejection here ended the whole server process; Vitest fails on one too.
  it('falls back to LIST when the server refuses MLSD and resets the data connection', async () => {
    const fixture = server({
      mlsd: null,
      list: '-rw-r--r-- 1 ftp ftp 42 Jan 01 2025 IF-MIB.mib\r\n',
    });
    const result = await list(fixture.factory);
    expect(result.entries).toEqual([expect.objectContaining({ name: 'IF-MIB.mib', kind: 'file' })]);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  it('falls back to LIST when MLSD returns no facts', async () => {
    const fixture = server({
      mlsd: 'IF-MIB.mib\r\n',
      list: '-rw-r--r-- 1 ftp ftp 42 Jan 01 2025 IF-MIB.mib\r\n',
    });
    const result = await list(fixture.factory);
    expect(result.entries).toEqual([expect.objectContaining({ name: 'IF-MIB.mib', kind: 'file' })]);
    expect(fixture.commands).toContain('LIST');
  });
});
