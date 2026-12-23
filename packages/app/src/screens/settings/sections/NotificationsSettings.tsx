import { sentenceCase } from '../../../sentence-case';
import { Button, Label, Pill, StatusPill } from '@mibbeacon/ui';
import { SettingToggle } from '../shared';
import { SettingActions, SettingsBlock } from '../setting-row';
import type { SettingsModel } from '../model';
import { useTranslate } from '../../../i18n/context';

export function NotificationsSettings({ model }: { model: SettingsModel }) {
  const tr = useTranslate();
  const {
    t,
    notificationPreferences,
    setNotificationPreference,
    notificationAdapter,
    dispatchRegistered,
    notificationPermission,
    notificationPermissionMessage,
  } = model;
  return (
    <>
      <SettingsBlock
        description={tr('settingsPages.notifyIntro')}
        actions={
          <StatusPill
            tone={
              notificationPermission === 'granted'
                ? 'success'
                : notificationPermission === 'denied'
                  ? 'danger'
                  : 'neutral'
            }
            label={sentenceCase(notificationPermission)}
          />
        }
      >
        {!notificationAdapter ? (
          <Label tone="warn" size={11}>
            {tr('settingsPages.notifyUnsupported')}
          </Label>
        ) : (
          <>
            <SettingToggle
              label={tr('settingsPages.trapNotify')}
              hint={tr('settingsPages.trapNotifyHint')}
              value={notificationPreferences.trapRules}
              disabled={notificationPermission !== 'granted'}
              onChange={(enabled) => setNotificationPreference('trapRules', enabled)}
            />
            <SettingToggle
              label={tr('settingsPages.watchNotify')}
              hint={tr('settingsPages.watchNotifyHint')}
              value={notificationPreferences.watchAlerts}
              disabled={notificationPermission !== 'granted'}
              onChange={(enabled) => setNotificationPreference('watchAlerts', enabled)}
            />
            {notificationPermission !== 'granted' ? (
              <Label tone={notificationPermission === 'denied' ? 'error' : 'warn'} size={11}>
                {tr('settingsPages.permissionState', {
                  notificationPermission: tr(`settingsPages.permission_${notificationPermission}`),
                })}
              </Label>
            ) : (
              <Label tone="ok" size={11}>
                {tr('settingsPages.permissionGranted')}
              </Label>
            )}
            <SettingActions>
              <Button
                title={tr('settingsPages.requestPermission')}
                small
                variant="ghost"
                disabled={notificationPermission === 'granted'}
                onPress={() => void dispatchRegistered('settings:request-notification-permission')}
              />
              <Pill text={notificationAdapter.label} color={t.textDim} />
              <Button
                title={tr('settingsPages.testNotification')}
                small
                variant="ghost"
                disabled={notificationPermission !== 'granted'}
                onPress={() => void dispatchRegistered('settings:send-test-notification')}
              />
            </SettingActions>
          </>
        )}
        {notificationPermissionMessage ? (
          <Label tone="error" size={11}>
            {notificationPermissionMessage}
          </Label>
        ) : null}
      </SettingsBlock>
    </>
  );
}
