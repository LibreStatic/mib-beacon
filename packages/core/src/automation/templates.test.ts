import { describe, expect, it } from 'vitest';
import { renderAction, renderTemplate, validateTemplate } from './templates';

const context = {
  trap: { oid: '1.3.6.1', sourceAddress: '192.0.2.4' },
  watch: { name: 'ifInErrors', value: 4 },
};

describe('automation templates', () => {
  it('renders documented scalar fields as data', () => {
    expect(renderTemplate('Trap {{trap.oid}} from {{trap.sourceAddress}}', context)).toBe(
      'Trap 1.3.6.1 from 192.0.2.4',
    );
    expect(validateTemplate('{{watch.name}} crossed')).toEqual(['watch.name']);
  });

  it('rejects unknown, missing, malformed, and object fields', () => {
    expect(() => renderTemplate('{{user.secret}}', context)).toThrow('Unsupported automation field');
    expect(() => renderTemplate('{{trap.missing}}', context)).toThrow('Missing automation field');
    expect(() => renderTemplate('{{trap}}', context)).toThrow('Automation field must be scalar');
    expect(() => renderTemplate('{{trap.oid', context)).toThrow('Malformed automation template');
  });

  it('keeps command values as individual rendered arguments and shell values as environment data', () => {
    expect(
      renderAction(
        { id: 'command-1', kind: 'command', templateId: 'ping', arguments: { target: '{{trap.sourceAddress}}' } },
        context,
      ),
    ).toMatchObject({ arguments: { target: '192.0.2.4' } });
    expect(
      renderAction(
        { id: 'shell-1', kind: 'shell', scriptId: 'notify', arguments: { OID: '{{trap.oid}}' } },
        context,
      ),
    ).toMatchObject({ environment: { OID: '1.3.6.1' } });
  });
});
