import { describe, expect, it } from 'vitest';
import { assertLegacyEngineBridgeAllowed, legacyEngineBridgeEnabled } from './legacy-bridge';

describe('legacy engine bridge gate', () => {
  it('is opt-in and rejects production enablement', () => {
    expect(legacyEngineBridgeEnabled({})).toBe(false);
    expect(legacyEngineBridgeEnabled({ MIB_BEACON_ENABLE_LEGACY_ENGINE_BRIDGE: 'true' })).toBe(true);
    expect(() => assertLegacyEngineBridgeAllowed(true, true)).toThrow(/not allowed in production/);
    expect(() => assertLegacyEngineBridgeAllowed(true, false)).not.toThrow();
    expect(() => assertLegacyEngineBridgeAllowed(false, true)).not.toThrow();
  });
});
