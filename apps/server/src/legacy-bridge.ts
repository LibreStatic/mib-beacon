export const LEGACY_ENGINE_BRIDGE_ENV = 'MIB_BEACON_ENABLE_LEGACY_ENGINE_BRIDGE';

/**
 * The old raw EngineAPI WebSocket is a development escape hatch only. It is
 * opt-in even on localhost so a production configuration cannot silently
 * expose unauthenticated engine dispatch.
 */
export function legacyEngineBridgeEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env[LEGACY_ENGINE_BRIDGE_ENV] === 'true';
}

export function assertLegacyEngineBridgeAllowed(production: boolean, enabled: boolean): void {
  if (production && enabled) {
    throw new Error('The unauthenticated legacy engine bridge is not allowed in production.');
  }
}
