import type { StorageAdapter } from '@mibbeacon/transport';
import type { AutomationSettings } from './types';

const KEY = 'automation.settings';

/** Command and shell actions run code on the host, so both switches start off. */
export const DEFAULT_AUTOMATION_SETTINGS: AutomationSettings = {
  commandActionsEnabled: false,
  shellActionsEnabled: false,
  rateLimitPerMinute: 10,
  retentionDays: 30,
  trapNotifications: true,
  watchNotifications: true,
  queuePaused: false,
};

function bounded(value: unknown, fallback: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(1, Math.min(max, Math.trunc(value)))
    : fallback;
}

function normalize(value: Record<string, unknown>): AutomationSettings {
  const flag = (key: keyof AutomationSettings) =>
    typeof value[key] === 'boolean'
      ? (value[key] as boolean)
      : (DEFAULT_AUTOMATION_SETTINGS[key] as boolean);
  return {
    commandActionsEnabled: flag('commandActionsEnabled'),
    shellActionsEnabled: flag('shellActionsEnabled'),
    rateLimitPerMinute: bounded(
      value.rateLimitPerMinute,
      DEFAULT_AUTOMATION_SETTINGS.rateLimitPerMinute,
      600,
    ),
    retentionDays: bounded(value.retentionDays, DEFAULT_AUTOMATION_SETTINGS.retentionDays, 365),
    trapNotifications: flag('trapNotifications'),
    watchNotifications: flag('watchNotifications'),
    queuePaused: flag('queuePaused'),
  };
}

export class AutomationSettingsStore {
  constructor(private readonly db: StorageAdapter) {}

  get(): AutomationSettings {
    const row = this.db.get<{ value_json: string }>(
      'SELECT value_json FROM settings WHERE key = ?',
      [KEY],
    );
    if (!row) return { ...DEFAULT_AUTOMATION_SETTINGS };
    try {
      return normalize(JSON.parse(row.value_json) as Record<string, unknown>);
    } catch {
      return { ...DEFAULT_AUTOMATION_SETTINGS };
    }
  }

  update(patch: Partial<AutomationSettings>): AutomationSettings {
    const next = normalize({ ...this.get(), ...patch });
    this.db.run(
      `INSERT INTO settings (key, value_json) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`,
      [KEY, JSON.stringify(next)],
    );
    return next;
  }
}
