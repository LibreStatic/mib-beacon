import { describe, expect, it, vi } from 'vitest';
import { createAutomationExecutor } from './executors';
import type { AutomationRun } from './types';

function run(actionKind: string, snapshot: Record<string, unknown>): AutomationRun {
  return {
    id: 'run-1',
    trigger: { kind: 'trap-rule', trapId: 'trap-1', ruleId: 'rule-1' },
    actionId: 'action-1',
    actionKind,
    actionOrdinal: 0,
    snapshot,
    state: 'running',
    attempt: 1,
    nextAttemptAt: 1,
    createdAt: 1,
    updatedAt: 1,
    revision: 1,
  };
}

describe('automation executors', () => {
  it('rejects unavailable capabilities before performing an action', async () => {
    const notify = vi.fn();
    const executor = createAutomationExecutor({});
    // Nothing was attempted, so this is a definite failure, never an uncertain one.
    await expect(executor.execute(run('notify', { title: 'x', body: 'y' }))).resolves.toMatchObject({
      state: 'failed',
      errorCode: 'CAPABILITY_UNAVAILABLE',
    });
    expect(notify).not.toHaveBeenCalled();
  });

  it('reads SMTP secrets only at execution and never returns them in output', async () => {
    const send = vi.fn().mockResolvedValue({ accepted: ['ops@example.test'], rejected: [] });
    const get = vi.fn().mockResolvedValue('smtp-secret');
    const executor = createAutomationExecutor({
      email: { send },
      secrets: { get, set: vi.fn(), delete: vi.fn(), isEncrypted: () => true },
      smtpProfile: async () => ({
        host: 'smtp.example.test',
        port: 587,
        secure: false,
        username: 'beacon@example.test',
        passwordRef: 'smtp/password',
      }),
    });
    const result = await executor.execute(
      run('email', {
        profileId: 'smtp-1',
        to: ['ops@example.test'],
        subject: 'Trap',
        body: 'body',
      }),
    );
    expect(result).toEqual({ state: 'succeeded', outputSummary: { accepted: 1 } });
    expect(get).toHaveBeenCalledWith('smtp/password');
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ password: 'smtp-secret' }));
    expect(JSON.stringify(result)).not.toContain('smtp-secret');
  });
});
