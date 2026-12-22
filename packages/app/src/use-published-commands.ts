import { useLayoutEffect, useRef } from 'react';

/** What a command set offers: the commands that exist plus their plain values. */
function commandShape(commands: object): string {
  return Object.entries(commands)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => (typeof value === 'function' ? key : `${key}=${String(value)}`))
    .sort()
    .join('\n');
}

/**
 * Publishes a panel's commands to an outside registry only when what they offer changes.
 *
 * Panels build their command objects from callbacks and props whose identity can change on
 * every render. Publishing each identity re-renders the registry consumers, which re-renders
 * the panel again, without end. The published functions stay stable and call the latest ones.
 */
export function usePublishedCommands<T extends object>(
  commands: T | null,
  publish: ((commands: T | null) => void) | undefined,
): void {
  const latest = useRef(commands);
  useLayoutEffect(() => {
    latest.current = commands;
  });
  const shape = commands === null ? null : commandShape(commands);

  useLayoutEffect(() => {
    const current = latest.current;
    if (!publish || shape === null || !current) return;
    const stable = Object.fromEntries(
      Object.entries(current).map(([key, value]) => [
        key,
        typeof value === 'function'
          ? () => (latest.current as Record<string, (() => void) | undefined> | null)?.[key]?.()
          : value,
      ]),
    ) as T;
    publish(stable);
    return () => publish(null);
  }, [publish, shape]);
}
