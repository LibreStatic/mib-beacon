import { describe, expect, it, vi } from 'vitest';
import { createMobileEffects } from './host-effects';

const api = (granted: boolean) => ({
  hasPermission: vi.fn(async () => granted),
  show: vi.fn(async () => {}),
  alert: vi.fn(async () => {}),
});

describe('mobile automation effects', () => {
  it('delivers notifications and repeated alert sounds', async () => {
    const fake = api(true);
    const effects = createMobileEffects(fake, 0);
    await effects.notifications.notify({ title: 't', body: 'b' });
    await effects.sounds.play('default', 2);
    expect(fake.show).toHaveBeenCalledWith({ title: 't', body: 'b' });
    expect(fake.alert).toHaveBeenCalledTimes(2);
  });

  it('fails without notification permission', async () => {
    const effects = createMobileEffects(api(false), 0);
    await expect(effects.notifications.notify({ title: 't', body: 'b' })).rejects.toThrow(
      'permission',
    );
    await expect(effects.sounds.play('default', 1)).rejects.toThrow('permission');
  });
});
