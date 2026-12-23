import type { EngineAPI, ResolverOperationStatus } from '@mibbeacon/core/client';
import { translateNow } from './i18n/runtime';

const TERMINAL = new Set(['done', 'partial', 'incomplete', 'error', 'cancelled', 'expired']);

/**
 * Follow one resolver operation started from a component to its end. A consent
 * request is handed to the caller, which shows the hosts and answers.
 */
export async function followResolverOperation<T extends { kind: string }>(
  engine: EngineAPI,
  handleId: string,
  kind: T['kind'],
  options: {
    signal?: AbortSignal;
    confirmHosts: (hosts: string[]) => Promise<boolean>;
    timeoutMs?: number;
    pollMs?: number;
  },
): Promise<T> {
  let deadline = Date.now() + (options.timeoutMs ?? 30_000);
  let asked = false;
  while (Date.now() < deadline) {
    if (options.signal?.aborted) {
      await engine.resolver.cancel(handleId).catch(() => undefined);
      throw new Error(translateNow('toolScreens.opCancelled'));
    }
    const status: ResolverOperationStatus | null = await engine.resolver.status(handleId);
    if (!status) throw new Error(translateNow('toolScreens.opGone'));
    if (status.state === 'awaiting-consent' && !asked) {
      asked = true;
      const allow = await options.confirmHosts(status.sourceHosts);
      await engine.resolver.respondConsent(handleId, { allow, askAgain: true });
      // The time spent reading the question does not count against the request.
      deadline = Date.now() + (options.timeoutMs ?? 30_000);
    } else if (TERMINAL.has(status.state)) {
      const result = status.result as T | undefined;
      if (status.state !== 'done' || result?.kind !== kind)
        throw new Error(
          status.failures[0]?.message ??
            translateNow('toolScreens.opState', { state: status.state }),
        );
      return result;
    }
    await new Promise((resolve) => setTimeout(resolve, options.pollMs ?? 25));
  }
  await engine.resolver.cancel(handleId).catch(() => undefined);
  throw new Error(translateNow('toolScreens.opTimeout'));
}
