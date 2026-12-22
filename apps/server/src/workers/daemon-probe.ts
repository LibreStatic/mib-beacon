import type { DockerCommandRunner, DockerDaemonTrust } from './docker-runtime';

export class DockerDaemonTrustError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DockerDaemonTrustError';
  }
}

export interface DaemonTrustResult {
  readonly trust: DockerDaemonTrust;
  /** Operator-facing warnings to log at startup. */
  readonly warnings: readonly string[];
}

/**
 * Asks the daemon how it runs instead of trusting configuration. Rootless Docker and
 * rootless Podman (Docker-compatible API) both report `name=rootless`. The socket owner is
 * not usable for this from inside a user-namespaced container, where the unprivileged host
 * user appears as UID 0.
 */
export async function resolveDaemonTrust(
  run: DockerCommandRunner,
  allowRootful: boolean,
): Promise<DaemonTrustResult> {
  const result = await run(['info', '--format', '{{json .SecurityOptions}}']);
  let options: unknown;
  try {
    options = result.code === 0 ? JSON.parse(result.stdout.trim()) : undefined;
  } catch {
    options = undefined;
  }
  if (!Array.isArray(options))
    throw new DockerDaemonTrustError(
      `The container runtime did not answer \`docker info\`; check the mounted socket and its permissions. ${result.stderr.trim().slice(0, 256)}`,
    );
  if (options.some((option) => String(option).split(',').includes('name=rootless')))
    return { trust: 'rootless', warnings: [] };
  if (!allowRootful)
    throw new DockerDaemonTrustError(
      'Refusing a rootful container runtime: the control plane would hold the equivalent of host root. Use rootless Podman or rootless Docker, or set MIB_BEACON_DOCKER_ALLOW_ROOTFUL=true to accept that risk.',
    );
  return {
    trust: 'rootful',
    warnings: [
      'WARNING: a rootful container runtime was explicitly allowed. A compromise of this server is equivalent to root on the host and exposes every tenant.',
    ],
  };
}
