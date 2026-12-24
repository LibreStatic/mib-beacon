/** Routes WebSocket upgrades. Nothing thrown while doing so may reach the event loop. */
import type { Server, IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';

/** Returns false when the request is not for that endpoint. */
export type UpgradeHandler = (request: IncomingMessage, socket: Duplex, head: Buffer) => boolean;

export function attachUpgradeHandlers(server: Server, handlers: readonly UpgradeHandler[]): void {
  server.on('upgrade', (request, socket, head) => {
    // An upgraded socket has no error listener of its own; a reset would be fatal.
    socket.on('error', () => socket.destroy());
    try {
      if (handlers.some((handle) => handle(request, socket, head))) return;
      socket.destroy();
    } catch (error) {
      console.error(
        `WebSocket upgrade failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      socket.destroy();
    }
  });
}
