import type { AutomationAction } from '../api/engine-api';
import type { AutomationRunInput } from './types';
import { renderAction } from './templates';

export interface WatchActionTransition {
  watch: { id: string; name: string; seriesId: string; operator: string; threshold: number };
  transition: 'entered' | 'cleared';
  sample: { sampledAt: number; rawValue: string; value: number | null };
  actions: AutomationAction[];
}

export interface WatchAutomationBuildResult {
  runs: AutomationRunInput[];
  errors: { watchId: string; actionId: string; message: string; run: AutomationRunInput }[];
}

export function buildWatchAutomationRuns(input: WatchActionTransition): WatchAutomationBuildResult {
  const context = {
    watch: {
      id: input.watch.id,
      name: input.watch.name,
      seriesId: input.watch.seriesId,
      operator: input.watch.operator,
      threshold: input.watch.threshold,
      transition: input.transition,
      sampledAt: input.sample.sampledAt,
      rawValue: input.sample.rawValue,
      value: input.sample.value ?? '',
    },
  };
  const runs: AutomationRunInput[] = [];
  const errors: WatchAutomationBuildResult['errors'] = [];
  for (const [actionOrdinal, action] of input.actions.entries()) {
    if (action.enabled === false || action.importRequired === true) continue;
    const run: AutomationRunInput = {
      trigger: { kind: 'watch-transition', watchId: input.watch.id, transition: input.transition },
      actionId: action.id,
      actionKind: action.kind,
      actionOrdinal,
      snapshot: {},
    };
    try {
      runs.push({ ...run, snapshot: renderAction(action, context) });
    } catch (error) {
      errors.push({
        watchId: input.watch.id,
        actionId: action.id,
        message: error instanceof Error ? error.message : String(error),
        run,
      });
    }
  }
  return { runs, errors };
}
