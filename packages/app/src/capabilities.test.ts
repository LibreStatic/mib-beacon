import { describe, expect, it } from 'vitest';
import { capabilityGateModel, createEngineInfoSnapshot } from './capabilities';

describe('capabilityGateModel', () => {
  it('returns a nonblank model for available, configurable, and unavailable states', () => {
    expect(capabilityGateModel('backgroundRuntime', { state: 'available' }).explanation).toContain(
      'available',
    );
    expect(
      capabilityGateModel('backgroundRuntime', {
        state: 'requires-configuration',
        reason: 'Configure a daemon first.',
        settingsTarget: 'runtime',
      }),
    ).toMatchObject({
      state: 'requires-configuration',
      settingsTarget: 'runtime',
      explanation: 'Configure a daemon first.',
    });
    expect(
      capabilityGateModel('resolverSsh', {
        state: 'unavailable',
        reason: 'SSH is not available on this host.',
        alternative: 'Use HTTPS.',
      }),
    ).toMatchObject({
      state: 'unavailable',
      explanation: 'SSH is not available on this host.',
      alternative: 'Use HTTPS.',
    });
  });
});

describe('createEngineInfoSnapshot', () => {
  it('retains the last confirmed value and ignores stale responses', () => {
    const controller = createEngineInfoSnapshot({ version: 1 });
    const first = controller.begin();
    const second = controller.begin();

    expect(controller.snapshot()).toMatchObject({
      confirmed: { version: 1 },
      draft: { version: 1 },
      phase: 'updating',
    });
    expect(controller.confirm(first, { version: 2 })).toBe(false);
    expect(controller.confirm(second, { version: 3 })).toBe(true);
    expect(controller.snapshot()).toMatchObject({
      confirmed: { version: 3 },
      phase: 'confirmed',
    });
  });

  it('restores confirmed info on rejection and exposes uncertain state', () => {
    const controller = createEngineInfoSnapshot({ version: 1 });
    const revision = controller.begin();
    expect(controller.reject(revision, new Error('offline'))).toBe(true);
    expect(controller.snapshot()).toMatchObject({
      confirmed: { version: 1 },
      draft: { version: 1 },
      phase: 'error',
      error: 'offline',
    });
    const next = controller.begin();
    controller.uncertain(next, 'disconnected');
    expect(controller.snapshot()).toMatchObject({ phase: 'uncertain', error: 'disconnected' });
  });
});
