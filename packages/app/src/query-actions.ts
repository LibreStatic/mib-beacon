import type { ActionEnabledState, ActionShortcutBinding, AppAction } from './action-registry';
import type { QueryShortcut } from './browser-shortcuts';
import type { QueryOperation, QueryPane } from './store';
import { translateNow } from './i18n/runtime';

export type QueryActionId =
  | 'query:prepare-get'
  | 'query:prepare-get-next'
  | 'query:prepare-get-bulk'
  | 'query:prepare-walk'
  | 'query:prepare-set'
  | 'query:get'
  | 'query:get-next'
  | 'query:get-bulk'
  | 'query:walk'
  | 'query:stage-set'
  | 'query:run-current'
  | 'query:repeat'
  | 'query:stop'
  | 'query:show-setup'
  | 'query:show-results';

export const QUERY_ACTION_IDS: readonly QueryActionId[] = [
  'query:prepare-get',
  'query:prepare-get-next',
  'query:prepare-get-bulk',
  'query:prepare-walk',
  'query:prepare-set',
  'query:get',
  'query:get-next',
  'query:get-bulk',
  'query:walk',
  'query:stage-set',
  'query:run-current',
  'query:repeat',
  'query:stop',
  'query:show-setup',
  'query:show-results',
];

export interface QueryActionContext {
  operation: QueryOperation;
  running: boolean;
  setValidationError?: string;
  selectOperation(operation: QueryOperation): void;
  selectPane(pane: QueryPane): void;
  runGet(): void | Promise<void>;
  runGetNext(): void | Promise<void>;
  runGetBulk(): void | Promise<void>;
  runWalk(): void | Promise<void>;
  stageSet(): void | Promise<void>;
  stop(): void | Promise<void>;
  navigateToQuery(): void;
}

export const QUERY_OPERATION_SLUGS = {
  get: 'get',
  getNext: 'get-next',
  getBulk: 'get-bulk',
  walk: 'walk',
  set: 'set',
} as const satisfies Record<QueryOperation, string>;

const SHORTCUT_TO_ACTION = {
  get: 'query:get',
  getNext: 'query:get-next',
  getBulk: 'query:get-bulk',
  walk: 'query:walk',
  set: 'query:stage-set',
  repeat: 'query:repeat',
  stop: 'query:stop',
} as const satisfies Record<QueryShortcut, QueryActionId>;

export const QUERY_SHORTCUT_BINDINGS: readonly ActionShortcutBinding[] = Object.entries(
  SHORTCUT_TO_ACTION,
).map(([shortcutId, actionId]) => ({ shortcutId: `query:${shortcutId}`, actionId }));

export function queryShortcutActionId(shortcut: QueryShortcut): QueryActionId {
  return SHORTCUT_TO_ACTION[shortcut];
}

export function createQueryActions(context: QueryActionContext): AppAction[] {
  const runFor = (operation: QueryOperation) => {
    if (operation !== 'set') context.selectPane('results');
    if (operation === 'get') return context.runGet();
    if (operation === 'getNext') return context.runGetNext();
    if (operation === 'getBulk') return context.runGetBulk();
    if (operation === 'walk') return context.runWalk();
    return context.stageSet();
  };
  const runningState: ActionEnabledState = context.running
    ? { value: false, reason: translateNow('queryUi.queryRunningReason') }
    : { value: true };
  const currentState: ActionEnabledState = context.running
    ? runningState
    : context.operation === 'set' && context.setValidationError
      ? { value: false, reason: context.setValidationError }
      : { value: true };
  const definition = (
    id: QueryActionId,
    label: string,
    execute: AppAction['execute'],
    options: {
      enabled?: AppAction['enabled'];
      shortcut?: QueryShortcut;
      confirmation?: AppAction['confirmation'];
      glyph?: string;
    } = {},
  ): AppAction => ({
    id,
    label,
    group: 'Query',
    glyph: options.glyph ?? '⇄',
    keywords: [translateNow('queryUi.query').toLowerCase(), 'snmp', label.toLowerCase()],
    keyboard: {
      suitable: true,
      ...(options.shortcut ? { shortcutIds: [`query:${options.shortcut}`] } : {}),
    },
    palette: { exposed: true },
    enabled: options.enabled ?? runningState,
    confirmation: options.confirmation ?? { kind: 'none' },
    platforms: ['web', 'desktop', 'native'],
    execute,
  });
  const direct = (
    id: QueryActionId,
    label: string,
    operation: QueryOperation,
    shortcut: QueryShortcut,
  ) =>
    definition(
      id,
      label,
      () => {
        context.navigateToQuery();
        context.selectOperation(operation);
        return runFor(operation);
      },
      {
        shortcut,
        enabled:
          operation === 'set' && context.setValidationError
            ? { value: false, reason: context.setValidationError }
            : runningState,
        confirmation: { kind: 'none' },
      },
    );

  const prepare = (id: QueryActionId, label: string, operation: QueryOperation) =>
    definition(
      id,
      label,
      () => {
        context.selectPane('setup');
        context.selectOperation(operation);
        context.navigateToQuery();
      },
      { enabled: { value: true } },
    );

  return [
    definition('query:show-setup', translateNow('queryUi.showSetup'), () => context.selectPane('setup'), {
      enabled: { value: true },
      glyph: '⚙',
    }),
    definition('query:show-results', translateNow('queryUi.showResults'), () => context.selectPane('results'), {
      enabled: { value: true },
      glyph: '≡',
    }),
    prepare('query:prepare-get', translateNow('queryUi.prepareOperation', { operation: 'Get' }), 'get'),
    prepare('query:prepare-get-next', translateNow('queryUi.prepareOperation', { operation: 'Get Next' }), 'getNext'),
    prepare('query:prepare-get-bulk', translateNow('queryUi.prepareOperation', { operation: 'Get Bulk' }), 'getBulk'),
    prepare('query:prepare-walk', translateNow('queryUi.prepareOperation', { operation: 'Walk' }), 'walk'),
    prepare('query:prepare-set', translateNow('queryUi.prepareOperation', { operation: 'Set' }), 'set'),
    direct('query:get', 'Get', 'get', 'get'),
    direct('query:get-next', 'Get Next', 'getNext', 'getNext'),
    direct('query:get-bulk', 'Get Bulk', 'getBulk', 'getBulk'),
    direct('query:walk', 'Walk', 'walk', 'walk'),
    direct('query:stage-set', translateNow('queryUi.stageSet'), 'set', 'set'),
    definition(
      'query:run-current',
      translateNow('queryUi.runCurrent'),
      () => {
        context.navigateToQuery();
        return runFor(context.operation);
      },
      { enabled: currentState, glyph: '▶' },
    ),
    definition(
      'query:repeat',
      translateNow('queryUi.repeatOperation'),
      () => {
        context.navigateToQuery();
        return runFor(context.operation);
      },
      { enabled: currentState, shortcut: 'repeat', glyph: '↻' },
    ),
    definition('query:stop', translateNow('queryUi.stopOperation'), context.stop, {
      enabled: context.running
        ? { value: true }
        : { value: false, reason: translateNow('queryUi.noOperation') },
      shortcut: 'stop',
      glyph: '■',
    }),
  ];
}
