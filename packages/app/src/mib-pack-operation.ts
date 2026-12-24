import type {
  ResolverPackOperationHandle,
  ResolverPackOperationStatus,
  ResolverPacksAPI,
} from '@mibbeacon/core/client';

const TERMINAL = new Set(['done', 'error', 'cancelled', 'unavailable', 'awaiting-consent']);

export function formatPackBytes(bytes: number): string {
  if (bytes < 1_024) return `${bytes} B`;
  if (bytes < 1_048_576) return `${(bytes / 1_024).toFixed(1)} KB`;
  return `${(bytes / 1_048_576).toFixed(1)} MB`;
}

/**
 * Follow a pack operation until it settles. A vanished operation or a lost
 * connection is reported as `uncertain`: the caller must read the engine again.
 */
export async function followPackOperation(
  packs: Pick<ResolverPacksAPI, 'status'>,
  handle: ResolverPackOperationHandle,
  onStatus: (status: ResolverPackOperationStatus) => void,
  options: { signal?: AbortSignal; pollMs?: number } = {},
): Promise<ResolverPackOperationStatus> {
  const uncertain: ResolverPackOperationStatus = {
    handleId: handle.handleId,
    generation: handle.generation,
    state: 'uncertain',
  };
  while (!options.signal?.aborted) {
    let status: ResolverPackOperationStatus | null;
    try {
      status = await packs.status(handle.handleId, handle.generation);
    } catch {
      return uncertain;
    }
    if (!status) return uncertain;
    onStatus(status);
    if (TERMINAL.has(status.state)) return status;
    await new Promise((resolve) => setTimeout(resolve, options.pollMs ?? 200));
  }
  return uncertain;
}
