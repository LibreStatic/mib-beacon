import { settingsSource } from './settings-source.testkit';
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

describe('notification settings integration', () => {
  it('exposes notification controls in Settings instead of trap-only implicit permission prompts', () => {
    const settings = settingsSource();
    const navigationSource = fs.readFileSync('packages/app/src/settings-navigation.ts', 'utf8');
    const appRootSource = fs.readFileSync('packages/app/src/AppRoot.tsx', 'utf8');

    expect(navigationSource).toContain("{ id: 'notifications', label: 'Notifications' }");
    expect(settings).toContain('Trap rule notifications');
    expect(settings).toContain('Watch alert notifications');
    expect(settings).toContain('Request notification permission');
    expect(settings).toContain('Notifications are not supported by this host');
    expect(appRootSource).toContain('showIfPermitted(');
    expect(appRootSource).toContain('trapNotifications: notificationPreferences.trapRules');
    expect(appRootSource).not.toContain('NotificationApi.requestPermission()');
  });

  it('declares native notification capability for Android hosts', () => {
    const mobilePackage = fs.readFileSync('apps/mobile/package.json', 'utf8');
    const mobileApp = fs.readFileSync('apps/mobile/App.tsx', 'utf8');
    const appJson = fs.readFileSync('apps/mobile/app.json', 'utf8');

    expect(mobilePackage).toContain('expo-notifications');
    expect(mobileApp).toContain("import * as Notifications from 'expo-notifications'");
    expect(mobileApp).toContain('notifications: nativeNotifications');
    expect(appJson).toContain('android.permission.POST_NOTIFICATIONS');
  });
});
