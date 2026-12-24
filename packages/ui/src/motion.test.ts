import { describe, expect, it } from 'vitest';
import {
  MOTION_DURATIONS,
  defaultMotionPreference,
  getMotionTransition,
  isMotionPreference,
  MOTION_TRANSITIONS,
  resolveMotion,
} from './motion';

describe('motion tokens', () => {
  it('uses the system as the default and resolves system preference', () => {
    expect(defaultMotionPreference()).toBe('system');
    expect(resolveMotion('system', { systemReducedMotion: true })).toBe('reduce');
    expect(resolveMotion('system', { systemReducedMotion: false })).toBe('full');
  });

  it('honors explicit overrides while capture and visual regression win', () => {
    expect(resolveMotion('full', { systemReducedMotion: true })).toBe('full');
    expect(resolveMotion('reduce', { systemReducedMotion: false })).toBe('reduce');
    expect(resolveMotion('full', { systemReducedMotion: false, capture: true })).toBe('reduce');
    expect(resolveMotion('full', { systemReducedMotion: false, visualRegression: true })).toBe(
      'reduce',
    );
    expect(
      resolveMotion('reduce', {
        systemReducedMotion: false,
        capture: false,
        visualRegression: false,
      }),
    ).toBe('reduce');
    expect(
      resolveMotion('full', {
        systemReducedMotion: true,
        capture: true,
        visualRegression: true,
      }),
    ).toBe('reduce');
  });

  it('validates the three preference values at runtime', () => {
    expect(isMotionPreference('system')).toBe(true);
    expect(isMotionPreference('reduce')).toBe(true);
    expect(isMotionPreference('full')).toBe(true);
    expect(isMotionPreference('invalid')).toBe(false);
    expect(isMotionPreference(null)).toBe(false);
  });

  it('provides semantic transitions and instant reduced variants', () => {
    expect(Object.keys(MOTION_TRANSITIONS)).toEqual([
      'fade',
      'panel',
      'dialog',
      'toast',
      'disclosure',
      'status',
      'reorder',
    ]);
    expect(getMotionTransition('dialog', 'full').duration).toBe(MOTION_DURATIONS.fast);
    expect(getMotionTransition('dialog', 'reduce')).toMatchObject({
      duration: 0,
      opacityOnly: true,
    });
    expect(getMotionTransition('reorder', 'full').opacityOnly).toBe(true);
  });
});
