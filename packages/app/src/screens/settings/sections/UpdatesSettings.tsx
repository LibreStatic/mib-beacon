import { sentenceCase } from '../../../sentence-case';
import { Button, Label, Pill } from '@mibbeacon/ui';
import { RELEASE_INFO } from '../../../generated/release-info';
import { updatePreferenceStatusText } from '../../../update-preference-transaction';
import { toUpdatePreferenceSnapshot, SettingToggle } from '../shared';
import { SettingActions, SettingsBlock } from '../setting-row';
import type { SettingsModel } from '../model';
import { useTranslate } from '../../../i18n/context';

export function UpdatesSettings({ model }: { model: SettingsModel }) {
  const tr = useTranslate();
  const {
    host,
    t,
    updatePreferenceController,
    updateStatusCoordinator,
    updatePreferenceState,
    updatePreferenceReadiness,
    automaticChecks,
    runUpdateStatusAction,
    dispatchRegistered,
    updateStatus,
  } = model;
  return (
    <>
      <SettingsBlock title={tr('settingsPages.desktopUpdates')}>
        {host?.updates ? (
          <>
            {updatePreferenceReadiness.phase === 'loading' ||
            updatePreferenceReadiness.phase === 'unloaded' ? (
              <Label tone="dim" size={11}>
                {tr('settingsPages.updatePrefLoading')}
              </Label>
            ) : updatePreferenceReadiness.phase === 'error' ? (
              <>
                <Label tone="error" size={11}>
                  {tr('settingsPages.updatePrefFailed', { error: updatePreferenceReadiness.error })}
                </Label>
                <Button
                  title={tr('settingsPages.liveRetryLoading')}
                  small
                  variant="ghost"
                  onPress={() =>
                    void updatePreferenceController
                      .load(async () =>
                        toUpdatePreferenceSnapshot(
                          await updateStatusCoordinator.run(
                            () => host.updates!.get(),
                            (state) => state?.status,
                          ),
                        ),
                      )
                      .catch(() => undefined)
                  }
                />
              </>
            ) : (
              <>
                <SettingToggle
                  label={tr('settingsPages.autoCheck')}
                  hint={tr('settingsPages.autoCheckHint')}
                  value={automaticChecks}
                  disabled={['uncertain', 'error-reverted'].includes(updatePreferenceState.phase)}
                  onChange={(enabled) => updatePreferenceController.edit(enabled)}
                />
                <Label
                  tone={
                    ['error-reverted', 'uncertain', 'conflict'].includes(
                      updatePreferenceState.phase,
                    )
                      ? 'error'
                      : updatePreferenceState.phase === 'dirty'
                        ? 'warn'
                        : ['success', 'confirmed'].includes(updatePreferenceState.phase)
                          ? 'ok'
                          : 'dim'
                  }
                  size={11}
                >
                  {updatePreferenceStatusText(updatePreferenceState)}
                </Label>
                <SettingActions>
                  <Button
                    title={tr('settingsPages.savePreference')}
                    small
                    disabled={updatePreferenceState.phase !== 'dirty'}
                    onPress={() => void dispatchRegistered('settings:save-update-preference')}
                  />
                  <Button
                    title={tr('settingsPages.cancelRevert')}
                    small
                    variant="ghost"
                    disabled={!updatePreferenceController.canCancel()}
                    onPress={() => void dispatchRegistered('settings:cancel-update-preference')}
                  />
                  {updatePreferenceState.phase === 'error-reverted' ? (
                    <>
                      <Button
                        title={tr('settingsPages.retry')}
                        small
                        variant="ghost"
                        onPress={() => void dispatchRegistered('settings:retry-update-preference')}
                      />
                      <Button
                        title={tr('settingsPages.acknowledge')}
                        small
                        variant="ghost"
                        onPress={() =>
                          void dispatchRegistered('settings:acknowledge-update-preference')
                        }
                      />
                    </>
                  ) : null}
                  {updatePreferenceState.phase === 'uncertain' ? (
                    <Button
                      title={tr('settingsPages.checkRemote')}
                      small
                      variant="ghost"
                      onPress={() =>
                        void dispatchRegistered('settings:reconcile-update-preference')
                      }
                    />
                  ) : null}
                </SettingActions>
              </>
            )}
            <SettingActions>
              <Pill
                text={sentenceCase((updateStatus?.phase ?? 'idle').replace('-', ' '))}
                color={
                  updateStatus?.phase === 'error'
                    ? t.error
                    : updateStatus?.phase === 'available' || updateStatus?.phase === 'downloaded'
                      ? t.ok
                      : t.textDim
                }
              />
              <Button
                title={
                  updateStatus?.phase === 'checking'
                    ? tr('settingsPages.checking')
                    : tr('settingsPages.checkNow')
                }
                small
                variant="ghost"
                disabled={updateStatus?.phase === 'checking'}
                onPress={() => void dispatchRegistered('settings:check-update')}
              />
              {updateStatus?.phase === 'available' ? (
                <Button
                  title={tr('settingsPages.downloadUpdate')}
                  small
                  onPress={() => runUpdateStatusAction(() => host.updates!.download())}
                />
              ) : null}
              {updateStatus?.phase === 'downloaded' ? (
                <Button
                  title={tr('settingsPages.restartInstall')}
                  small
                  onPress={() => void host.updates?.install()}
                />
              ) : null}
            </SettingActions>
            <Label tone="dim" size={11}>
              {tr('settingsPages.currentVersion', {
                version: updateStatus?.currentVersion ?? RELEASE_INFO.version,
              })}
              {updateStatus?.availableVersion
                ? ` · ${tr('settingsPages.availableVersion', { version: updateStatus.availableVersion })}`
                : ''}
              {typeof updateStatus?.percent === 'number'
                ? ` · ${updateStatus.percent.toFixed(0)}%`
                : ''}
            </Label>
            {updateStatus?.message ? (
              <Label tone="error" size={11}>
                {updateStatus.message}
              </Label>
            ) : null}
            <Label tone="dim" size={10}>
              {tr('settingsPages.updaterNote')}
            </Label>
          </>
        ) : (
          <Label tone="dim" size={11}>
            {tr('settingsPages.platformUpdates')}
          </Label>
        )}
      </SettingsBlock>
    </>
  );
}
