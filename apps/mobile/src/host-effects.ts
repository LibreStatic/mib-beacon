import type { NotificationSink, SoundPlayer } from '@mibbeacon/transport';

export interface MobileAlertApi {
  hasPermission(): Promise<boolean>;
  show(message: { title: string; body: string }): Promise<void>;
  /** Raises an audible system alert. */
  alert(): Promise<void>;
}

async function requirePermission(api: MobileAlertApi): Promise<void> {
  if (!(await api.hasPermission())) {
    throw new Error('Notification permission has not been granted on this device.');
  }
}

export function createMobileEffects(
  api: MobileAlertApi,
  gapMs = 700,
): { notifications: NotificationSink; sounds: SoundPlayer } {
  return {
    notifications: {
      async notify(message) {
        await requirePermission(api);
        await api.show(message);
      },
    },
    sounds: {
      async play(_soundId, repeat) {
        await requirePermission(api);
        for (let index = 0; index < repeat; index += 1) {
          if (index > 0) await new Promise((resolve) => setTimeout(resolve, gapMs));
          await api.alert();
        }
      },
    },
  };
}
