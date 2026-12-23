import { Platform } from 'react-native';
import { isRtlLayout } from './direction';

interface RovingNode {
  getAttribute(name: string): string | null;
  closest(selector: string): { querySelectorAll(selector: string): ArrayLike<RovingNode> } | null;
  focus(): void;
  click(): void;
}

export interface RovingKeyEvent {
  key: string;
  currentTarget: unknown;
  preventDefault(): void;
}

/** Moves among the radios or tabs of one group; arrows select, as Space does in place. */
export function handleRovingKey(event: RovingKeyEvent, rtl = false): void {
  const node = event.currentTarget as RovingNode;
  if (event.key === ' ' || event.key === 'Spacebar') {
    event.preventDefault();
    node.click();
    return;
  }
  const group = node.closest('[role="radiogroup"], [role="tablist"]');
  if (!group) return;
  const items = Array.from(group.querySelectorAll(`[role="${node.getAttribute('role')}"]`)).filter(
    (item) => item.getAttribute('aria-disabled') !== 'true',
  );
  const from = items.indexOf(node);
  const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
  const back = rtl ? 'ArrowRight' : 'ArrowLeft';
  let to: number;
  if (event.key === forward || event.key === 'ArrowDown') to = from + 1;
  else if (event.key === back || event.key === 'ArrowUp') to = from - 1;
  else if (event.key === 'Home') to = 0;
  else if (event.key === 'End') to = items.length - 1;
  else return;
  event.preventDefault();
  const next = items[(to + items.length) % items.length];
  next?.focus();
  next?.click();
}

/**
 * Web keyboard behavior of one radio or tab: the group is a single tab stop (`tabbable` marks
 * it) and arrows, Home, End and Space work. Native platforms need none of this.
 */
export function rovingProps(tabbable: boolean): object {
  if (Platform.OS !== 'web') return {};
  return {
    tabIndex: tabbable ? 0 : -1,
    onKeyDown: (event: RovingKeyEvent) => handleRovingKey(event, isRtlLayout()),
  };
}
