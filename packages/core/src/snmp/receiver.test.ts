import { describe, expect, it } from 'vitest';
import { TrapReceiver, trapOidFromPdu } from './receiver';

describe('TrapReceiver port validation', () => {
  it('rejects a port that the socket layer would wrap onto another one', async () => {
    const receiver = new TrapReceiver(() => undefined);
    await expect(receiver.start({ port: 70000 })).rejects.toThrow('from 0 to 65535, not 70000');
  });
});

describe('trapOidFromPdu', () => {
  it('normalizes standard v1 generic traps to SNMPv2 notification OIDs', () => {
    expect(trapOidFromPdu({ type: 4, varbinds: [], generic: 0 })).toBe('1.3.6.1.6.3.1.1.5.1');
  });

  it('normalizes enterprise-specific v1 traps per RFC 2576', () => {
    expect(
      trapOidFromPdu({
        type: 4,
        varbinds: [],
        generic: 6,
        specific: 42,
        enterprise: '1.3.6.1.4.1.9',
      }),
    ).toBe('1.3.6.1.4.1.9.0.42');
  });
});
