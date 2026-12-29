import { useEffect, useRef, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { getResponsiveMode } from './breakpoints';
import { FocusPressable, FocusRing } from './focus-pressable';
import { useFocusRing } from './focus-ring';
import { FocusScrollView } from './focus-scroll-view';
import { IconButton } from './icon-button';
import { Card, Label, MotionView, SectionTitle, useMotionResolution } from './primitives';
import type { MotionResolution } from './motion';
import { useSafeAreaBottomInset, useSafeAreaSidePadding, useSafeAreaTopInset } from './safe-area';
import { useUiStrings } from './strings';
import { useTheme } from './theme';

const DIALOG_CARD_PADDING = 12;
/** Backdrop that stays visible between the status bar and the tallest sheet. */
const SHEET_TOP_GAP = 12;

export interface DialogProps {
  visible: boolean;
  /** Invoked by hardware back, Escape (web), backdrop tap, and the header close icon. */
  onRequestClose: () => void;
  title: string;
  subtitle?: string;
  headerAccessory?: ReactNode;
  children: ReactNode;
  /** Sticky action row rendered below the scrollable body. */
  footer?: ReactNode;
  /** 'auto' presents a bottom sheet on compact widths and a centered card otherwise. */
  presentation?: 'auto' | 'sheet' | 'center';
  scrollable?: boolean;
  maxWidth?: number;
  /** Take the full sheet height instead of sizing to content. */
  fillHeight?: boolean;
  /** When false, backdrop taps and Escape are ignored (busy states). */
  dismissable?: boolean;
  closeAccessibilityLabel?: string;
  /** Override the responsive entrance/exit animation when modal sequencing must be immediate. */
  animationType?: 'none' | 'slide' | 'fade';
  motionResolution?: MotionResolution;
}

type FocusTarget = { focus?: () => void; isConnected?: boolean } | null;

/** Visible dialogs, oldest first, so that Escape closes only the one on top. */
const openDialogs: symbol[] = [];

export function Dialog({
  visible,
  onRequestClose,
  title,
  subtitle,
  headerAccessory,
  children,
  footer,
  presentation = 'auto',
  scrollable = true,
  maxWidth = 720,
  fillHeight = false,
  dismissable = true,
  closeAccessibilityLabel,
  animationType,
  motionResolution,
}: DialogProps) {
  const { width, height } = useWindowDimensions();
  const t = useTheme();
  const safeAreaBottomInset = useSafeAreaBottomInset();
  const safeAreaTopInset = useSafeAreaTopInset();
  const sheet =
    presentation === 'sheet' || (presentation === 'auto' && getResponsiveMode(width) === 'compact');
  const sidePadding = useSafeAreaSidePadding(sheet ? 0 : 16);
  const heading = useRef<View>(null);
  const previousFocus = useRef<FocusTarget>(null);
  const systemMotion = useMotionResolution();
  const strings = useUiStrings();
  const resolvedMotion = motionResolution ?? systemMotion;

  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof document === 'undefined') return;
    previousFocus.current = document.activeElement as FocusTarget;
    return () => {
      const previous = previousFocus.current;
      if (previous?.isConnected !== false) {
        setTimeout(() => previous?.focus?.(), 0);
      }
    };
  }, [visible]);

  const dialogId = useRef(Symbol('dialog')).current;
  useEffect(() => {
    if (!visible) return;
    openDialogs.push(dialogId);
    return () => {
      openDialogs.splice(openDialogs.indexOf(dialogId), 1);
    };
  }, [dialogId, visible]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      // The dialog on top can close before the listener of the one below runs.
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (openDialogs.at(-1) !== dialogId) return;
      event.preventDefault();
      if (dismissable) onRequestClose();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [dialogId, dismissable, onRequestClose, visible]);

  const headingRing = useFocusRing();
  const focusHeading = () => {
    if (Platform.OS === 'web') {
      (heading.current as unknown as FocusTarget)?.focus?.();
      return;
    }
    const handle = findNodeHandle(heading.current);
    if (handle != null) AccessibilityInfo.setAccessibilityFocus(handle);
  };
  const requestClose = () => {
    if (dismissable) onRequestClose();
  };

  const sheetMaxHeight = Math.min(
    Math.round(height * 0.92),
    height - safeAreaTopInset - SHEET_TOP_GAP,
  );
  return (
    <Modal
      visible={visible}
      transparent
      navigationBarTranslucent
      statusBarTranslucent
      animationType={animationType ?? 'none'}
      onShow={focusHeading}
      onRequestClose={requestClose}
    >
      <View
        style={[
          styles.backdrop,
          sheet
            ? [styles.backdropSheet, { paddingTop: safeAreaTopInset + SHEET_TOP_GAP }]
            : [
                styles.backdropCenter,
                { paddingTop: 16 + safeAreaTopInset, paddingBottom: 16 + safeAreaBottomInset },
              ],
          sidePadding,
        ]}
        accessibilityViewIsModal
        accessibilityLabel={title}
      >
        <FocusPressable
          focusColor="#ffffff"
          style={StyleSheet.absoluteFill}
          accessibilityRole="button"
          accessibilityLabel={closeAccessibilityLabel ?? strings.closeNamed(title)}
          onPress={requestClose}
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'web' ? undefined : 'padding'}
          style={[styles.avoider, sheet ? null : { maxWidth }]}
        >
          <MotionView
            transition="dialog"
            motionResolution={resolvedMotion}
            style={styles.motionContainer}
          >
            <Card
              style={[
                styles.sheet,
                sheet ? styles.sheetBottom : null,
                sheet ? { paddingBottom: DIALOG_CARD_PADDING + safeAreaBottomInset } : null,
                { maxHeight: sheetMaxHeight },
                fillHeight ? { height: sheetMaxHeight } : null,
              ]}
            >
              {sheet ? <View style={[styles.handle, { backgroundColor: t.border }]} /> : null}
              <View style={styles.heading}>
                {/* Only the text is one node: grouping the row would hide its buttons from TalkBack. */}
                <View
                  ref={heading}
                  tabIndex={-1}
                  style={styles.headingText}
                  accessible
                  accessibilityRole="header"
                  accessibilityLabel={title}
                  // An accessible view is a Tab stop on Android.
                  onFocus={headingRing.onFocus}
                  onBlur={headingRing.onBlur}
                >
                  <SectionTitle>{title}</SectionTitle>
                  {subtitle ? (
                    <Label tone="dim" size={11}>
                      {subtitle}
                    </Label>
                  ) : null}
                  {headingRing.focused && Platform.OS !== 'web' ? <FocusRing /> : null}
                </View>
                {headerAccessory}
                <IconButton
                  icon="close"
                  label={strings.close}
                  disabled={!dismissable}
                  onPress={requestClose}
                />
              </View>
              {scrollable ? (
                <FocusScrollView
                  style={styles.body}
                  contentContainerStyle={styles.bodyContent}
                  keyboardShouldPersistTaps="handled"
                >
                  {children}
                </FocusScrollView>
              ) : (
                <View style={[styles.bodyStatic, fillHeight ? styles.bodyFill : null]}>
                  {children}
                </View>
              )}
              {footer ? <View style={styles.footer}>{footer}</View> : null}
            </Card>
          </MotionView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(5, 9, 16, 0.76)',
  },
  backdropCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  backdropSheet: {
    justifyContent: 'flex-end',
  },
  avoider: {
    width: '100%',
    flexShrink: 1,
    alignSelf: 'center',
  },
  sheet: {
    width: '100%',
    flexShrink: 1,
  },
  motionContainer: { width: '100%', flexShrink: 1 },
  sheetBottom: {
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderBottomWidth: 0,
  },
  handle: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 4 },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headingText: {
    flex: 1,
    gap: 2,
    // Room for the focus ring without moving the title.
    paddingHorizontal: 4,
    marginHorizontal: -4,
  },
  body: {
    flexGrow: 0,
    flexShrink: 1,
  },
  bodyContent: {
    gap: 8,
    paddingBottom: 4,
  },
  bodyStatic: {
    flexShrink: 1,
    gap: 8,
  },
  bodyFill: { flex: 1, flexShrink: 1, minHeight: 0 },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
});
