import { View } from 'react-native';
import { Button, Card, Label, Pill, Row, SectionTitle } from '@mibbeacon/ui';
import { SettingToggle, styles } from '../shared';
import type { SettingsModel } from '../model';

export function NotificationsSettings({ model }: { model: SettingsModel }) {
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
            <SectionTitle>Notifications</SectionTitle>
            <Label tone="dim" size={11}>
              Explicit opt-in controls for local trap-rule and watch-alert notifications.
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
            Notifications are not supported by this host. Rule and watch notifications stay disabled
            until the platform provides a notification adapter.
          </Label>
        ) : (
          <>
            <SettingToggle
              label="Trap rule notifications"
              hint="Show a local notification when a received trap matches a saved rule."
              value={notificationPreferences.trapRules}
              disabled={notificationPermission !== 'granted'}
              onChange={(enabled) => setNotificationPreference('trapRules', enabled)}
            />
            <SettingToggle
              label="Watch alert notifications"
              hint="Show a local notification when a Tool watch threshold fires."
              value={notificationPreferences.watchAlerts}
              disabled={notificationPermission !== 'granted'}
              onChange={(enabled) => setNotificationPreference('watchAlerts', enabled)}
            />
            {notificationPermission !== 'granted' ? (
              <Label tone={notificationPermission === 'denied' ? 'error' : 'warn'} size={11}>
                Permission is {notificationPermission}. Enable notifications explicitly before
                notification toggles can be changed.
              </Label>
            ) : (
              <Label tone="ok" size={11}>
                Permission granted. Enabled classes can notify without requesting permission from
                trap or watch events.
              </Label>
            )}
            <Row style={styles.wrap}>
              <Button
                title="Request notification permission"
                small
                variant="ghost"
                disabled={notificationPermission === 'granted'}
                onPress={() => void dispatchRegistered('settings:request-notification-permission')}
              />
              <Pill text={notificationAdapter.label.toUpperCase()} color={t.textDim} />
              <Button
                title="Send test notification"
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
