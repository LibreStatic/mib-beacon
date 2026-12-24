import { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useAppStore } from './store';

/** Follows the platform's reduced-motion setting, including live changes. */
export function useSystemReducedMotion(): void {
  useEffect(() => {
    let active = true;
    const apply = (reduced: boolean) => {
      if (active) useAppStore.getState().setMotionSystemReducedMotion(reduced);
    };
    void AccessibilityInfo.isReduceMotionEnabled()
      .then(apply)
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', apply);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
}
