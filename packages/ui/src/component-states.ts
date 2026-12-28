import type { Theme } from './theme-types';

/** `ghost` is the older name of `quiet`. */
export type ButtonVisualVariant = 'primary' | 'quiet' | 'ghost' | 'danger' | 'text';

export interface ComponentInteractionState {
  pressed?: boolean;
  focused?: boolean;
  disabled?: boolean;
}

export interface ButtonVisualState {
  background: string;
  foreground: string;
  border: string;
  focusInner: string;
  focusOuter: string;
}

export function resolveButtonVisualState(
  theme: Theme,
  variant: ButtonVisualVariant,
  state: ComponentInteractionState,
): ButtonVisualState {
  if (state.disabled) {
    return {
      background: variant === 'text' ? 'transparent' : theme.components.disabled.background,
      foreground: theme.components.disabled.foreground,
      border: variant === 'text' ? 'transparent' : theme.components.disabled.border,
      focusInner: state.focused ? theme.focus : 'transparent',
      focusOuter: state.focused ? theme.focus : 'transparent',
    };
  }

  if (variant === 'primary') {
    return {
      background: state.pressed
        ? theme.components.primaryButton.pressedBackground
        : theme.components.primaryButton.background,
      foreground: state.pressed
        ? theme.components.primaryButton.pressedForeground
        : theme.components.primaryButton.foreground,
      border: theme.components.primaryButton.border,
      focusInner: state.focused
        ? state.pressed
          ? theme.components.primaryButton.pressedFocusInner
          : theme.components.primaryButton.focusInner
        : 'transparent',
      focusOuter: state.focused ? theme.components.primaryButton.focusOuter : 'transparent',
    };
  }

  if (variant === 'danger') {
    return {
      background: state.pressed
        ? theme.components.dangerButton.pressedBackground
        : theme.components.dangerButton.background,
      foreground: state.pressed
        ? theme.components.dangerButton.pressedForeground
        : theme.components.dangerButton.foreground,
      border: theme.components.dangerButton.border,
      focusInner: state.focused
        ? state.pressed
          ? theme.components.dangerButton.pressedFocusInner
          : theme.components.dangerButton.focusInner
        : 'transparent',
      focusOuter: state.focused ? theme.components.primaryButton.focusOuter : 'transparent',
    };
  }

  const rest = variant === 'text' ? 'transparent' : theme.border;
  return {
    background: state.pressed ? theme.components.hover.background : 'transparent',
    foreground: state.pressed ? theme.components.hover.foreground : theme.accent,
    border: state.pressed && variant !== 'text' ? theme.components.hover.border : rest,
    focusInner: state.focused
      ? state.pressed
        ? theme.components.hover.focusInner
        : theme.components.primaryButton.focusOuter
      : 'transparent',
    focusOuter: state.focused ? theme.components.primaryButton.focusOuter : 'transparent',
  };
}

export interface ChipVisualState {
  background: string;
  foreground: string;
  border: string;
  focusOuter: string;
}

export function resolveChipVisualState(
  theme: Theme,
  { active, focused }: { active: boolean; focused: boolean },
): ChipVisualState {
  return {
    background: active ? theme.components.primaryButton.background : theme.surface,
    foreground: active ? theme.components.primaryButton.foreground : theme.text,
    border: active
      ? theme.components.primaryButton.border === 'transparent'
        ? theme.components.primaryButton.background
        : theme.components.primaryButton.border
      : theme.border,
    focusOuter: focused ? theme.components.primaryButton.focusOuter : 'transparent',
  };
}

/**
 * A navigation row with a title and dim copy. The dim text and focus colors are only checked against
 * the page surfaces, so selected and hovered rows use the ones checked against their own background.
 */
export function resolveRowVisualState(
  theme: Theme,
  { selected = false, hovered = false }: { selected?: boolean; hovered?: boolean },
): {
  background: string;
  foreground: string;
  mutedForeground: string;
  icon: string;
  focusInner: string;
} {
  if (selected) return theme.components.selected;
  if (hovered) {
    const { background, foreground, focusInner } = theme.components.hover;
    return { background, foreground, mutedForeground: foreground, icon: foreground, focusInner };
  }
  return {
    background: 'transparent',
    foreground: theme.text,
    mutedForeground: theme.textDim,
    icon: theme.text,
    focusInner: theme.focus,
  };
}
