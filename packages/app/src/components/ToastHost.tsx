import { useEffect, useRef } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import {
  FocusPressable,
  Button,
  Icon,
  Label,
  MotionView,
  useTheme,
  type Theme,
} from '@mibbeacon/ui';
import type { MotionResolution } from '@mibbeacon/ui/motion';
import { useAppStore } from '../store';
import type { ToastItem, ToastTone } from '../toast-queue';

function toneColor(tone: ToastTone, t: Theme): string {
  switch (tone) {
    case 'success':
      return t.ok;
    case 'error':
      return t.error;
    case 'warn':
      return t.warn;
    default:
      return t.accent;
  }
}

/**
 * Single mounted host that renders transient, bottom-pinned toasts above the
 * workspace. The full-screen overlay is pointer-transparent, so only the toast
 * cards catch taps and the rest of the UI remains interactive.
 */
export function ToastHost() {
  const t = useTheme();
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);
  const motionResolution = useAppStore((s) => s.motionResolution);
  const announced = useRef<Set<string>>(new Set());

  useEffect(() => {
    for (const toast of toasts) {
      if (announced.current.has(toast.id)) continue;
      announced.current.add(toast.id);
      // Covers iOS, which has no accessibilityLiveRegion mapping.
      AccessibilityInfo.announceForAccessibility(toast.message);
    }
    // Forget ids that have left the queue so a re-pushed message announces again.
    const live = new Set(toasts.map((toast) => toast.id));
    for (const id of announced.current) if (!live.has(id)) announced.current.delete(id);
  }, [toasts]);

  return (
    <View style={[StyleSheet.absoluteFill, styles.overlay]} pointerEvents="box-none">
      <View
        style={[styles.stack, { padding: t.space.md, gap: t.space.sm }]}
        pointerEvents="box-none"
      >
        {toasts.map((toast) => (
          <ToastCard
            key={toast.id}
            toast={toast}
            accent={toneColor(toast.tone, t)}
            theme={t}
            onDismiss={dismissToast}
            motionResolution={motionResolution}
          />
        ))}
      </View>
    </View>
  );
}

function ToastCard({
  toast,
  accent,
  theme: t,
  onDismiss,
  motionResolution,
}: {
  toast: ToastItem;
  accent: string;
  theme: Theme;
  onDismiss: (id: string) => void;
  motionResolution: MotionResolution;
}) {
  const isError = toast.tone === 'error';
  return (
    <MotionView transition="toast" motionResolution={motionResolution}>
      <FocusPressable
        onPress={() => onDismiss(toast.id)}
        accessibilityRole={isError ? 'alert' : 'text'}
        accessibilityLiveRegion={isError ? 'assertive' : 'polite'}
        accessibilityLabel={toast.message}
        style={[
          styles.card,
          {
            backgroundColor: t.surface,
            borderColor: t.components.divider,
            borderStartColor: accent,
            gap: t.space.sm,
            paddingVertical: t.space.sm,
            paddingHorizontal: t.space.md,
          },
        ]}
      >
        <Icon
          name={
            toast.tone === 'success'
              ? 'success'
              : toast.tone === 'warn'
                ? 'warning'
                : isError
                  ? 'error'
                  : 'info'
          }
          color={accent}
        />
        <View style={styles.message}>
          <Label
            tone={
              toast.tone === 'success'
                ? 'ok'
                : toast.tone === 'warn'
                  ? 'warn'
                  : isError
                    ? 'error'
                    : 'dim'
            }
          >
            {toast.message}
          </Label>
        </View>
        {toast.actionLabel ? (
          <Button
            title={toast.actionLabel}
            variant="text"
            small
            onPress={() => {
              toast.onAction?.();
              onDismiss(toast.id);
            }}
          />
        ) : null}
      </FocusPressable>
    </MotionView>
  );
}

const styles = StyleSheet.create({
  overlay: {
    // Above in-tree workspace overlays such as the Command Palette backdrop.
    zIndex: 100000,
  },
  stack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 520,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderStartWidth: 4,
    borderRadius: 8,
    shadowColor: '#000000',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  message: { flex: 1, flexShrink: 1 },
});
