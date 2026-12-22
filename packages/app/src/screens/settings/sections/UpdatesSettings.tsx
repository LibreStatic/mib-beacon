import { Button, Card, Label, Pill, Row, SectionTitle } from '@mibbeacon/ui';
import { RELEASE_INFO } from '../../../generated/release-info';
import { updatePreferenceStatusText } from '../../../update-preference-transaction';
import { toUpdatePreferenceSnapshot, SettingToggle, styles } from '../shared';
import type { SettingsModel } from '../model';

export function UpdatesSettings({ model }: { model: SettingsModel }) {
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
      <Card>
        <SectionTitle>Desktop updates</SectionTitle>
        {host?.updates ? (
          <>
            {updatePreferenceReadiness.phase === 'loading' ||
            updatePreferenceReadiness.phase === 'unloaded' ? (
              <Label tone="dim" size={11}>
                Loading the authoritative update preference…
              </Label>
            ) : updatePreferenceReadiness.phase === 'error' ? (
              <>
                <Label tone="error" size={11}>
                  Update preference could not be loaded. {updatePreferenceReadiness.error}
                </Label>
                <Button
                  title="Retry loading"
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
                  label="Check for updates automatically"
                  hint="Off by default. Enabling this permits packaged desktop builds to contact GitHub Releases after startup."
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
                <Row style={styles.wrap}>
                  <Button
                    title="Save preference"
                    small
                    disabled={updatePreferenceState.phase !== 'dirty'}
                    onPress={() => void dispatchRegistered('settings:save-update-preference')}
                  />
                  <Button
                    title="Cancel / revert"
                    small
                    variant="ghost"
                    disabled={!updatePreferenceController.canCancel()}
                    onPress={() => void dispatchRegistered('settings:cancel-update-preference')}
                  />
                  {updatePreferenceState.phase === 'error-reverted' ? (
                    <>
                      <Button
                        title="Retry"
                        small
                        variant="ghost"
                        onPress={() => void dispatchRegistered('settings:retry-update-preference')}
                      />
                      <Button
                        title="Acknowledge"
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
                      title="Check remote value"
                      small
                      variant="ghost"
                      onPress={() =>
                        void dispatchRegistered('settings:reconcile-update-preference')
                      }
                    />
                  ) : null}
                </Row>
              </>
            )}
            <Row style={styles.wrap}>
              <Pill
                text={(updateStatus?.phase ?? 'idle').replace('-', ' ').toUpperCase()}
                color={
                  updateStatus?.phase === 'error'
                    ? t.error
                    : updateStatus?.phase === 'available' || updateStatus?.phase === 'downloaded'
                      ? t.ok
                      : t.textDim
                }
              />
              <Button
                title={updateStatus?.phase === 'checking' ? 'Checking…' : 'Check now'}
                small
                variant="ghost"
                disabled={updateStatus?.phase === 'checking'}
                onPress={() => void dispatchRegistered('settings:check-update')}
              />
              {updateStatus?.phase === 'available' ? (
                <Button
                  title="Download update"
                  small
                  onPress={() => runUpdateStatusAction(() => host.updates!.download())}
                />
              ) : null}
              {updateStatus?.phase === 'downloaded' ? (
                <Button
                  title="Restart and install"
                  small
                  onPress={() => void host.updates?.install()}
                />
              ) : null}
            </Row>
            <Label tone="dim" size={11}>
              Current {updateStatus?.currentVersion ?? RELEASE_INFO.version}
              {updateStatus?.availableVersion
                ? ` · available ${updateStatus.availableVersion}`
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
              AppImage, NSIS, and dmg builds use this updater. deb/rpm update manually; Flatpak
              updates through Flathub.
            </Label>
          </>
        ) : (
          <Label tone="dim" size={11}>
            Application updates are managed by this platform's package or app-store mechanism.
          </Label>
        )}
      </Card>
    </>
  );
}
