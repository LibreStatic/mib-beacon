import { describe, expect, it, vi } from 'vitest';
import { syncNotificationPreferences } from './notification-engine-sync';

describe('muted notifications and the engine', () => {
  const preferences = { trapRules: false, watchAlerts: true };

  it('tells a local engine', async () => {
    const update = vi.fn();
    await syncNotificationPreferences({ update }, preferences, false);
    expect(update).toHaveBeenCalledWith({ trapNotifications: false, watchNotifications: true });
  });

  it('never writes to the shared engine of a server', async () => {
    const update = vi.fn();
    await syncNotificationPreferences({ update }, preferences, true);
    expect(update).not.toHaveBeenCalled();
  });
});
