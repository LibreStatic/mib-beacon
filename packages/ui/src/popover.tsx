import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { getResponsiveMode } from './breakpoints';
import { Dialog } from './dialog';
import { FocusPressable } from './focus-pressable';
import { isRtlLayout } from './direction';
import { useSafeAreaBottomInset } from './safe-area';
import { useUiStrings } from './strings';
import { useTheme } from './theme';

interface Anchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

const WIDTH = 280;
const EDGE = 8;

/**
 * Floating panel attached to its trigger; a bottom sheet on phones. Used by `Menu` and
 * `Select`. Escape, the backdrop and the system back button close it.
 */
export function Popover({
  open,
  onClose,
  title,
  trigger,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  trigger: ReactNode;
  children: ReactNode;
}) {
  const t = useTheme();
  const strings = useUiStrings();
  const { width, height } = useWindowDimensions();
  const host = useRef<View>(null);
  const panel = useRef<View>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  // Before Android 15 the window height leaves out the navigation bar, but the panel's window
  // covers it. A panel that opens upward needs the height of its own window.
  const [layerHeight, setLayerHeight] = useState(0);
  const bottomInset = useSafeAreaBottomInset();
  const sheet = getResponsiveMode(width) === 'compact';

  useEffect(() => {
    if (!open) {
      setAnchor(null);
      return;
    }
    if (sheet) return;
    // Not `measureInWindow`: Android leaves the status bar out of it, but the panel's window starts
    // at the top of the screen, so the panel would cover its trigger.
    host.current?.measure?.((_x, _y, width, height, x, y) => setAnchor({ x, y, width, height }));
  }, [open, sheet, width, height]);

  // Arrow keys move between the items; Tab keeps working.
  useEffect(() => {
    if (!open || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      const node = panel.current as unknown as HTMLElement | null;
      const items = [...(node?.querySelectorAll<HTMLElement>('[tabindex="0"], button') ?? [])];
      if (!items.length) return;
      const at = items.indexOf(document.activeElement as HTMLElement);
      const next = event.key === 'ArrowDown' ? at + 1 : at <= 0 ? items.length - 1 : at - 1;
      items[next % items.length]?.focus();
      event.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (previous?.isConnected) previous.focus?.();
    };
  }, [open]);

  const place = () => {
    const area = anchor ?? { x: EDGE, y: EDGE, width: 0, height: 0 };
    const panelWidth = Math.min(WIDTH, width - EDGE * 2);
    const rtl = isRtlLayout();
    const preferred = rtl ? area.x : area.x + area.width - panelWidth;
    const fits = preferred >= EDGE && preferred + panelWidth <= width - EDGE;
    const x = Math.max(EDGE, Math.min(width - panelWidth - EDGE, fits ? preferred : area.x));
    const layer = layerHeight || height;
    const below = layer - bottomInset - area.y - area.height - EDGE * 2;
    const above = area.y - EDGE * 2;
    const up = below < 240 && above > below;
    // Native swaps left and right in RTL; the measured position is physical.
    const side = rtl && Platform.OS !== 'web' ? 'right' : 'left';
    return {
      width: panelWidth,
      [side]: x,
      ...(up
        ? { bottom: layer - area.y + 4, maxHeight: above }
        : { top: area.y + area.height + 4, maxHeight: below }),
    };
  };

  return (
    <View ref={host} collapsable={false}>
      {trigger}
      {sheet ? (
        <Dialog visible={open} title={title} presentation="sheet" onRequestClose={onClose}>
          <View ref={panel}>{children}</View>
        </Dialog>
      ) : (
        <Modal visible={open && anchor !== null} transparent onRequestClose={onClose}>
          <FocusPressable
            accessibilityRole="button"
            accessibilityLabel={strings.closeNamed(title)}
            focusable={false}
            style={StyleSheet.absoluteFill}
            onLayout={(event) => setLayerHeight(event.nativeEvent.layout.height)}
            onPress={onClose}
          />
          <View
            ref={panel}
            accessibilityLabel={title}
            accessibilityViewIsModal
            style={[styles.panel, { backgroundColor: t.surface, borderColor: t.border }, place()]}
          >
            <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 4,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOpacity: 0.22,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 12,
  },
});
