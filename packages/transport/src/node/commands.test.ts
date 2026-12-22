import { describe, expect, it } from 'vitest';
import { nodeCommandRunner } from './commands';

describe('node command runner', () => {
  it('runs direct commands without an implicit shell and caps output', async () => {
    const result = await nodeCommandRunner.run(
      process.execPath,
      ['-e', 'process.stdout.write("123456")'],
      {
        maxOutputBytes: 4,
      },
    );
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('1234');
    expect(result.truncated).toBe(true);
  });

  it('returns every complete line of stdout and stderr, not only the unterminated tail', async () => {
    const lines: string[] = [];
    const result = await nodeCommandRunner.run(
      process.execPath,
      ['-e', 'process.stdout.write("one\\ntwo\\ntail"); process.stderr.write("bad\\n")'],
      { onLine: (line, stream) => stream === 'stdout' && lines.push(line) },
    );
    expect(result.stdout).toBe('one\ntwo\ntail');
    expect(result.stderr).toBe('bad\n');
    expect(result.truncated).toBeUndefined();
    expect(lines).toEqual(['one', 'two', 'tail']);
  });

  it('keeps multi-byte characters split across chunks and does not report them as truncated', async () => {
    const result = await nodeCommandRunner.run(process.execPath, [
      '-e',
      'process.stdout.write(Buffer.from([0xc3])); setTimeout(() => process.stdout.write(Buffer.from([0xa9, 0x0a])), 50)',
    ]);
    expect(result.stdout).toBe('é\n');
    expect(result.truncated).toBeUndefined();
  });

  it('uses an explicit POSIX shell only for the shell tier', async () => {
    const result = await nodeCommandRunner.run('printf "%s" shell-ok', [], { kind: 'shell' });
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('shell-ok');
  });

  it('passes shell arguments as positional parameters instead of concatenating them', async () => {
    const hostile = 'a; echo injected $(id)';
    const result = await nodeCommandRunner.run('printf "%s" "$1"', [hostile], { kind: 'shell' });
    expect(result.stdout).toBe(hostile);
  });

  it('gives a process with an explicit environment nothing but PATH and that environment', async () => {
    process.env.MIBBEACON_TEST_SECRET = 'leak';
    try {
      const lines: string[] = [];
      await nodeCommandRunner.run('/usr/bin/env', [], {
        env: { ONLY: 'this' },
        onLine: (line) => lines.push(line),
      });
      expect(lines).toContain('ONLY=this');
      expect(lines.join('\n')).not.toContain('MIBBEACON_TEST_SECRET');
      expect(lines.join('\n')).not.toContain('HOME=');
    } finally {
      delete process.env.MIBBEACON_TEST_SECRET;
    }
  });
});
