import type { NotificationSink, SoundPlayer } from '@mibbeacon/transport';

export interface DesktopNotificationApi {
  new (options: { title: string; body: string }): { show(): void };
  isSupported(): boolean;
}

/** Automation notifications are shown by the main process, with or without a window. */
export function createDesktopNotificationSink(api: DesktopNotificationApi): NotificationSink {
  return {
    async notify({ title, body }) {
      if (!api.isSupported()) throw new Error('This desktop session cannot show notifications.');
      new api({ title, body }).show();
    },
  };
}

/** Every sound ID maps to the system alert sound, repeated as configured. */
export function createDesktopSoundPlayer(beep: () => void, gapMs = 350): SoundPlayer {
  return {
    async play(_soundId, repeat) {
      for (let index = 0; index < repeat; index += 1) {
        if (index > 0) await new Promise((resolve) => setTimeout(resolve, gapMs));
        beep();
      }
    },
  };
}
