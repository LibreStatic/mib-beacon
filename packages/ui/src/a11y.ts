/**
 * react-native-web drops `accessibilityState` (except `disabled`), so every state is also
 * emitted as the ARIA attribute that is valid for the control's role. React Native accepts the
 * same `aria-*` props, so one object serves web, desktop, Android and iOS.
 */
export interface ControlState {
  selected?: boolean;
  checked?: boolean | 'mixed';
  expanded?: boolean;
  busy?: boolean;
  disabled?: boolean;
}

const SELECTABLE_ROLES = new Set(['tab', 'option', 'row', 'gridcell', 'treeitem']);
const CHECKABLE_ROLES = new Set(['radio', 'checkbox', 'switch', 'menuitemcheckbox']);

export interface ControlAriaProps {
  accessibilityState: ControlState;
  'aria-selected'?: boolean;
  'aria-pressed'?: boolean;
  'aria-checked'?: boolean | 'mixed';
  'aria-expanded'?: boolean;
  'aria-busy'?: boolean;
  'aria-disabled'?: boolean;
}

export function a11yState(state: ControlState = {}, role = 'button'): ControlAriaProps {
  const props: ControlAriaProps = { accessibilityState: state };
  if (state.selected !== undefined) {
    if (SELECTABLE_ROLES.has(role)) props['aria-selected'] = state.selected;
    else if (CHECKABLE_ROLES.has(role)) props['aria-checked'] = state.selected;
    else props['aria-pressed'] = state.selected;
  }
  if (state.checked !== undefined) props['aria-checked'] = state.checked;
  if (state.expanded !== undefined) props['aria-expanded'] = state.expanded;
  if (state.busy !== undefined) props['aria-busy'] = state.busy;
  if (state.disabled) props['aria-disabled'] = true;
  return props;
}
