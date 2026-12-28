import {
  cloneElement,
  createContext,
  forwardRef,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from 'react';
import {
  ActivityIndicator,
  AccessibilityInfo,
  Animated,
  Platform,
  View,
  Text,
  TextInput,
  Pressable,
  Switch,
  StyleSheet,
  type TextInputProps,
  type SwitchProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { a11yState } from './a11y';
import { useTheme } from './theme';
import { isRtlLayout, LtrText } from './direction';
import { resolveButtonState } from './button-state';
import { focusBorder, useFocusRing } from './focus-ring';
import { FocusPressable } from './focus-pressable';
import {
  resolveButtonVisualState,
  resolveChipVisualState,
  type ButtonVisualVariant,
} from './component-states';
import { Icon } from './icon';
import type { IconName } from './icon-paths';
import { resolveSwitchColors } from './switch-colors';
import {
  getMotionTransition,
  resolveMotion,
  type MotionEnvironment,
  type MotionResolution,
  type MotionTransitionName,
} from './motion';

const MotionContext = createContext<MotionResolution | null>(null);

/** Hands the app's resolved motion preference to every shared animated component. */
export function MotionProvider({
  resolution,
  children,
}: {
  resolution: MotionResolution;
  children: ReactNode;
}) {
  return <MotionContext.Provider value={resolution}>{children}</MotionContext.Provider>;
}

/** The `Modal` animation to use: none when motion is reduced. */
export function useModalAnimation<T extends 'fade' | 'slide'>(animation: T): T | 'none' {
  return useMotionResolution() === 'reduce' ? 'none' : animation;
}

export function useMotionResolution(
  preference: 'system' | 'reduce' | 'full' = 'system',
  environment: Omit<MotionEnvironment, 'systemReducedMotion'> = {},
): MotionResolution {
  const [systemReducedMotion, setSystemReducedMotion] = useState(false);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active) setSystemReducedMotion(value);
    });
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setSystemReducedMotion,
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  const provided = useContext(MotionContext);
  if (provided && preference === 'system') return provided;
  return resolveMotion(preference, { ...environment, systemReducedMotion });
}

/** Non-blocking semantic motion wrapper. Content remains mounted and interactive while it animates. */
export function MotionView({
  children,
  transition = 'fade',
  visible = true,
  motionResolution,
  style,
  ...props
}: ComponentProps<typeof Animated.View> & {
  transition?: MotionTransitionName;
  visible?: boolean;
  motionResolution?: MotionResolution;
}) {
  const systemResolution = useMotionResolution();
  const resolved = motionResolution ?? systemResolution;
  const progress = useRef(new Animated.Value(visible ? 0 : 0)).current;
  const previousVisible = useRef(false);
  useEffect(() => {
    const token = getMotionTransition(transition, resolved);
    const entering = visible && !previousVisible.current;
    previousVisible.current = visible;
    progress.stopAnimation();
    if (token.duration === 0) {
      progress.setValue(visible ? 1 : 0);
      return;
    }
    if (entering || !visible) {
      Animated.timing(progress, {
        toValue: visible ? 1 : 0,
        duration: token.duration,
        useNativeDriver: true,
      }).start();
    }
    return () => progress.stopAnimation();
  }, [progress, resolved, transition, visible]);
  const token = getMotionTransition(transition, resolved);
  const animatedStyle = token.opacityOnly
    ? { opacity: progress }
    : {
        opacity: progress,
        transform: [
          { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
        ],
      };
  return (
    <Animated.View {...props} style={[style, animatedStyle]}>
      {children}
    </Animated.View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: t.surface, borderColor: t.components.divider },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** `onValueChange` is the only change callback: the Android control has no native event to pass. */
export function ThemedSwitch(props: Omit<SwitchProps, 'onChange'>) {
  const t = useTheme();
  const off = resolveSwitchColors(t, false);
  const on = resolveSwitchColors(t, true);
  const current = props.value ? on : off;
  const web = Platform.OS === 'web';
  const webColorProps = web ? { activeThumbColor: current.thumb } : {};
  const control = (
    <Switch
      {...props}
      {...webColorProps}
      style={[web ? styles.webSwitch : null, props.style]}
      trackColor={{ false: off.track, true: on.track }}
      thumbColor={current.thumb}
      ios_backgroundColor={off.track}
    />
  );
  // react-native-web draws a 40x22 input: the surrounding area toggles it too, so the
  // touch target follows the density without stretching the track.
  if (Platform.OS === 'android')
    return <AndroidSwitch {...props} control={control} outline={current.outline} />;
  const targetProps = web
    ? {
        onClick: (event: { target: unknown; currentTarget: unknown }) => {
          if (event.target !== event.currentTarget || props.disabled) return;
          void props.onValueChange?.(!props.value);
        },
      }
    : {};
  // react-native-web resolves the thumb's logical offsets to physical ones unless an
  // ancestor declares the direction, which drew the thumb outside its track in RTL.
  const directionProps = web && isRtlLayout() ? { dir: 'rtl' } : {};
  return (
    <View {...targetProps} style={[styles.switchTarget, { minHeight: t.density.controlMinHeight }]}>
      <View
        {...directionProps}
        style={[styles.nativeSwitchOutline, { borderColor: current.outline }]}
      >
        {control}
      </View>
    </View>
  );
}

/**
 * React Native's Android switch never reports focus, so it cannot show it. The surrounding
 * control takes the focus, the touch and the switch role, and the native one only draws the state.
 */
function AndroidSwitch({
  control,
  outline,
  value,
  disabled,
  onValueChange,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: Omit<SwitchProps, 'onChange'> & { control: ReactElement<SwitchProps>; outline: string }) {
  const t = useTheme();
  return (
    <FocusPressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      {...a11yState({ checked: Boolean(value), disabled: Boolean(disabled) }, 'switch')}
      disabled={disabled}
      onPress={() => void onValueChange?.(!value)}
      style={[styles.switchTarget, styles.androidSwitch, { minHeight: t.density.controlMinHeight }]}
    >
      <View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        style={[styles.nativeSwitchOutline, { borderColor: outline }]}
      >
        {cloneElement(control, { disabled: true })}
      </View>
    </FocusPressable>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  const t = useTheme();
  return (
    <Text maxFontSizeMultiplier={1.3} style={[styles.sectionTitle, { color: t.text }]}>
      {children}
    </Text>
  );
}

export const Field = forwardRef<TextInput, { label?: string } & TextInputProps>(function Field(
  { label, onFocus, onBlur, style, multiline, accessibilityLabel, ...props },
  ref,
) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      {label ? (
        <Text maxFontSizeMultiplier={1.3} style={[styles.label, { color: t.text }]}>
          {label}
        </Text>
      ) : null}
      <TextInput
        // Browsers lay out an empty automatic-direction input left to right, which
        // scrambles a right-to-left placeholder.
        {...(Platform.OS === 'web' && isRtlLayout() && !(props.value ?? props.defaultValue)
          ? { dir: 'rtl' }
          : {})}
        {...props}
        ref={ref}
        placeholderTextColor={t.workbench.inputForeground}
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel={accessibilityLabel ?? label}
        multiline={multiline}
        maxFontSizeMultiplier={1.3}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[
          styles.input,
          {
            color: t.workbench.inputForeground,
            borderColor: focused ? t.focus : t.border,
            backgroundColor: t.workbench.inputBackground,
            minHeight: t.density.controlMinHeight,
          },
          focusBorder(focused, 10, 8),
          multiline ? styles.inputMultiline : null,
          style,
        ]}
      />
    </View>
  );
});

export function Button({
  title,
  onPress,
  disabled,
  loading,
  loadingTitle,
  variant = 'primary',
  small,
  accessibilityLabel,
  testID,
  icon,
  expanded,
}: {
  /** Set when the button opens a menu or panel. */
  expanded?: boolean;
  /** Leading line icon. */
  icon?: IconName;
  /** Locale-independent handle for browser and device automation. */
  testID?: string;
  title: string;
  /** Names the target when the title alone does not, for example one row of many. */
  accessibilityLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  /** Shows a spinner, swaps to `loadingTitle`, and suppresses presses. */
  loading?: boolean;
  loadingTitle?: string;
  /**
   * One `primary` per region. `quiet` (alias `ghost`) has a soft border, `text` none, `danger` is
   * quiet red.
   */
  variant?: ButtonVisualVariant;
  small?: boolean;
}) {
  const t = useTheme();
  const [pressed, setPressed] = useState(false);
  const { isBusy, isDisabled, label } = resolveButtonState({
    title,
    loading,
    loadingTitle,
    disabled,
  });
  const { focused, onFocus, onBlur } = useFocusRing(isDisabled);
  const visual = resolveButtonVisualState(t, variant, {
    pressed,
    focused,
    disabled: isDisabled,
  });
  return (
    <View
      style={[
        styles.buttonFocusOuter,
        {
          borderColor: visual.focusOuter,
        },
      ]}
    >
      <Pressable
        testID={testID}
        onPress={() => {
          if (isBusy) return;
          onPress();
        }}
        disabled={isDisabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        {...a11yState({
          busy: isBusy,
          disabled: isDisabled,
          ...(expanded === undefined ? {} : { expanded }),
        })}
        onFocus={onFocus}
        onBlur={onBlur}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={[
          styles.button,
          small && styles.buttonSmall,
          {
            backgroundColor: visual.background,
            borderColor: focused ? visual.focusInner : visual.border,
            minHeight: t.density.controlMinHeight,
          },
          focusBorder(focused, small ? 12 : 16, small ? 6 : 10),
        ]}
      >
        <View style={styles.buttonContent}>
          {isBusy ? <ActivityIndicator size="small" color={visual.foreground} /> : null}
          {icon && !isBusy ? <Icon name={icon} size={16} color={visual.foreground} /> : null}
          <Text
            maxFontSizeMultiplier={1.3}
            style={[
              styles.buttonText,
              small && styles.buttonTextSmall,
              { color: visual.foreground },
            ]}
          >
            {label}
          </Text>
        </View>
      </Pressable>
    </View>
  );
}

/** A pressable chip used for segmented choices (version, protocols). */
export function Chip({
  label,
  active,
  onPress,
  disabled = false,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  disabled?: boolean;
}) {
  const t = useTheme();
  const { focused, onFocus, onBlur } = useFocusRing(disabled);
  const visual = resolveChipVisualState(t, { active: Boolean(active), focused });
  return (
    <View style={[styles.chipFocusOuter, { borderColor: visual.focusOuter }]}>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        {...a11yState({ selected: Boolean(active), disabled })}
        onFocus={onFocus}
        onBlur={onBlur}
        style={[
          styles.chip,
          {
            backgroundColor: visual.background,
            borderColor: visual.border,
            minHeight: t.density.controlMinHeight,
          },
        ]}
      >
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ color: visual.foreground, fontSize: 13, fontWeight: active ? '700' : '500' }}
        >
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

/** A short tag. Prefer `StatusPill` for states and severities. */
export function Pill({ text, color }: { text: string; color?: string }) {
  const t = useTheme();
  const neutral = t.components.status.neutral;
  return (
    <View style={[styles.pill, { backgroundColor: neutral.background }]}>
      {color ? <View style={[styles.pillMark, { backgroundColor: color }]} /> : null}
      <Text
        maxFontSizeMultiplier={1.3}
        // A caller's color was chosen against the surfaces, so it marks the tag instead.
        style={{ color: neutral.foreground, fontSize: 11, fontWeight: '600' }}
      >
        {text}
      </Text>
    </View>
  );
}

export function Mono({
  children,
  dim,
  size = 12,
  numberOfLines,
}: {
  children: ReactNode;
  dim?: boolean;
  size?: number;
  numberOfLines?: number;
}) {
  const t = useTheme();
  return (
    <LtrText
      numberOfLines={numberOfLines}
      ellipsizeMode={numberOfLines ? 'middle' : undefined}
      maxFontSizeMultiplier={1.3}
      style={{ fontFamily: 'monospace', fontSize: size, color: dim ? t.textDim : t.mono }}
    >
      {children}
    </LtrText>
  );
}

export function Label({
  children,
  tone,
  size = 13,
}: {
  children: ReactNode;
  tone?: 'ok' | 'error' | 'warn' | 'dim';
  size?: number;
}) {
  const t = useTheme();
  const color =
    tone === 'ok'
      ? t.ok
      : tone === 'error'
        ? t.error
        : tone === 'warn'
          ? t.warn
          : tone === 'dim'
            ? t.textDim
            : t.text;
  return (
    <Text maxFontSizeMultiplier={1.3} style={{ color, fontSize: size }}>
      {children}
    </Text>
  );
}

/** Icon, one sentence and one action. `hint` adds a second line when it helps. */
export function EmptyState({
  title,
  hint,
  icon,
  action,
  testID,
}: {
  title: string;
  hint?: string;
  icon?: IconName;
  action?: { label: string; onPress: () => void; icon?: IconName; testID?: string };
  testID?: string;
}) {
  const t = useTheme();
  return (
    <View testID={testID} style={styles.empty}>
      {icon ? (
        <View style={[styles.emptyIcon, { backgroundColor: t.components.selected.background }]}>
          <Icon name={icon} size={24} color={t.components.selected.icon} />
        </View>
      ) : null}
      <Text
        maxFontSizeMultiplier={1.3}
        style={{ color: t.text, fontSize: 15, fontWeight: '600', textAlign: 'center' }}
      >
        {title}
      </Text>
      {hint ? (
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ color: t.textDim, fontSize: 13, textAlign: 'center' }}
        >
          {hint}
        </Text>
      ) : null}
      {action ? (
        <View style={styles.emptyAction}>
          <Button
            title={action.label}
            onPress={action.onPress}
            icon={action.icon}
            testID={action.testID}
          />
        </View>
      ) : null}
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.row, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  webSwitch: {
    width: 40,
    height: 22,
  },
  switchTarget: {
    alignSelf: 'flex-start',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 44,
  },
  // Keeps the focus ring clear of the track without moving it.
  androidSwitch: { paddingHorizontal: 4, marginHorizontal: -4, borderRadius: 8 },
  nativeSwitchOutline: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 999,
  },
  card: { borderWidth: 1, borderRadius: 8, padding: 12, gap: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '600' },
  field: { gap: 4, flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0 },
  label: { fontSize: 12, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
  },
  inputMultiline: {
    minHeight: 96,
    textAlignVertical: 'top',
    fontFamily: 'monospace',
    fontSize: 12,
  },
  button: {
    maxWidth: '100%',
    borderRadius: 6,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonFocusOuter: { borderWidth: 2, borderRadius: 8, margin: -2 },
  buttonSmall: { paddingVertical: 6, paddingHorizontal: 12 },
  buttonContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  // Long translations wrap inside the button instead of running off screen.
  buttonText: { fontWeight: '600', fontSize: 14, flexShrink: 1, textAlign: 'center' },
  buttonTextSmall: { fontSize: 12 },
  chip: {
    borderWidth: 1,
    borderRadius: 6,
    paddingVertical: 5,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // A long name wraps inside its chip instead of leaving the row.
  chipFocusOuter: { borderWidth: 2, borderRadius: 8, margin: -2, flexShrink: 1, maxWidth: '100%' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 6,
    paddingVertical: 2,
    paddingHorizontal: 8,
  },
  pillMark: { width: 6, height: 6, borderRadius: 3 },
  empty: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 16, gap: 6 },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyAction: { marginTop: 8 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
});
