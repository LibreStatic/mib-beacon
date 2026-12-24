import type { QueryResultTab } from './store';
import { translateNow } from './i18n/runtime';

export function queryResultTabAccessibilityLabel(tab: QueryResultTab): string {
  return translateNow('queryUi.tabSummary', { title: tab.title, varbinds: tab.stats.count, batches: tab.stats.batches, ms: tab.stats.ms });
}

export function queryResultTabPresentation(tab: QueryResultTab, activeId: string | null) {
  return {
    selected: tab.id === activeId,
    pinned: tab.pinned,
    pinIcon: '📌',
    pinLabel: translateNow(tab.pinned ? 'queryUi.unpinTab' : 'queryUi.pinTab', { title: tab.title }),
    closeLabel: translateNow('queryUi.closeTab', { title: tab.title }),
    closeDisabled: tab.pinned,
  };
}
