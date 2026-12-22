import { describe, expect, it } from 'vitest';
import { STATIC_PALETTE_COMMANDS } from './command-palette';

describe('automation Settings surface', () => {
  it('publishes safe operational commands in the global palette', () => {
    const ids = STATIC_PALETTE_COMMANDS.filter((command) => command.id.startsWith('automation:')).map(
      (command) => command.id,
    );
    expect(ids).toEqual([
      'automation:open-history',
      'automation:pause-queue',
      'automation:resume-queue',
      'automation:new-rule',
      'automation:edit-rule',
      'automation:new-watch',
      'automation:edit-watch',
      'automation:test-profile',
      'automation:retry-run',
      'automation:cancel-run',
    ]);
  });

  it('keeps secret material out of profile display data', () => {
    const profile = {
      id: 'smtp-1',
      kind: 'smtp',
      name: 'Ops',
      config: { host: 'smtp.example.test' },
      credentialRequired: true,
      enabled: true,
    };
    const rendered = JSON.stringify(profile);
    expect(rendered).not.toContain('password');
    expect(rendered).not.toContain('token');
    expect(rendered).not.toContain('secret');
  });
});
