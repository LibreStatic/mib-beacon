import type { WorkerHandle, WorkerLaunchContext } from './worker-launcher';
import type { WorkerBoundTransport, WorkerTransportFactory } from './integration';
import { createWorkerBootstrap } from './worker-handshake';
import { SocketTenantEngineTransport } from './socket-transport';

export interface DockerWorkerTransportFactoryOptions {
  /** Resolves a host-visible private socket path for this worker generation. */
  readonly socketPath: (context: WorkerLaunchContext, handle: WorkerHandle) => string;
  /** Retrieves a caller-owned tenant key from the control-plane key store. */
  readonly tenantKey: (context: WorkerLaunchContext) => Uint8Array | Promise<Uint8Array>;
  readonly maxBytes?: number;
  readonly handshakeTimeoutMs?: number;
}

export class DockerWorkerTransportError extends Error {
  constructor(
    readonly code: 'CONTEXT_MISMATCH' | 'BOOTSTRAP_FAILED',
    message: string,
  ) {
    super(message);
    this.name = 'DockerWorkerTransportError';
  }
}

/**
 * Binds a Docker launcher handle to the private socket and completes the
 * worker-side public-key/bootstrap exchange before exposing the transport to
 * TenantWorkerIntegration. No key is placed in Docker argv or environment.
 */
export function createDockerWorkerTransportFactory(
  options: DockerWorkerTransportFactoryOptions,
): WorkerTransportFactory {
  return {
    create: async (spec, context, handle) => {
      if (
        spec.tenantId !== context.tenantId ||
        handle.tenantId !== context.tenantId ||
        handle.generation !== context.generation
      ) {
        throw new DockerWorkerTransportError(
          'CONTEXT_MISMATCH',
          'Docker worker transport context does not match the launch generation.',
        );
      }
      const transport = new SocketTenantEngineTransport({
        socketPath: options.socketPath(context, handle),
        maxBytes: options.maxBytes,
      });
      try {
        const hello = await transport.waitForHello(options.handshakeTimeoutMs);
        if (hello.tenantId !== context.tenantId || hello.generation !== context.generation) {
          throw new DockerWorkerTransportError(
            'CONTEXT_MISMATCH',
            'Worker hello belongs to a different tenant or generation.',
          );
        }
        const tenantKey = await options.tenantKey(context);
        try {
          await transport.bootstrap(
            createWorkerBootstrap(hello, tenantKey),
            options.handshakeTimeoutMs,
          );
        } finally {
          tenantKey.fill(0);
        }
        return transport as WorkerBoundTransport;
      } catch (error) {
        transport.close();
        if (error instanceof DockerWorkerTransportError) throw error;
        throw new DockerWorkerTransportError('BOOTSTRAP_FAILED', 'Docker worker bootstrap failed.');
      }
    },
  };
}
