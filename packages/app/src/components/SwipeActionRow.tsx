import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';
import {
  a11yState,
  isRtlLayout,
  Text,
  useTheme,
  useMotionResolution,
  readerGroup,
} from '@mibbeacon/ui';
import { useTranslate } from '../i18n/context';

export function SwipeActionRow({
  children,
  accessibilityLabel,
  leftLabel,
  rightLabel,
  onSwipeLeft,
  onSwipeRight,
  disabled = false,
}: {
  children: ReactNode;
  accessibilityLabel: string;
  leftLabel: string;
  rightLabel: string;
  onSwipeLeft: () => void;
  onSwipeRight: () => void;
  disabled?: boolean;
}) {
  const t = useTheme();
  const translate = useTranslate();
  const reduced = useMotionResolution() === 'reduce';
  const translateX = useRef(new Animated.Value(0)).current;
  // The labels exist only during a drag, so they never show through an idle row.
  const [dragging, setDragging] = useState(false);
  const responder = useMemo(() => {
    const settle = () => {
      if (reduced) {
        translateX.setValue(0);
        setDragging(false);
        return;
      }
      Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start(() =>
        setDragging(false),
      );
    };
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_event, gesture) =>
        !disabled && Math.abs(gesture.dx) > 10 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderGrant: () => setDragging(true),
      onPanResponderMove: (_event, gesture) =>
        translateX.setValue(Math.max(-96, Math.min(96, gesture.dx))),
      onPanResponderRelease: (_event, gesture) => {
        if (!disabled && gesture.dx <= -64) onSwipeLeft();
        else if (!disabled && gesture.dx >= 64) onSwipeRight();
        settle();
      },
      onPanResponderTerminate: settle,
    });
  }, [disabled, onSwipeLeft, onSwipeRight, translateX, reduced]);
  return (
    <View
      {...readerGroup()}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={
        disabled
          ? translate('trapsUi.swipePending')
          : translate('trapsUi.swipeHint', { left: leftLabel, right: rightLabel })
      }
      {...a11yState({ disabled })}
      accessibilityActions={
        disabled
          ? []
          : [
              { name: 'decrement', label: leftLabel },
              { name: 'increment', label: rightLabel },
            ]
      }
      onAccessibilityAction={(event) => {
        if (disabled) return;
        if (event.nativeEvent.actionName === 'decrement') onSwipeLeft();
        else if (event.nativeEvent.actionName === 'increment') onSwipeRight();
      }}
      style={styles.root}
    >
      {dragging ? (
        // The gesture is physical, so each label stays on the side it is revealed from.
        <View
          style={[styles.actions, isRtlLayout() ? styles.actionsRtl : null]}
          pointerEvents="none"
        >
          <Text style={[styles.action, { color: t.semantic.status.up }]}>{rightLabel}</Text>
          <Text style={[styles.action, { color: t.semantic.status.down }]}>{leftLabel}</Text>
        </View>
      ) : null}
      <Animated.View
        style={{ backgroundColor: t.bg, transform: [{ translateX }] }}
        {...responder.panHandlers}
      >
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { overflow: 'hidden' },
  actionsRtl: { flexDirection: 'row-reverse' },
  actions: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  action: { fontSize: 11, fontWeight: '900', textTransform: 'uppercase' },
});
