import {
  useAutomationUiCommands,
  type AutomationEditorRequest,
  type AutomationUiAction,
} from './automation-ui-commands';
import type { NavigationTab } from './navigation';
import { shellUiEn } from './i18n/locales/shell-ui';
import { translateNow } from './i18n/runtime';
import type { QueryOperation, Tab, TrapMode } from './store';
import type { AppAction } from './action-registry';

/** Section heading for a command group or result section; unknown names show as they are. */
export function paletteGroupLabel(group: string): string {
  const wanted = group.replace(/[\s-]+/g, '').toLowerCase();
  const key = Object.keys(shellUiEn.group).find((name) => name.toLowerCase() === wanted) as
    keyof typeof shellUiEn.group | undefined;
  return key ? translateNow(`shellUi.group.${key}`) : group;
}

export const PALETTE_HISTORY_KEY = 'mibbeacon:command-palette:recents:v1';
export const PALETTE_HISTORY_LIMIT = 10;

export type PaletteCommandId =
  | `navigate:${Tab}`
  | 'browse:focus-search'
  | 'browse:import'
  | 'preferences:color-theme'
  | 'preferences:browse-color-themes'
  | 'preferences:import-color-theme'
  | 'agents:create-profile'
  | 'app:shortcuts'
  | 'window:new'
  | 'query:prepare-get'
  | 'query:prepare-get-next'
  | 'query:prepare-get-bulk'
  | 'query:prepare-walk'
  | 'query:prepare-set'
  | 'traps:receive'
  | 'traps:send'
  | 'automation:open-history'
  | 'automation:pause-queue'
  | 'automation:resume-queue'
  | 'automation:new-rule'
  | 'automation:edit-rule'
  | 'automation:new-watch'
  | 'automation:edit-watch'
  | 'automation:test-profile'
  | 'automation:retry-run'
  | 'automation:cancel-run'
  | 'resolver:browse-source'
  | 'resolver:test-source'
  | 'resolver:refresh-listing'
  | 'resolver:copy-path'
  | 'resolver:import-selected-mib'
  | 'resolver:check-source-health'
  | 'resolver:check-all-source-health'
  | 'resolver:cancel-source-health'
  | 'resolver:open-health-history'
  | 'resolver:toggle-health-schedule'
  | 'query:get'
  | 'query:get-next'
  | 'query:get-bulk'
  | 'query:walk'
  | 'query:stage-set'
  | 'query:run-current'
  | 'query:repeat'
  | 'query:stop';

export type PaletteCommandEffect =
  | { kind: 'navigate'; tab: Tab }
  | { kind: 'focus-browse-search' }
  | { kind: 'import-mib' }
  | { kind: 'open-theme-picker' }
  | { kind: 'open-theme-catalog' }
  | { kind: 'import-theme' }
  | { kind: 'create-agent-profile' }
  | { kind: 'show-shortcuts' }
  | { kind: 'new-window' }
  | { kind: 'prepare-query'; operation: QueryOperation }
  | { kind: 'open-traps'; mode: TrapMode }
  | { kind: 'automation'; action: AutomationUiAction }
  | ({ kind: 'automation-editor' } & AutomationEditorRequest)
  | { kind: 'unavailable'; reason: string };

export interface PaletteCommand {
  id: PaletteCommandId;
  label: string;
  group: 'Navigation' | 'Preferences' | 'Application' | 'Agents' | 'Query' | 'Traps' | 'Automation';
  glyph: string;
  keywords: readonly string[];
  enabled: AppAction['enabled'];
  effect: PaletteCommandEffect;
}

export type PaletteCommandExecutor = (
  command: PaletteCommand,
) => void | boolean | Promise<void | boolean>;

export function createPaletteAppAction(
  command: PaletteCommand,
  execute: PaletteCommandExecutor,
): AppAction {
  return {
    id: command.id,
    label: command.label,
    group: command.group,
    glyph: command.glyph,
    keywords: command.keywords,
    keyboard: { suitable: true },
    palette: { exposed: true },
    enabled: command.enabled,
    confirmation: { kind: 'none' },
    platforms: ['web', 'desktop', 'native'],
    execute: () => execute(command),
  };
}

export type PaletteRecentItem =
  | { kind: 'command'; commandId: string }
  | {
      kind: 'oid';
      oid: string;
      name: string;
      module?: string;
      nodeKind?: string;
    };

export interface PaletteHistoryStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem?(key: string): Promise<void>;
}

export interface PaletteCommandContext {
  navigate(tab: Tab): void;
  focusBrowseSearch(): void;
  importMib(): void;
  openThemePicker(): void;
  openThemeCatalog(): void;
  importTheme(): void;
  createAgentProfile(): void;
  showShortcuts(): void;
  newWindow?(): void;
  prepareQuery(operation: QueryOperation): void;
  openTraps(mode: TrapMode): void;
}

export function applyPaletteCommandEffect(
  effect: PaletteCommandEffect,
  context: PaletteCommandContext,
): void {
  if (effect.kind === 'unavailable') throw new Error(effect.reason);
  if (effect.kind === 'navigate') context.navigate(effect.tab);
  else if (effect.kind === 'automation') {
    context.navigate('settings');
    useAutomationUiCommands.getState().request(effect.action);
  } else if (effect.kind === 'automation-editor') {
    if (effect.target === 'rule') context.openTraps('receive');
    else context.navigate('tools');
    useAutomationUiCommands.getState().requestEditor({
      target: effect.target,
      action: effect.action,
    });
  } else if (effect.kind === 'focus-browse-search') {
    context.navigate('browse');
    context.focusBrowseSearch();
  } else if (effect.kind === 'import-mib') {
    context.navigate('browse');
    context.importMib();
  } else if (effect.kind === 'open-theme-picker') context.openThemePicker();
  else if (effect.kind === 'open-theme-catalog') context.openThemeCatalog();
  else if (effect.kind === 'import-theme') context.importTheme();
  else if (effect.kind === 'create-agent-profile') {
    context.navigate('liveMibs');
    context.createAgentProfile();
  } else if (effect.kind === 'show-shortcuts') context.showShortcuts();
  else if (effect.kind === 'new-window') context.newWindow?.();
  else if (effect.kind === 'prepare-query') {
    context.prepareQuery(effect.operation);
    context.navigate('query');
  } else if (effect.kind === 'open-traps') {
    context.openTraps(effect.mode);
    context.navigate('traps');
  }
}

export type PaletteEntry =
  | {
      key: `command:${string}`;
      kind: 'command';
      section: 'Recents' | string;
      command: AppAction;
      recent: boolean;
    }
  | {
      key: `oid:${string}`;
      kind: 'oid';
      section: 'Recents';
      item: Extract<PaletteRecentItem, { kind: 'oid' }>;
      recent: true;
    };

const ENABLED_PALETTE_COMMAND = { value: true } as const;

const UNAVAILABLE_REASON_KEYS = {
  'resolver:browse-source': 'browseSource',
  'resolver:test-source': 'testSource',
  'resolver:refresh-listing': 'refreshListing',
  'resolver:copy-path': 'copyPath',
  'resolver:import-selected-mib': 'importSelectedMib',
  'resolver:check-source-health': 'checkSourceHealth',
  'resolver:check-all-source-health': 'checkAllSourceHealth',
  'resolver:cancel-source-health': 'cancelSourceHealth',
  'resolver:open-health-history': 'openHealthHistory',
  'resolver:toggle-health-schedule': 'toggleHealthSchedule',
} as const satisfies Partial<Record<PaletteCommandId, string>>;

/** English reasons; the palette shows the translation of the active language. */
export const PALETTE_UNAVAILABLE_REASONS = Object.fromEntries(
  Object.entries(UNAVAILABLE_REASON_KEYS).map(([id, key]) => [
    id,
    shellUiEn.unavailableReason[key],
  ]),
) as Record<keyof typeof UNAVAILABLE_REASON_KEYS, string>;

/** Search words in the active language plus the English ones, so both find the command. */
function paletteKeywords(key: keyof typeof shellUiEn.commandKeywords): string[] {
  const path = `shellUi.commandKeywords.${key}` as const;
  return [
    ...new Set([...translateNow(path).split(','), ...shellUiEn.commandKeywords[key].split(',')]),
  ];
}

type UnavailablePaletteCommandId = keyof typeof UNAVAILABLE_REASON_KEYS;

function unavailablePaletteCommand(
  id: UnavailablePaletteCommandId,
  label: string,
  keywords: readonly string[],
  glyph: string,
): PaletteCommand {
  const reason = translateNow(`shellUi.unavailableReason.${UNAVAILABLE_REASON_KEYS[id]}`);
  return {
    id,
    label,
    group: 'Preferences',
    glyph,
    keywords,
    enabled: { value: false, reason },
    effect: { kind: 'unavailable', reason },
  };
}

function staticPaletteCommands(): PaletteCommand[] {
  return [
    {
      id: 'browse:focus-search',
      label: translateNow('shellUi.command.focusBrowseSearch'),
      group: 'Application',
      glyph: '⌕',
      keywords: paletteKeywords('focusBrowseSearch'),
      enabled: ENABLED_PALETTE_COMMAND,
      effect: { kind: 'focus-browse-search' },
    },
    {
      id: 'browse:import',
      label: translateNow('shellUi.command.importMib'),
      group: 'Application',
      glyph: '↑',
      keywords: paletteKeywords('importMib'),
      enabled: ENABLED_PALETTE_COMMAND,
      effect: { kind: 'import-mib' },
    },
    {
      id: 'preferences:color-theme',
      label: translateNow('shellUi.command.colorTheme'),
      group: 'Preferences',
      glyph: '◐',
      keywords: paletteKeywords('colorTheme'),
      enabled: ENABLED_PALETTE_COMMAND,
      effect: { kind: 'open-theme-picker' },
    },
    {
      id: 'preferences:browse-color-themes',
      label: translateNow('shellUi.command.browseColorThemes'),
      group: 'Preferences',
      glyph: '＋',
      keywords: paletteKeywords('browseColorThemes'),
      enabled: ENABLED_PALETTE_COMMAND,
      effect: { kind: 'open-theme-catalog' },
    },
    {
      id: 'preferences:import-color-theme',
      label: translateNow('shellUi.command.importColorTheme'),
      group: 'Preferences',
      glyph: '⇧',
      keywords: paletteKeywords('importColorTheme'),
      enabled: ENABLED_PALETTE_COMMAND,
      effect: { kind: 'import-theme' },
    },
    {
      id: 'agents:create-profile',
      label: translateNow('shellUi.command.createAgentProfile'),
      group: 'Agents',
      glyph: '＋',
      keywords: paletteKeywords('createAgentProfile'),
      enabled: ENABLED_PALETTE_COMMAND,
      effect: { kind: 'create-agent-profile' },
    },
    {
      id: 'app:shortcuts',
      label: translateNow('shellUi.command.showShortcuts'),
      group: 'Application',
      glyph: '?',
      keywords: paletteKeywords('showShortcuts'),
      enabled: ENABLED_PALETTE_COMMAND,
      effect: { kind: 'show-shortcuts' },
    },
    {
      id: 'window:new',
      label: translateNow('shellUi.command.newWindow'),
      group: 'Application',
      glyph: '＋',
      keywords: paletteKeywords('newWindow'),
      enabled: ENABLED_PALETTE_COMMAND,
      effect: { kind: 'new-window' },
    },
    {
      id: 'traps:receive',
      label: translateNow('shellUi.command.openTrapReceiver'),
      group: 'Traps',
      glyph: '⚑',
      keywords: paletteKeywords('openTrapReceiver'),
      enabled: ENABLED_PALETTE_COMMAND,
      effect: { kind: 'open-traps', mode: 'receive' },
    },
    {
      id: 'traps:send',
      label: translateNow('shellUi.command.prepareTrap'),
      group: 'Traps',
      glyph: '↗',
      keywords: paletteKeywords('prepareTrap'),
      enabled: ENABLED_PALETTE_COMMAND,
      effect: { kind: 'open-traps', mode: 'send' },
    },
    {
      id: 'automation:open-history',
      label: translateNow('shellUi.command.automationHistory'),
      group: 'Automation',
      glyph: '⚙',
      keywords: [...paletteKeywords('automation'), 'runs', 'history'],
      enabled: ENABLED_PALETTE_COMMAND,
      effect: { kind: 'automation', action: 'open-history' },
    },
    ...(['pause-queue', 'resume-queue'] as const).map((action) => ({
      id: `automation:${action}` as const,
      label: translateNow(
        action === 'pause-queue' ? 'shellUi.command.pauseQueue' : 'shellUi.command.resumeQueue',
      ),
      group: 'Automation' as const,
      glyph: '⚙',
      keywords: [...paletteKeywords('automation'), 'queue', action.split('-')[0]!],
      enabled: ENABLED_PALETTE_COMMAND,
      effect: { kind: 'automation' as const, action },
    })),
    ...(
      [
        ['automation:new-rule', translateNow('shellUi.command.newRule'), 'rule', 'create'],
        ['automation:edit-rule', translateNow('shellUi.command.editRule'), 'rule', 'edit'],
        ['automation:new-watch', translateNow('shellUi.command.newWatch'), 'watch', 'create'],
        ['automation:edit-watch', translateNow('shellUi.command.editWatch'), 'watch', 'edit'],
      ] as const
    ).map(([id, label, target, action]) => ({
      id,
      label,
      group: 'Automation' as const,
      glyph: '⚙',
      keywords: [...paletteKeywords('automation'), target, action],
      enabled: ENABLED_PALETTE_COMMAND,
      effect: { kind: 'automation-editor' as const, target, action },
    })),
    {
      id: 'automation:test-profile',
      label: translateNow('shellUi.command.testProfile'),
      group: 'Automation',
      glyph: '⚙',
      keywords: [...paletteKeywords('automation'), 'smtp', 'test'],
      enabled: ENABLED_PALETTE_COMMAND,
      effect: { kind: 'automation', action: 'test-profile' },
    },
    {
      id: 'automation:retry-run',
      label: translateNow('shellUi.command.retryRun'),
      group: 'Automation',
      glyph: '⚙',
      keywords: [...paletteKeywords('automation'), 'retry', 'run'],
      enabled: ENABLED_PALETTE_COMMAND,
      effect: { kind: 'automation', action: 'retry-run' },
    },
    {
      id: 'automation:cancel-run',
      label: translateNow('shellUi.command.cancelRun'),
      group: 'Automation',
      glyph: '⚙',
      keywords: [...paletteKeywords('automation'), 'cancel', 'run'],
      enabled: ENABLED_PALETTE_COMMAND,
      effect: { kind: 'automation', action: 'cancel-run' },
    },
    ...(
      [
        [
          'resolver:browse-source',
          translateNow('shellUi.command.browseSource'),
          ['resolver', 'source', 'browse', 'remote'],
        ],
        [
          'resolver:test-source',
          translateNow('shellUi.command.testSource'),
          ['resolver', 'source', 'test', 'connection'],
        ],
        [
          'resolver:refresh-listing',
          translateNow('shellUi.command.refreshListing'),
          ['resolver', 'source', 'refresh', 'reload'],
        ],
        [
          'resolver:copy-path',
          translateNow('shellUi.command.copyPath'),
          ['resolver', 'source', 'copy', 'path'],
        ],
        [
          'resolver:import-selected-mib',
          translateNow('shellUi.command.importSelectedMib'),
          ['resolver', 'source', 'import', 'mib'],
        ],
        [
          'resolver:check-source-health',
          translateNow('shellUi.command.checkSourceHealth'),
          ['resolver', 'health', 'check', 'source'],
        ],
        [
          'resolver:check-all-source-health',
          translateNow('shellUi.command.checkAllSourceHealth'),
          ['resolver', 'health', 'check', 'all'],
        ],
        [
          'resolver:cancel-source-health',
          translateNow('shellUi.command.cancelSourceHealth'),
          ['resolver', 'health', 'cancel'],
        ],
        [
          'resolver:open-health-history',
          translateNow('shellUi.command.openHealthHistory'),
          ['resolver', 'health', 'history'],
        ],
        [
          'resolver:toggle-health-schedule',
          translateNow('shellUi.command.toggleHealthSchedule'),
          ['resolver', 'health', 'schedule'],
        ],
      ] as const
    ).map(([id, label, keywords]) =>
      unavailablePaletteCommand(id, label, [...keywords, ...paletteKeywords('resolver')], '⇄'),
    ),
  ];
}

/** English inventory of the static commands, for coverage checks. */
export const STATIC_PALETTE_COMMANDS: readonly PaletteCommand[] = staticPaletteCommands();

export function getPaletteCommands(
  tabs: readonly NavigationTab[],
  canOpenWindow: boolean,
): PaletteCommand[] {
  const navigation = tabs.map((tab): PaletteCommand => ({
    id: `navigate:${tab.key}` as PaletteCommandId,
    label: translateNow('shellUi.command.goTo', { name: tab.label }),
    group: 'Navigation',
    glyph: tab.glyph,
    keywords: [...paletteKeywords('navigate'), tab.label.toLowerCase(), tab.key.toLowerCase()],
    enabled: ENABLED_PALETTE_COMMAND,
    effect: { kind: 'navigate', tab: tab.key },
  }));
  return navigation.concat(
    staticPaletteCommands().filter(({ id }) => canOpenWindow || id !== 'window:new'),
  );
}

export function filterPaletteCommands(commands: readonly AppAction[], query: string): AppAction[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [...commands];
  return commands
    .map((command, index) => {
      const label = command.label.toLowerCase();
      const keywords = command.keywords.map((keyword) => keyword.toLowerCase());
      const score = label.startsWith(normalized)
        ? 0
        : label.includes(normalized)
          ? 1
          : keywords.some((keyword) => keyword.startsWith(normalized))
            ? 2
            : keywords.some((keyword) => keyword.includes(normalized))
              ? 3
              : null;
      return { command, index, score };
    })
    .filter(
      (entry): entry is { command: AppAction; index: number; score: number } =>
        entry.score !== null,
    )
    .sort((left, right) => left.score - right.score || left.index - right.index)
    .map(({ command }) => command);
}

export function parsePaletteQuery(input: string): {
  mode: 'commands' | 'oids';
  query: string;
} {
  const trimmed = input.trim();
  return trimmed.startsWith('@')
    ? { mode: 'oids', query: trimmed.slice(1).trim() }
    : { mode: 'commands', query: trimmed };
}

/** Steps of a pending change. They mean nothing while no draft, failure or job is waiting. */
const PENDING_ONLY_COMMAND =
  /^(settings:(save|cancel|retry|reconcile|acknowledge)-|agents:(reconcile|retry|acknowledge)$|mib-workspace:(discard|reconcile)$|tools:cancel-)/;

/** A placeholder cannot tell whether something is pending, so only a search lists it. */
function isPaletteCommandRelevant(command: AppAction, searching: boolean): boolean {
  if (!PENDING_ONLY_COMMAND.test(command.id)) return true;
  return command.enabled.value && (searching || !command.palette.placeholder);
}

export function buildPaletteEntries(
  allCommands: readonly AppAction[],
  recents: readonly PaletteRecentItem[],
  input: string,
): PaletteEntry[] {
  const parsed = parsePaletteQuery(input);
  const commands = allCommands.filter((command) =>
    isPaletteCommandRelevant(command, Boolean(parsed.query)),
  );
  const byId = new Map(commands.map((command) => [command.id, command]));
  if (parsed.mode === 'oids') {
    if (parsed.query) return [];
    return recents
      .filter((item): item is Extract<PaletteRecentItem, { kind: 'oid' }> => item.kind === 'oid')
      .map((item) => ({
        key: `oid:${item.oid}` as const,
        kind: 'oid' as const,
        section: 'Recents' as const,
        item,
        recent: true as const,
      }));
  }
  if (parsed.query) {
    return filterPaletteCommands(commands, parsed.query).map((command) => ({
      key: `command:${command.id}` as const,
      kind: 'command' as const,
      section: command.group,
      command,
      recent: false as const,
    }));
  }

  const recentEntries: PaletteEntry[] = [];
  const recentCommandIds = new Set<string>();
  for (const item of recents) {
    if (item.kind === 'command') {
      const command = byId.get(item.commandId);
      if (!command) continue;
      recentCommandIds.add(command.id);
      recentEntries.push({
        key: `command:${command.id}`,
        kind: 'command',
        section: 'Recents',
        command,
        recent: true,
      });
    } else {
      recentEntries.push({
        key: `oid:${item.oid}`,
        kind: 'oid',
        section: 'Recents',
        item,
        recent: true,
      });
    }
  }
  return recentEntries.concat(
    commands
      .filter(({ id }) => !recentCommandIds.has(id))
      .map((command) => ({
        key: `command:${command.id}` as const,
        kind: 'command' as const,
        section: command.group,
        command,
        recent: false as const,
      })),
  );
}

function normalizeRecent(item: PaletteRecentItem): PaletteRecentItem {
  return item.kind === 'oid' ? { ...item, oid: item.oid.trim().replace(/^\./, '') } : item;
}

function recentKey(item: PaletteRecentItem): string {
  return item.kind === 'command' ? `command:${item.commandId}` : `oid:${item.oid}`;
}

export function recordPaletteRecent(
  items: readonly PaletteRecentItem[],
  item: PaletteRecentItem,
): PaletteRecentItem[] {
  const normalized = normalizeRecent(item);
  const key = recentKey(normalized);
  return [
    normalized,
    ...items.map(normalizeRecent).filter((entry) => recentKey(entry) !== key),
  ].slice(0, PALETTE_HISTORY_LIMIT);
}

export async function validatePaletteRecentOids(
  items: readonly PaletteRecentItem[],
  exists: (oid: string) => Promise<boolean>,
): Promise<Array<Extract<PaletteRecentItem, { kind: 'oid' }>>> {
  const stale: Array<Extract<PaletteRecentItem, { kind: 'oid' }>> = [];
  for (const item of items) {
    if (item.kind !== 'oid') continue;
    try {
      if (!(await exists(item.oid))) stale.push(item);
    } catch {
      // Engine availability is transient; only a successful negative lookup is stale.
    }
  }
  return stale;
}

function isPaletteCommandId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 160 &&
    /^[A-Za-z][A-Za-z0-9._-]{0,63}(?::[A-Za-z0-9][A-Za-z0-9._-]{0,63})+$/.test(value)
  );
}

function parseRecentItem(value: unknown): PaletteRecentItem | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Record<string, unknown>;
  if (item.kind === 'command' && isPaletteCommandId(item.commandId)) {
    return { kind: 'command', commandId: item.commandId };
  }
  if (
    item.kind === 'oid' &&
    typeof item.oid === 'string' &&
    /^\.?\d+(?:\.\d+)+$/.test(item.oid.trim()) &&
    typeof item.name === 'string' &&
    item.name.trim()
  ) {
    return {
      kind: 'oid',
      oid: item.oid.trim().replace(/^\./, ''),
      name: item.name.slice(0, 200),
      ...(typeof item.module === 'string' ? { module: item.module.slice(0, 200) } : {}),
      ...(typeof item.nodeKind === 'string' ? { nodeKind: item.nodeKind.slice(0, 80) } : {}),
    };
  }
  return null;
}

export function parsePaletteHistory(value: string | null): PaletteRecentItem[] {
  if (!value) return [];
  if (value.length > 100_000) return [];
  try {
    const parsed = JSON.parse(value) as { version?: unknown; items?: unknown };
    if (parsed.version !== 1 || !Array.isArray(parsed.items)) return [];
    const items: PaletteRecentItem[] = [];
    for (const candidate of parsed.items.slice(0, 100)) {
      const item = parseRecentItem(candidate);
      if (item) {
        const key = recentKey(item);
        if (!items.some((entry) => recentKey(entry) === key)) items.push(item);
      }
      if (items.length === PALETTE_HISTORY_LIMIT) break;
    }
    return items;
  } catch {
    return [];
  }
}

function serializePaletteHistory(items: readonly PaletteRecentItem[]): string {
  return JSON.stringify({ version: 1, items: items.slice(0, PALETTE_HISTORY_LIMIT) });
}

function mergePaletteHistory(
  optimistic: readonly PaletteRecentItem[],
  persisted: readonly PaletteRecentItem[],
): PaletteRecentItem[] {
  const merged: PaletteRecentItem[] = [];
  for (const item of [...optimistic, ...persisted]) {
    const normalized = normalizeRecent(item);
    const key = recentKey(normalized);
    if (!merged.some((entry) => recentKey(entry) === key)) merged.push(normalized);
    if (merged.length === PALETTE_HISTORY_LIMIT) break;
  }
  return merged;
}

export class PaletteHistoryController {
  private items: PaletteRecentItem[] = [];
  private listeners = new Set<(items: readonly PaletteRecentItem[]) => void>();
  private loadPromise: Promise<readonly PaletteRecentItem[]> | null = null;
  private hydrated = false;
  private dirtyBeforeHydration = false;
  private clearedBeforeHydration = false;
  private writeChain = Promise.resolve();

  constructor(private readonly storage?: PaletteHistoryStorage) {}

  snapshot(): readonly PaletteRecentItem[] {
    return this.items;
  }

  subscribe(listener: (items: readonly PaletteRecentItem[]) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  load(): Promise<readonly PaletteRecentItem[]> {
    if (this.loadPromise) return this.loadPromise;
    this.loadPromise = (async () => {
      let persisted: PaletteRecentItem[] = [];
      try {
        persisted = parsePaletteHistory((await this.storage?.getItem(PALETTE_HISTORY_KEY)) ?? null);
      } catch {
        // Persistence is best-effort; optimistic session history remains usable.
      }
      this.items = this.clearedBeforeHydration ? [] : mergePaletteHistory(this.items, persisted);
      this.hydrated = true;
      this.emit();
      if (this.dirtyBeforeHydration) this.scheduleWrite(this.clearedBeforeHydration);
      return this.items;
    })();
    return this.loadPromise;
  }

  record(item: PaletteRecentItem): void {
    this.items = recordPaletteRecent(this.items, item);
    this.emit();
    this.markDirty(false);
  }

  remove(item: PaletteRecentItem): void {
    const key = recentKey(normalizeRecent(item));
    this.items = this.items.filter((entry) => recentKey(entry) !== key);
    this.emit();
    this.markDirty(false);
  }

  clear(): void {
    this.items = [];
    this.emit();
    this.markDirty(true);
  }

  async flush(): Promise<void> {
    await this.load();
    await this.writeChain;
  }

  private emit(): void {
    for (const listener of this.listeners) listener(this.items);
  }

  private markDirty(clear: boolean): void {
    if (!this.hydrated) {
      this.dirtyBeforeHydration = true;
      this.clearedBeforeHydration ||= clear;
      void this.load();
      return;
    }
    this.scheduleWrite(clear);
  }

  private scheduleWrite(clear: boolean): void {
    const snapshot = [...this.items];
    this.writeChain = this.writeChain
      .then(async () => {
        try {
          if (clear && this.storage?.removeItem) await this.storage.removeItem(PALETTE_HISTORY_KEY);
          else await this.storage?.setItem(PALETTE_HISTORY_KEY, serializePaletteHistory(snapshot));
        } catch {
          // Quota and host storage failures never block in-memory command history.
        }
      })
      .catch(() => undefined);
  }
}

export function createBrowserPaletteHistoryStorage(): PaletteHistoryStorage | undefined {
  try {
    const storage = (globalThis as { localStorage?: Storage }).localStorage;
    if (!storage) return undefined;
    return {
      getItem: async (key) => storage.getItem(key),
      setItem: async (key, value) => storage.setItem(key, value),
      removeItem: async (key) => storage.removeItem(key),
    };
  } catch {
    return undefined;
  }
}
