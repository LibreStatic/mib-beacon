export type MotionPreference = 'system' | 'reduce' | 'full';
export type MotionResolution = 'reduce' | 'full';

export interface MotionEnvironment {
  systemReducedMotion: boolean;
  visualRegression?: boolean;
  capture?: boolean;
}

export function isMotionPreference(value: unknown): value is MotionPreference {
  return value === 'system' || value === 'reduce' || value === 'full';
}

export const MOTION_DURATIONS = {
  instant: 0,
  fast: 120,
  normal: 180,
  slow: 240,
} as const;

export const MOTION_EASINGS = {
  standard: 'cubic-bezier(0.2, 0, 0, 1)',
  entrance: 'cubic-bezier(0, 0, 0.2, 1)',
  exit: 'cubic-bezier(0.4, 0, 1, 1)',
} as const;

export type MotionTransitionName =
  'fade' | 'panel' | 'dialog' | 'toast' | 'disclosure' | 'status' | 'reorder';

export interface MotionTransition {
  duration: number;
  easing: string;
  opacityOnly?: boolean;
}

export const MOTION_TRANSITIONS: Readonly<Record<MotionTransitionName, MotionTransition>> = {
  fade: { duration: MOTION_DURATIONS.normal, easing: MOTION_EASINGS.standard },
  panel: { duration: MOTION_DURATIONS.normal, easing: MOTION_EASINGS.standard },
  dialog: { duration: MOTION_DURATIONS.fast, easing: MOTION_EASINGS.entrance },
  toast: { duration: MOTION_DURATIONS.fast, easing: MOTION_EASINGS.entrance, opacityOnly: true },
  disclosure: { duration: MOTION_DURATIONS.fast, easing: MOTION_EASINGS.standard },
  status: { duration: MOTION_DURATIONS.fast, easing: MOTION_EASINGS.standard, opacityOnly: true },
  reorder: {
    duration: MOTION_DURATIONS.normal,
    easing: MOTION_EASINGS.standard,
    opacityOnly: true,
  },
};

export function resolveMotion(
  preference: MotionPreference,
  environment: MotionEnvironment,
): MotionResolution {
  // Capture/visual-regression mode is deliberately authoritative for stable pixels.
  if (environment.visualRegression || environment.capture) return 'reduce';
  if (preference === 'reduce') return 'reduce';
  if (preference === 'full') return 'full';
  return environment.systemReducedMotion ? 'reduce' : 'full';
}

export function getMotionTransition(
  name: MotionTransitionName,
  resolution: MotionResolution,
): MotionTransition {
  const transition = MOTION_TRANSITIONS[name];
  return resolution === 'reduce'
    ? { ...transition, duration: MOTION_DURATIONS.instant, opacityOnly: true }
    : { ...transition };
}

export function defaultMotionPreference(): MotionPreference {
  return 'system';
}
