import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeEngineSocket, type EngineSocketState } from './ws-engine-proxy';

function connect(isSignedIn: () => Promise<boolean>) {
  const listeners = new Map<string, (event: unknown) => void>();
  const states: EngineSocketState[] = [];
  makeEngineSocket({
    url: 'ws://appliance.example.test',
    csrfToken: 'token',
    onState: (state) => states.push(state),
    isSignedIn,
    createSocket: () =>
      ({
        addEventListener: (type: string, listener: (event: unknown) => void) =>
          listeners.set(type, listener),
        send: () => undefined,
        close: () => undefined,
      }) as unknown as WebSocket,
  });
  return { states, close: (code: number) => listeners.get('close')!({ code }) };
}

describe('a closed engine socket', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('reconnects when only the session was replaced, as when a second factor is turned on', async () => {
    const socket = connect(async () => true);
    socket.close(4401);
    await vi.runAllTimersAsync();
    expect(socket.states).toEqual(['connecting', 'lost']);
  });

  it('waits for the new cookie when the socket closes before the response arrives', async () => {
    const answers = [false, true];
    const socket = connect(async () => answers.shift()!);
    socket.close(4401);
    await vi.runAllTimersAsync();
    expect(socket.states).toEqual(['connecting', 'lost']);
  });

  it('reports a session that is really over', async () => {
    const socket = connect(async () => false);
    socket.close(4401);
    await vi.runAllTimersAsync();
    expect(socket.states).toEqual(['connecting', 'unauthenticated']);
  });
});
