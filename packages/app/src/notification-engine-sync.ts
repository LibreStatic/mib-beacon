/**
 * A local engine delivers rule notifications itself, so it has to know what the user muted.
 * The engine of a server is shared: one person's preference must not mute everyone, and a
 * write on every load would add an audit row each time (and fail for readers).
 */
export async function syncNotificationPreferences(
  settings:
    | { update(patch: { trapNotifications: boolean; watchNotifications: boolean }): unknown }
    | undefined,
  preferences: { trapRules: boolean; watchAlerts: boolean },
  sharedEngine: boolean,
): Promise<void> {
  if (sharedEngine) return;
  await settings?.update({
    trapNotifications: preferences.trapRules,
    watchNotifications: preferences.watchAlerts,
  });
}
