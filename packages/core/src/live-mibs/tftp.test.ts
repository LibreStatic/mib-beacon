import { describe, expect, it } from 'vitest';
import { LiveMibService } from './service';

type Message = { data: Uint8Array; address: string; port: number };

/** The managed TFTP reader against an in-memory UDP socket and client. */
function harness(options: { drop?: (block: number, attempt: number) => boolean } = {}) {
  let listener: (message: Message) => void = () => {};
  const attempts = new Map<number, number>();
  const received = { bytes: 0, blocks: 0 };
  const client = { address: '127.0.0.1', port: 4000 };
  const reply = (data: number[]) =>
    setImmediate(() => listener({ data: Uint8Array.from(data), ...client }));
  let next = 1;
  const socket = {
    bind: async () => undefined,
    address: () => ({ address: '127.0.0.1', port: 69 }),
    close: async () => undefined,
    onError: () => () => {},
    onMessage: (handler: (message: Message) => void) => {
      listener = handler;
      return () => {};
    },
    send: async (packet: Uint8Array) => {
      const block = (packet[2]! << 8) | packet[3]!;
      const attempt = (attempts.get(next) ?? 0) + 1;
      attempts.set(next, attempt);
      if (options.drop?.(next, attempt)) return;
      expect(block).toBe(next & 0xffff);
      received.bytes += packet.length - 4;
      received.blocks = next;
      next += 1;
      reply([0, 4, block >> 8, block & 0xff]);
    },
  };
  const service = Object.assign(Object.create(LiveMibService.prototype), {
    udp: { create: () => socket },
    bus: { emit: () => {} },
  }) as unknown as {
    serveManagedTftp(
      bytes: Uint8Array,
      fileName: string,
      agentHost: string,
      options: { timeoutMs: number },
      status: Record<string, unknown>,
      signal: AbortSignal,
      trigger: () => Promise<void>,
    ): Promise<void>;
  };
  const request = () =>
    reply([0, 1, ...new TextEncoder().encode('image.bin\0octet\0')]);
  const serve = (size: number, signal = new AbortController().signal, trigger?: () => Promise<void>) =>
    service.serveManagedTftp(
      new Uint8Array(size),
      'image.bin',
      '127.0.0.1',
      { timeoutMs: 60_000 },
      {},
      signal,
      trigger ?? (async () => void request()),
    );
  return { serve, received, attempts };
}

describe('managed TFTP', () => {
  it('rolls the 16-bit block number over for images of 32 MiB and more', async () => {
    const h = harness();
    const size = 65_537 * 512 + 3;
    await h.serve(size);
    expect(h.received).toEqual({ bytes: size, blocks: 65_538 });
  }, 60_000);

  it('retransmits a block whose DATA was lost', async () => {
    const h = harness({ drop: (block, attempt) => block === 2 && attempt === 1 });
    await h.serve(1_000);
    expect(h.received.bytes).toBe(1_000);
    expect(h.attempts.get(2)).toBe(2);
  }, 15_000);

  it('rejects cleanly when cancelled while the control Set is still pending', async () => {
    const h = harness();
    const controller = new AbortController();
    let failSet: (error: Error) => void = () => {};
    const done = h.serve(
      4,
      controller.signal,
      () => new Promise<void>((_, reject) => (failSet = reject)),
    );
    setImmediate(() => controller.abort());
    await expect(done).rejects.toThrow('Managed transfer cancelled');
    failSet(new Error('late Set failure'));
  });
});
