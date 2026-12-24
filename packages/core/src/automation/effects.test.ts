import { describe, expect, it, vi } from 'vitest';
import type { AgentSpec } from '../snmp/types';
import { createTrapForwarder } from './effects';

const snapshot = {
  agentId: 'agent-1',
  mode: 'trap',
  trap: {
    trapOid: '1.3.6.1.6.3.1.1.5.3',
    upTime: 100,
    varbinds: [
      { oid: '1.3.6.1.2.1.1.3.0', typeName: 'TimeTicks', value: '100' },
      { oid: '1.3.6.1.2.1.2.2.1.1.2', typeName: 'Integer', value: '2' },
    ],
  },
};

describe('trap forwarding', () => {
  it('re-sends the received notification to the chosen agent', async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const target = { host: '192.0.2.10', port: 162 } as AgentSpec;
    await createTrapForwarder({ resolveAgent: async () => target, send })(snapshot);
    expect(send).toHaveBeenCalledWith(
      target,
      expect.objectContaining({
        kind: 'trap',
        trapOid: '1.3.6.1.6.3.1.1.5.3',
        upTime: 100,
        varbinds: [expect.objectContaining({ oid: '1.3.6.1.2.1.2.2.1.1.2', value: '2' })],
      }),
    );
  });

  it('fails definitely, without sending, when the destination is gone', async () => {
    const send = vi.fn();
    const forward = createTrapForwarder({
      resolveAgent: async () => {
        throw new Error('Agent not found');
      },
      send,
    });
    await expect(forward(snapshot)).rejects.toMatchObject({ code: 'FORWARD_TARGET' });
    expect(send).not.toHaveBeenCalled();
  });
});
