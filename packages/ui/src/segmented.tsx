import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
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
  const [focused, setFocused] = useState<T | null>(null);
  // A segment that becomes disabled loses focus without a blur event.
  if (focused !== null && (disabled || options.find((item) => item.value === focused)?.disabled)) {
    setFocused(null);
  }
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[styles.group, stretch ? styles.stretch : null]}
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
              style={{ color: foreground, fontSize: 13, fontWeight: active ? '700' : '500' }}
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
  group: { flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'flex-start', maxWidth: '100%' },
  stretch: { alignSelf: 'stretch' },
  segment: {
    flexDirection: 'row',
    gap: 6,
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: -1,
    marginBottom: -1,
    minWidth: 44,
  },
});
