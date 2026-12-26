import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PanResponder, Platform, View, type StyleProp, type ViewStyle } from 'react-native';

/** A finger that moves less than this is a tap or a long press on the divider. */
const DRAG_THRESHOLD = 4;
/** The dividers are thin, so a finger may start next to one. */
const TOUCH_SLOP = 8;

interface Props {
  axis: 'x' | 'y';
  /** The drag begins; keep the size to measure from. */
  onStart: () => void;
  /** The distance from the start, along the axis. */
  onDrag: (distance: number) => void;
  style: StyleProp<ViewStyle>;
  children: ReactNode;
}

function NativeDrag({ axis, onStart, onDrag, style, children }: Props) {
  const handlers = useRef({ onStart, onDrag });
  useEffect(() => {
    handlers.current = { onStart, onDrag };
  });
  // One responder for the whole life of the divider: a new one would lose a drag in progress.
  const [responder] = useState(() =>
    PanResponder.create({
      // The divider keeps its taps and long press; a move takes over from it.
      onMoveShouldSetPanResponderCapture: (_event, gesture) =>
        Math.abs(axis === 'x' ? gesture.dx : gesture.dy) >= DRAG_THRESHOLD,
      onPanResponderGrant: () => handlers.current.onStart(),
      onPanResponderMove: (_event, gesture) =>
        handlers.current.onDrag(axis === 'x' ? gesture.dx : gesture.dy),
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
    }),
  );
  return (
    <View style={style} hitSlop={TOUCH_SLOP} {...responder.panHandlers}>
      {children}
    </View>
  );
}

/**
 * Lets a finger drag a pane divider on Android and iOS, where React Native does not send the
 * pointer events that move it in a browser.
 */
export function NativeDividerDrag(props: Props) {
  return Platform.OS === 'web' ? props.children : <NativeDrag {...props} />;
}
