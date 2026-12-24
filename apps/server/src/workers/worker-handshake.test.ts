import { describe, expect, it } from 'vitest';
import {
  createWorkerBootstrap,
  createWorkerHandshakeSession,
  openWorkerBootstrap,
  WorkerHandshakeError,
} from './worker-handshake';

const tenantId = '00000000-0000-4000-8000-000000000001';

describe('tenant worker bootstrap handshake', () => {
  it('encrypts and round-trips a caller-owned tenant key with bound context', () => {
    const session = createWorkerHandshakeSession({
      tenantId,
      generation: 3,
      challenge: 'Y'.repeat(32),
    });
    const key = Buffer.alloc(32, 7);
    const message = createWorkerBootstrap(session, key);
    expect(message.keyEnvelope).not.toContain(key.toString('hex'));
    expect(openWorkerBootstrap(session, message)).toEqual(key);
    key.fill(0);
  });

  it('lets the supervisor seal with only the worker public handshake context', () => {
    const session = createWorkerHandshakeSession({
      tenantId,
      generation: 4,
      challenge: 'P'.repeat(32),
    });
    const publicContext = {
      tenantId: session.tenantId,
      generation: session.generation,
      challenge: session.challenge,
      workerPublicKey: session.workerPublicKey,
    };
    const message = createWorkerBootstrap(publicContext, Buffer.alloc(32, 9));
    expect(openWorkerBootstrap(session, message)).toEqual(Buffer.alloc(32, 9));
  });

  it('rejects context tampering, replayed challenges, malformed payloads, and wrong key sizes', () => {
    const session = createWorkerHandshakeSession({
      tenantId,
      generation: 1,
      challenge: 'Z'.repeat(32),
    });
    const message = createWorkerBootstrap(session, Buffer.alloc(32, 1));
    expect(() =>
      openWorkerBootstrap(session, { ...message, challenge: 'Q'.repeat(32) }),
    ).toThrowError(WorkerHandshakeError);
    expect(() => openWorkerBootstrap({ ...session, generation: 2 }, message)).toThrowError(
      /context/i,
    );
    expect(() => openWorkerBootstrap(session, { ...message, keyEnvelope: '{}' })).toThrowError(
      /envelope/i,
    );
    expect(() => createWorkerBootstrap(session, Buffer.alloc(31))).toThrowError(/32 bytes/i);
  });

  it('does not accept invalid worker context or private-key replacement', () => {
    expect(() =>
      createWorkerHandshakeSession({
        tenantId: 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA',
        generation: 1,
      }),
    ).toThrowError(/tenant/i);
    const session = createWorkerHandshakeSession({ tenantId, generation: 1 });
    expect(() =>
      openWorkerBootstrap(
        { ...session, workerPublicKey: 'not-a-key' },
        createWorkerBootstrap(session, Buffer.alloc(32)),
      ),
    ).toThrowError(/public key/i);
  });
});
