import { useEffect, useRef, useState } from 'react';
import { useFocusRing } from './focus-ring';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { a11yState } from './a11y';
import { resolveButtonVisualState, type ButtonVisualVariant } from './component-states';
import { Icon } from './icon';
import type { IconName } from './icon-paths';
import { Text } from './text';
import { useTheme } from './theme';

export interface IconButtonProps {
  icon: IconName;
  /** Accessible name; also the web tooltip. */
  label: string;
  onPress: () => void;
  /** `text` (default) has no border. */
  variant?: ButtonVisualVariant;
  disabled?: boolean;
  /** A pressed toggle: accent tint. */
  selected?: boolean;
  /** The button sits on a selected row, so its colors must suit that fill. */
  onSelection?: boolean;
  /** Set when the button opens a menu or panel. */
  expanded?: boolean;
  /** Count or dot drawn over the corner. */
  badge?: number;
  testID?: string;
  iconSize?: number;
}

/** A square button that shows only an icon. Its target follows the density (44 on touch). */
export function IconButton({
  icon,
  label,
  onPress,
  variant = 'text',
  disabled = false,
  selected,
  onSelection = false,
  expanded,
  badge,
  testID,
  iconSize = 18,
}: IconButtonProps) {
  const t = useTheme();
  const { focused, onFocus, onBlur } = useFocusRing(disabled);
  const [hovered, setHovered] = useState(false);
  const host = useRef<View>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    // react-native-web drops `title`; sighted pointer users still need the name.
    (host.current as unknown as HTMLElement | null)?.setAttribute?.('title', label);
  }, [label]);
  const visual = resolveButtonVisualState(t, variant, {
    pressed: false,
    focused,
    disabled,
  });
  const size = t.density.controlMinHeight;
  const foreground =
    selected || (onSelection && !disabled && !hovered)
      ? t.components.selected.icon
      : visual.foreground;
  return (
    <View ref={host} style={styles.host}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        {...a11yState({
          disabled,
          ...(selected === undefined ? {} : { selected }),
          ...(expanded === undefined ? {} : { expanded }),
        })}
        disabled={disabled}
        onPress={onPress}
        onFocus={onFocus}
        onBlur={onBlur}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        style={({ pressed }) => [
          styles.button,
          {
            width: size,
            height: size,
            backgroundColor: selected
              ? t.components.selected.background
              : (pressed || hovered) && !disabled && variant !== 'primary'
                ? t.components.hover.background
                : visual.background,
            borderColor: focused
              ? selected
                ? t.components.selected.focusInner
                : (pressed || hovered) && !disabled && variant !== 'primary'
                  ? t.components.hover.focusInner
                  : onSelection
                    ? t.components.selected.focusInner
                    : t.focus
              : visual.border,
            borderWidth: focused ? 2 : 1,
          },
        ]}
      >
        <Icon name={icon} size={iconSize} color={foreground} />
        {badge ? (
          <View style={[styles.badge, { backgroundColor: t.components.badge.background }]}>
            <Text style={[styles.badgeText, { color: t.components.badge.foreground }]}>
              {badge > 99 ? '99+' : badge}
            </Text>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { alignSelf: 'center' },
  button: { alignItems: 'center', justifyContent: 'center', borderRadius: 6 },
  badge: {
    position: 'absolute',
    top: 2,
    end: 2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 9, fontWeight: '800' },
});
