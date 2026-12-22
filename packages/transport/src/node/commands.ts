import { spawn } from 'node:child_process';
import type { CommandRunner } from '../types';

export const nodeCommandRunner: CommandRunner = {
  run(command, args, options = {}) {
    return new Promise((resolve, reject) => {
      const kind = options.kind ?? 'direct';
      // An explicit env means "only these variables" (plus PATH), never the parent's.
      const env = options.env ? { PATH: process.env.PATH ?? '', ...options.env } : undefined;
      // Own process group, so timeouts and aborts reach grandchildren too.
      const detached = process.platform !== 'win32';
      const spawnOptions = {
        shell: false,
        windowsHide: true,
        detached,
        cwd: options.cwd,
        env,
      } as const;
      // Shell mode runs `command` as the script; `args` are positional parameters and
      // are never concatenated into the script text.
      const child =
        kind === 'shell'
          ? process.platform === 'win32'
            ? spawn(
                'pwsh',
                ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', command, ...args],
                spawnOptions,
              )
            : spawn('/bin/sh', ['-c', command, 'mibbeacon', ...args], spawnOptions)
          : spawn(command, args, spawnOptions);
      const buffers: Record<'stdout' | 'stderr', string> = { stdout: '', stderr: '' };
      const maxBytes = Math.max(1, options.maxOutputBytes ?? 256 * 1024);
      let outputBytes = 0;
      let truncated = false;
      const consume = (stream: 'stdout' | 'stderr', chunk: Buffer) => {
        if (outputBytes >= maxBytes) {
          truncated = true;
          return;
        }
        const remaining = maxBytes - outputBytes;
        const data = chunk.subarray(0, remaining).toString('utf8');
        outputBytes += Buffer.byteLength(data);
        if (data.length < chunk.length) truncated = true;
        buffers[stream] += data;
        const lines = buffers[stream].split(/\r?\n/);
        buffers[stream] = lines.pop() ?? '';
        for (const line of lines) if (line) options.onLine?.(line, stream);
      };
      child.stdout.on('data', (chunk: Buffer) => consume('stdout', chunk));
      child.stderr.on('data', (chunk: Buffer) => consume('stderr', chunk));
      child.once('error', reject);
      child.once('close', (exitCode, signal) => {
        for (const stream of ['stdout', 'stderr'] as const) {
          if (buffers[stream]) options.onLine?.(buffers[stream], stream);
        }
        resolve({
          exitCode,
          ...(signal ? { signal } : {}),
          stdout: buffers.stdout,
          stderr: buffers.stderr,
          ...(truncated ? { truncated: true } : {}),
        });
      });
      const signalTree = (name: NodeJS.Signals) => {
        try {
          if (detached && child.pid) process.kill(-child.pid, name);
          else child.kill(name);
        } catch {
          // The process group already exited.
        }
      };
      let killTimer: ReturnType<typeof setTimeout> | undefined;
      const abort = () => {
        signalTree('SIGTERM');
        killTimer ??= setTimeout(() => signalTree('SIGKILL'), 2_000);
      };
      child.once('close', () => {
        if (killTimer) clearTimeout(killTimer);
      });
      options.signal?.addEventListener('abort', abort, { once: true });
      child.once('close', () => options.signal?.removeEventListener('abort', abort));
      const timeout =
        options.timeoutMs == null
          ? undefined
          : setTimeout(abort, Math.max(1, options.timeoutMs));
      child.once('close', () => {
        if (timeout) clearTimeout(timeout);
      });
    });
  },
};
