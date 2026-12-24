import type { AppAction } from './action-registry';
import { translateNow } from './i18n/runtime';
import type { ResolverCacheClearPhase } from './resolver-cache-transaction';

export interface ResolverCacheClearActionInput {
  readonly entries: number | null;
  readonly phase: ResolverCacheClearPhase;
  readonly execute: () => void | Promise<void>;
}

export function createResolverCacheClearAction({
  entries,
  phase,
  execute,
}: ResolverCacheClearActionInput): AppAction {
  const enabled = resolverCacheClearActionEnabled(entries, phase);
  return {
    id: 'settings:clear-resolver-cache',
    label: translateNow('shellUi.cacheAction.label'),
    group: 'Settings',
    glyph: '⌫',
    keywords: [
      'resolver',
      'dependency',
      'cache',
      'clear',
      translateNow('sourcesUi.kwResolver'),
      ...translateNow('sourcesUi.kwResolverCache').split(/[,،]/),
    ],
    keyboard: { suitable: true },
    palette: { exposed: true },
    enabled,
    confirmation: {
      kind: 'destructive',
      title: translateNow('shellUi.cacheAction.title'),
      description: translateNow('shellUi.cacheAction.description'),
    },
    platforms: ['web', 'desktop', 'native'],
    execute,
  };
}

function resolverCacheClearActionEnabled(
  entries: number | null,
  phase: ResolverCacheClearPhase,
): AppAction['enabled'] {
  if (entries === null)
    return { value: false, reason: translateNow('shellUi.cacheAction.loading') };
  if (phase === 'queued' || phase === 'updating') {
    return { value: false, reason: translateNow('shellUi.cacheAction.running') };
  }
  if (phase === 'uncertain') {
    return { value: false, reason: translateNow('shellUi.cacheAction.uncertain') };
  }
  if (entries === 0) return { value: false, reason: translateNow('shellUi.cacheAction.empty') };
  return { value: true };
}
