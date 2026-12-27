import { useState } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { a11yState } from './a11y';
import { focusBorder } from './focus-ring';
import { Icon } from './icon';
import type { IconName } from './icon-paths';
import { rovingProps } from './roving';
import { Text } from './text';
import { useTheme } from './theme';

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
  disabled?: boolean;
  /** Leading line icon. */
  icon?: IconName;
}

/**
 * Exclusive choice between two to five options, drawn as one joined control. The selected
 * segment has the accent fill and bold text. `stretch` makes the segments share the full width.
 */
export function SegmentedControl<T extends string | number>({
  label,
  options,
  value,
  onChange,
  disabled = false,
  stretch = false,
}: {
  stretch?: boolean;
  /** Accessible name of the group; show a visible label next to the control. */
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T | undefined;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  const t = useTheme();
  // Native rounds the text widths, and a group that fits exactly can still wrap its last segment.
  // Few segments stay on one line there, and their text gives way when the space is short.
  // Large text would break inside a word there, so the segments wrap as they do on the web.
  const largeText = useWindowDimensions().fontScale > 1.1;
  const longLabels = options.reduce((total, option) => total + option.label.length, 0) > 24;
  const oneLine =
    Platform.OS !== 'web' &&
    options.length <= 4 &&
    !(largeText && longLabels && options.length > 2);
  const [focused, setFocused] = useState<T | null>(null);
  // A segment that becomes disabled loses focus without a blur event.
  if (focused !== null && (disabled || options.find((item) => item.value === focused)?.disabled)) {
    setFocused(null);
  }
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[styles.group, stretch ? styles.stretch : null, oneLine ? styles.oneLineGroup : null]}
    >
      {options.map((option, index) => {
        const active = option.value === value;
        const inactive = disabled || option.disabled === true;
        const fill = active && !inactive ? t.components.primaryButton : null;
        const foreground = inactive
          ? t.components.disabled.foreground
          : (fill?.foreground ?? t.text);
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            {...rovingProps(
              active || (index === 0 && !options.some((item) => item.value === value)),
            )}
            accessibilityLabel={option.label}
            {...a11yState({ checked: active, disabled: inactive }, 'radio')}
            disabled={inactive}
            onPress={() => onChange(option.value)}
            onFocus={() => setFocused(option.value)}
            onBlur={() => setFocused(null)}
            style={[
              styles.segment,
              // The last border stays inside the group, or a scroll view cuts it off.
              index < options.length - 1 ? styles.joined : null,
              oneLine ? styles.oneLineSegment : null,
              {
                minHeight: t.density.controlMinHeight,
                backgroundColor:
                  fill?.background ?? (active ? t.components.disabled.background : t.surface),
                borderColor:
                  focused === option.value
                    ? (fill?.focusInner ?? t.focus)
                    : fill?.border === 'transparent'
                      ? fill.background
                      : t.border,
              },
              focusBorder(focused === option.value, 14),
            ]}
          >
            {option.icon ? <Icon name={option.icon} size={15} color={foreground} /> : null}
            <Text
              maxFontSizeMultiplier={1.3}
              style={[
                { color: foreground, fontSize: 13, fontWeight: active ? '700' : '500' },
                oneLine ? styles.oneLineText : null,
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  stretch: { alignSelf: 'stretch' },
  oneLineGroup: { flexWrap: 'nowrap' },
  oneLineSegment: { flexShrink: 1 },
  oneLineText: { flexShrink: 1, textAlign: 'center' },
  segment: {
    flexDirection: 'row',
    gap: 6,
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: -1,
    minWidth: 44,
  },
  joined: { marginEnd: -1 },
});
