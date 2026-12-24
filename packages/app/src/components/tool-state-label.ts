import type { Translate } from '../i18n/context';
import type { MessageKey } from '../i18n';

/** Engine status words of the switch map and Cisco snapshot, shown translated. */
const STATE_KEYS: Readonly<Record<string, MessageKey>> = {
  supported: 'toolExports.state_supported',
  partial: 'toolExports.state_partial',
  unsupported: 'toolExports.state_unsupported',
  failed: 'toolExports.state_failed',
  'missing-mib': 'toolExports.state_missing-mib',
  cancelled: 'toolExports.state_cancelled',
  queued: 'toolExports.state_queued',
  running: 'toolExports.state_running',
  completed: 'toolExports.state_completed',
  uncertain: 'toolExports.state_uncertain',
  added: 'toolExports.state_added',
  removed: 'toolExports.state_removed',
  changed: 'toolExports.state_changed',
  'support-state-changed': 'toolExports.state_support-state-changed',
  appeared: 'toolExports.state_appeared',
  disappeared: 'toolExports.state_disappeared',
  'moved-port': 'toolExports.state_moved-port',
  'ip-changed': 'toolExports.state_ip-changed',
  'neighbor-changed': 'toolExports.state_neighbor-changed',
  'confidence-changed': 'toolExports.state_confidence-changed',
  'evidence-changed': 'toolExports.state_evidence-changed',
  high: 'toolExports.state_high',
  medium: 'toolExports.state_medium',
  low: 'toolExports.state_low',
};

/** Falls back to the raw word, so a newer engine status is still visible. */
export function toolStateLabel(translate: Translate, value: string): string {
  const key = STATE_KEYS[value];
  return key ? translate(key) : value;
}
