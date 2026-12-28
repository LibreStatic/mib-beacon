import { useEffect, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';

/**
 * Sends Android's Back button or gesture to `onBack` while one is given, instead of leaving the
 * app. A view opened later answers first. Inside a `Modal`, Android calls `onRequestClose` instead.
 */
export function useHardwareBack(onBack: (() => void) | undefined): void {
  const latest = useRef(onBack);
  useEffect(() => {
    latest.current = onBack;
  });
  // Subscribing once per opening keeps the order of nested views when a parent renders again.
  const active = Boolean(onBack);
  useEffect(() => {
    if (!active || Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      latest.current?.();
      return true;
    });
    return () => subscription.remove();
  }, [active]);
}
