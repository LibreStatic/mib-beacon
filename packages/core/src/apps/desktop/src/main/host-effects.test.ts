import { describe, expect, it, vi } from 'vitest';
import { createDesktopNotificationSink, createDesktopSoundPlayer } from './host-effects';

describe('desktop automation effects', () => {
  it('shows the rendered title and body', async () => {
    const show = vi.fn();
    const created: unknown[] = [];
    class Fake {
      static isSupported = () => true;
      constructor(options: unknown) {
        created.push(options);
      }
      show = show;
    }
    await createDesktopNotificationSink(Fake).notify({ title: 'Link down', body: '1.3.6' });
    expect(created).toEqual([{ title: 'Link down', body: '1.3.6' }]);
    expect(show).toHaveBeenCalledOnce();
  });

  it('fails instead of reporting success when notifications are unsupported', async () => {
    class Fake {
      static isSupported = () => false;
      show() {}
    }
    await expect(
      createDesktopNotificationSink(Fake).notify({ title: 't', body: 'b' }),
    ).rejects.toThrow('cannot show notifications');
  });

  it('beeps once per repetition', async () => {
    const beep = vi.fn();
    await createDesktopSoundPlayer(beep, 0).play('default', 3);
    expect(beep).toHaveBeenCalledTimes(3);
  });
});
