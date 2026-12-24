import { describe, expect, it } from 'vitest';
import { createDirectInvocation, createShellInvocation } from './command-policy';

const base = {
  host: 'appliance' as const,
  workspace: '/var/lib/mibbeacon/automation-workspace',
  directActionsEnabled: true,
  allowedTemplates: [{ id: 'ping', executable: 'ping', fixedArgs: ['-c', '1'], enabled: true }],
};

describe('automation command policy', () => {
  it('requires an allowlisted direct template and keeps argv separate', () => {
    expect(createDirectInvocation('ping', { target: '192.0.2.1' }, base)).toEqual({
      kind: 'direct',
      command: 'ping',
      args: ['-c', '1', '192.0.2.1'],
      cwd: base.workspace,
      env: {},
    });
    expect(() => createDirectInvocation('rm', {}, base)).toThrow('not allowlisted');
  });

  it('keeps shell scripts behind a separate appliance-admin switch', () => {
    expect(() => createShellInvocation('notify-script', { OID: '1.3.6.1' }, base)).toThrow(
      'Shell script actions require',
    );
    expect(
      createShellInvocation(
        'notify-script',
        { OID: '1.3.6.1' },
        {
          ...base,
          shellActionsEnabled: true,
          applianceAdmin: true,
        },
      ),
    ).toMatchObject({ kind: 'shell', command: 'notify-script', cwd: base.workspace });
  });

  it('rejects secrets in command values and shell environment', () => {
    expect(() => createDirectInvocation('ping', { password: 'secret' }, base)).toThrow('Unsafe');
    expect(() => createDirectInvocation('ping', { target: 'host\n--danger' }, base)).toThrow('Unsafe');
    expect(() =>
      createShellInvocation(
        'script',
        { TOKEN: 'secret' },
        {
          ...base,
          shellActionsEnabled: true,
          applianceAdmin: true,
        },
      ),
    ).toThrow('Unsafe');
  });
});
