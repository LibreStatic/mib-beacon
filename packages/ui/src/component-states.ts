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
      focusInner: 'transparent',
      focusOuter: 'transparent',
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
      focusInner: state.focused ? theme.components.primaryButton.focusInner : 'transparent',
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
