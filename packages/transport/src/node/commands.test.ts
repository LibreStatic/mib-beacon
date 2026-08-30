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

  it('uses an explicit POSIX shell only for the shell tier', async () => {
    const result = await nodeCommandRunner.run('printf', ['shell-ok'], { kind: 'shell' });
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('shell-ok');
  });
});
