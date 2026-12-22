import { useEffect, useMemo } from 'react';
import { useRegisteredActions } from '../action-registry-react';
import { useTranslate } from '../i18n/context';
import { createResolverUiActions } from '../resolver-ui-actions';
import { useResolverUiCommands } from '../resolver-ui-commands';
import { useAppStore } from '../store';

/** Keeps resolver commands in the palette whichever screen is active. */
export function RegisteredResolverActions() {
  const translate = useTranslate();
  const browser = useResolverUiCommands((state) => state.browser);
  const health = useResolverUiCommands((state) => state.health);
  const packs = useResolverUiCommands((state) => state.packs);
  const pending = useResolverUiCommands((state) => state.pending);

  useEffect(() => {
    if (!pending) return;
    const run = pending.panel === 'health' ? health?.[pending.command] : packs?.[pending.command];
    if (!run) return;
    useResolverUiCommands.setState({ pending: null });
    run();
  }, [health, packs, pending]);

  const actions = useMemo(
    () =>
      createResolverUiActions({
        panels: { browser, health, packs },
        open: (next) => {
          useResolverUiCommands.getState().request(next);
          useAppStore.getState().setTab('settings');
        },
        labels: {
          openFirst: translate('resolverUi.openFirst'),
          browsePacks: translate('resolverUi.commandBrowsePacks'),
          checkPublishers: translate('resolverUi.checkPublishers'),
          installPack: translate('resolverUi.commandInstallPack'),
          updatePack: translate('resolverUi.commandUpdatePack'),
          removePack: translate('resolverUi.commandRemovePack'),
          cancelPack: translate('resolverUi.commandCancelPack'),
          copyFingerprint: translate('resolverUi.copyFingerprint'),
        },
      }),
    [browser, health, packs, translate],
  );
  // Above the static "unavailable" placeholders with the same ids.
  useRegisteredActions(actions, 50);
  return null;
}
