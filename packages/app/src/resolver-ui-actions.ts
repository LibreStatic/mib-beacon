import type { AppAction } from './action-registry';
import { translateNow } from './i18n/runtime';
import type { PendingResolverCommand, ResolverUiCommandPanels } from './resolver-ui-commands';

export interface ResolverUiActionsInput {
  readonly panels: {
    readonly [K in keyof ResolverUiCommandPanels]: ResolverUiCommandPanels[K] | null;
  };
  /** Show the resolver sources section, optionally running a command once it is mounted. */
  readonly open: (pending: PendingResolverCommand | null) => void;
  readonly labels: {
    readonly openFirst: string;
    readonly browsePacks: string;
    readonly checkPublishers: string;
    readonly installPack: string;
    readonly updatePack: string;
    readonly removePack: string;
    readonly cancelPack: string;
    readonly copyFingerprint: string;
  };
}

/** Command Palette entries for the resolver source, health, and vendor pack panels. */
export function createResolverUiActions({
  panels,
  open,
  labels,
}: ResolverUiActionsInput): AppAction[] {
  const { browser, health, packs } = panels;
  const action = (
    id: string,
    label: string,
    keywords: readonly string[],
    execute: (() => void) | undefined,
  ): AppAction => ({
    id,
    label,
    group: 'Commands',
    glyph: '⇄',
    keywords: ['resolver', translateNow('sourcesUi.kwResolver'), ...keywords],
    keyboard: { suitable: true },
    palette: { exposed: true },
    enabled: execute ? { value: true } : { value: false, reason: labels.openFirst },
    confirmation: { kind: 'none' },
    platforms: ['web', 'desktop', 'native'],
    execute: () => execute?.(),
  });
  const named = (label: string, name: string | undefined) => (name ? `${label}: ${name}` : label);
  const healthCommand = (command: 'checkSource' | 'checkAll' | 'openHistory' | 'toggleSchedule') =>
    health ? health[command] : () => open({ panel: 'health', command });

  return [
    action(
      'resolver:browse-source',
      translateNow('shellUi.command.browseSource'),
      ['source', 'browse', 'remote'],
      () => open(null),
    ),
    action(
      'resolver:test-source',
      named(translateNow('shellUi.command.testSource'), browser?.sourceName),
      ['source', 'test', 'connection'],
      browser?.test,
    ),
    action(
      'resolver:refresh-listing',
      translateNow('shellUi.command.refreshListing'),
      ['source', 'refresh', 'reload'],
      browser?.refresh,
    ),
    action(
      'resolver:copy-path',
      translateNow('shellUi.command.copyPath'),
      ['source', 'copy', 'path'],
      browser?.copyPath,
    ),
    action(
      'resolver:import-selected-mib',
      translateNow('shellUi.command.importSelectedMib'),
      ['source', 'import', 'mib'],
      browser?.importSelected,
    ),
    action(
      'resolver:check-source-health',
      named(translateNow('shellUi.command.checkSourceHealth'), health?.sourceName),
      ['health', 'check', 'source'],
      healthCommand('checkSource'),
    ),
    action(
      'resolver:check-all-source-health',
      translateNow('shellUi.command.checkAllSourceHealth'),
      ['health', 'check', 'all'],
      healthCommand('checkAll'),
    ),
    action(
      'resolver:cancel-source-health',
      translateNow('shellUi.command.cancelSourceHealth'),
      ['health', 'cancel'],
      health?.cancel,
    ),
    action(
      'resolver:open-health-history',
      named(translateNow('shellUi.command.openHealthHistory'), health?.sourceName),
      ['health', 'history'],
      healthCommand('openHistory'),
    ),
    action(
      'resolver:toggle-health-schedule',
      translateNow('shellUi.command.toggleHealthSchedule'),
      ['health', 'schedule'],
      healthCommand('toggleSchedule'),
    ),
    action('resolver:browse-packs', labels.browsePacks, ['vendor', 'mib', 'pack'], () =>
      open(null),
    ),
    action(
      'resolver:check-publishers',
      labels.checkPublishers,
      ['vendor', 'pack', 'publisher', 'update'],
      packs ? packs.checkPublishers : () => open({ panel: 'packs', command: 'checkPublishers' }),
    ),
    action(
      'resolver:install-pack',
      named(labels.installPack, packs?.packName),
      ['pack', 'install'],
      packs?.install,
    ),
    action(
      'resolver:update-pack',
      named(labels.updatePack, packs?.packName),
      ['pack', 'update'],
      packs?.update,
    ),
    action(
      'resolver:remove-pack',
      named(labels.removePack, packs?.packName),
      ['pack', 'remove', 'uninstall'],
      packs?.remove,
    ),
    action('resolver:cancel-pack', labels.cancelPack, ['pack', 'cancel'], packs?.cancel),
    action(
      'resolver:copy-pack-fingerprint',
      labels.copyFingerprint,
      ['publisher', 'key', 'fingerprint', 'copy'],
      packs?.copyFingerprint,
    ),
  ];
}
