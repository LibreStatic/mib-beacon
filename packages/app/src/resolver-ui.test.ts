import { describe, expect, it, vi } from 'vitest';
import type { EngineAPI, ResolverOperationStatus } from '@mibbeacon/core/client';
import {
  resolverUiAr,
  resolverUiEn,
  resolverUiEs,
  resolverUiFr,
  resolverUiPt,
} from './i18n/locales/resolver-ui';
import { followPackOperation } from './mib-pack-operation';
import { parseHostList } from './resolver-hosts';
import { followResolverOperation } from './resolver-operation';
import { createResolverUiActions } from './resolver-ui-actions';

const labels = {
  openFirst: 'open first',
  browsePacks: 'browse packs',
  checkPublishers: 'check publishers',
  installPack: 'install',
  updatePack: 'update',
  removePack: 'remove',
  cancelPack: 'cancel',
  copyFingerprint: 'copy',
};

const enabledIds = (actions: ReturnType<typeof createResolverUiActions>) =>
  actions
    .filter((action) => (action.enabled as { value: boolean }).value)
    .map((action) => action.id);

describe('resolver palette actions', () => {
  it('opens the panel for commands that can run once it is mounted', async () => {
    const open = vi.fn();
    const actions = createResolverUiActions({
      panels: { browser: null, health: null, packs: null },
      open,
      labels,
    });
    expect(enabledIds(actions)).toEqual([
      'resolver:browse-source',
      'resolver:check-source-health',
      'resolver:check-all-source-health',
      'resolver:open-health-history',
      'resolver:toggle-health-schedule',
      'resolver:browse-packs',
      'resolver:check-publishers',
    ]);
    await actions.find((action) => action.id === 'resolver:check-all-source-health')!.execute();
    expect(open).toHaveBeenCalledWith({ panel: 'health', command: 'checkAll' });
  });

  it('runs the commands of mounted panels', async () => {
    const run = vi.fn();
    const actions = createResolverUiActions({
      panels: {
        browser: {
          sourceId: 's',
          sourceName: 'Lab',
          refresh: run,
          copyPath: run,
          importSelected: run,
          test: run,
        },
        health: {
          sourceName: 'Lab',
          checkSource: run,
          checkAll: run,
          cancel: run,
          openHistory: run,
          toggleSchedule: run,
        },
        packs: {
          checkPublishers: run,
          install: run,
          update: run,
          remove: run,
          cancel: run,
          copyFingerprint: run,
        },
      },
      open: vi.fn(),
      labels,
    });
    expect(enabledIds(actions)).toHaveLength(actions.length);
    for (const action of actions) await action.execute();
    // Everything except "browse source" and "browse packs", which only open the panel.
    expect(run).toHaveBeenCalledTimes(actions.length - 2);
  });
});

describe('resolver operation followers', () => {
  const status = (patch: Partial<ResolverOperationStatus>) =>
    ({ handleId: 'h', sourceHosts: [], failures: [], ...patch }) as ResolverOperationStatus;

  it('asks for consent with the hosts before continuing', async () => {
    const states = [
      status({ state: 'awaiting-consent', sourceHosts: ['mibs.example'] }),
      status({ state: 'done', result: { kind: 'source-browse' } as never }),
    ];
    const respondConsent = vi.fn(async () => undefined);
    const engine = {
      resolver: { status: async () => states.shift()!, respondConsent, cancel: vi.fn() },
    } as unknown as EngineAPI;
    const confirmHosts = vi.fn(async () => true);
    await followResolverOperation(engine, 'h', 'source-browse', { confirmHosts, pollMs: 1 });
    expect(confirmHosts).toHaveBeenCalledWith(['mibs.example']);
    expect(respondConsent).toHaveBeenCalledWith('h', { allow: true, askAgain: true });
  });

  it('reports a vanished or unreachable pack operation as uncertain', async () => {
    const handle = { handleId: 'h', generation: 1 };
    for (const answer of [async () => null, async () => Promise.reject(new Error('offline'))])
      await expect(
        followPackOperation({ status: answer }, handle, () => {}),
      ).resolves.toMatchObject({ state: 'uncertain' });
  });

  it('parses host lists', () => {
    expect(parseHostList(' CDN.example, b.example  cdn.example ')).toEqual([
      'cdn.example',
      'b.example',
    ]);
  });
});

describe('resolver translations', () => {
  it('translates every message with the same placeholders', () => {
    const placeholders = (value: string) => (value.match(/\{\{\w+\}\}/g) ?? []).sort();
    for (const locale of [resolverUiEs, resolverUiPt, resolverUiFr, resolverUiAr]) {
      expect(Object.keys(locale).sort()).toEqual(Object.keys(resolverUiEn).sort());
      for (const key of Object.keys(resolverUiEn) as (keyof typeof resolverUiEn)[])
        expect(placeholders(locale[key]), key).toEqual(placeholders(resolverUiEn[key]));
    }
  });
});
