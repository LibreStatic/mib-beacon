import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { a11yState } from './a11y';
import { Text } from './text';
import { useTheme } from './theme';

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
  disabled?: boolean;
}

/**
 * Exclusive choice between two to five options, drawn as one joined control. The selected
 * segment is filled and carries a check mark, so it never depends on color alone.
 */
export function SegmentedControl<T extends string | number>({
  label,
  options,
  value,
  onChange,
  disabled = false,
}: {
  /** Accessible name of the group; show a visible label next to the control. */
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T | undefined;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  const t = useTheme();
  const [focused, setFocused] = useState<T | null>(null);
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.group}>
      {options.map((option) => {
        const active = option.value === value;
        const inactive = disabled || option.disabled === true;
        const colors = active ? t.components.selected : null;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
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
                backgroundColor: colors?.background ?? t.surface,
                borderColor: focused === option.value ? t.focus : t.border,
                borderWidth: focused === option.value ? 2 : 1,
              },
            ]}
          >
            <Text
              maxFontSizeMultiplier={1.3}
              style={{
                color: colors?.foreground ?? t.text,
                fontSize: 12,
                fontWeight: active ? '700' : '500',
              }}
            >
              {active ? `✓ ${option.label}` : option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'flex-start', maxWidth: '100%' },
  segment: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    marginEnd: -1,
    marginBottom: -1,
    minWidth: 44,
  },
});
