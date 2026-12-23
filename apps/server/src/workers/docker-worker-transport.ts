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

/** A tenant's first start migrates and loads its database, which is slow on a busy host. */
const DEFAULT_HANDSHAKE_TIMEOUT_MS = 60_000;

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
      const timeoutMs = options.handshakeTimeoutMs ?? DEFAULT_HANDSHAKE_TIMEOUT_MS;
      const transport = new SocketTenantEngineTransport({
        socketPath: options.socketPath(context, handle),
        maxBytes: options.maxBytes,
      });
      let starting = true;
      try {
        // A worker that already exited will never answer; stop waiting for it at once.
        void handle.exited?.then(() => {
          if (starting) transport.close();
        });
        const hello = await transport.waitForHello(timeoutMs);
        if (hello.tenantId !== context.tenantId || hello.generation !== context.generation) {
          throw new DockerWorkerTransportError(
            'CONTEXT_MISMATCH',
            'Worker hello belongs to a different tenant or generation.',
          );
        }
        const tenantKey = await options.tenantKey(context);
        try {
          await transport.bootstrap(createWorkerBootstrap(hello, tenantKey), timeoutMs);
        } finally {
          tenantKey.fill(0);
        }
        starting = false;
        return transport as WorkerBoundTransport;
      } catch (error) {
        transport.close();
        if (error instanceof DockerWorkerTransportError) throw error;
        // Only the code: the message of an underlying error can hold paths or key details.
        const code = (error as { code?: unknown }).code;
        throw new DockerWorkerTransportError(
          'BOOTSTRAP_FAILED',
          `Docker worker bootstrap failed (${typeof code === 'string' && /^[A-Z_]{1,40}$/.test(code) ? code : 'UNKNOWN'}).`,
        );
      }
    },
  };
}
