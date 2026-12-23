import { View } from 'react-native';
import { Button, Card, Label, Pill, Row, SectionTitle } from '@mibbeacon/ui';
import { SettingToggle, styles } from '../shared';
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
      <Card>
        <View style={styles.sectionHead}>
          <View style={styles.sectionHeadCopy}>
            <SectionTitle>{tr('settingsUi.notificationsTitle')}</SectionTitle>
            <Label tone="dim" size={11}>
              {tr('settingsPages.notifyIntro')}
            </Label>
          </View>
          <Pill
            text={notificationPermission.toUpperCase()}
            color={
              notificationPermission === 'granted'
                ? t.ok
                : notificationPermission === 'denied'
                  ? t.error
                  : t.textDim
            }
          />
        </View>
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
            <Row style={styles.wrap}>
              <Button
                title={tr('settingsPages.requestPermission')}
                small
                variant="ghost"
                disabled={notificationPermission === 'granted'}
                onPress={() => void dispatchRegistered('settings:request-notification-permission')}
              />
              <Pill text={notificationAdapter.label.toUpperCase()} color={t.textDim} />
              <Button
                title={tr('settingsPages.testNotification')}
                small
                variant="ghost"
                disabled={notificationPermission !== 'granted'}
                onPress={() => void dispatchRegistered('settings:send-test-notification')}
              />
            </Row>
          </>
        )}
        {notificationPermissionMessage ? (
          <Label tone="error" size={11}>
            {notificationPermissionMessage}
          </Label>
        ) : null}
      </Card>
    </>
  );
}
