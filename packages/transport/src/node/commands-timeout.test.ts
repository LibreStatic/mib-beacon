import { describe, expect, it } from 'vitest';

import { nodeCommandRunner } from './commands';

describe.skipIf(process.platform === 'win32')('command time limit', () => {
  it('settles although a detached child still holds the output', async () => {
    const started = Date.now();
    const result = await nodeCommandRunner.run('/bin/sh', ['-c', 'setsid sleep 9 & exit 0'], {
      timeoutMs: 300,
    });
    expect(result.timedOut).toBe(true);
    expect(Date.now() - started).toBeLessThan(6_000);
  }, 20_000);

  it('reports a timeout even when the command exits 0 after being stopped', async () => {
    const result = await nodeCommandRunner.run(
      '/bin/sh',
      ['-c', 'trap "exit 0" TERM; while :; do sleep 0.1; done'],
      { timeoutMs: 300 },
    );
    expect(result).toMatchObject({ timedOut: true });
  }, 20_000);
});
