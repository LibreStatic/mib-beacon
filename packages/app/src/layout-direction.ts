export type LayoutDirection = 'ltr' | 'rtl';

/**
 * Host seam for platforms whose native layout direction is fixed at process
 * startup. `prepare` persists the direction for the next launch; it must not
 * reload the app or claim that the active process has already changed.
 */
export interface HostLayoutDirectionAdapter {
  current(): LayoutDirection;
  prepare(direction: LayoutDirection): void;
  restart(): Promise<void>;
}

export interface ReloadLayoutDirectionRuntime {
  isRtl(): boolean;
  allowRtl(enabled: boolean): void;
  swapLeftAndRightInRtl(enabled: boolean): void;
  forceRtl(enabled: boolean): void;
  restart(): Promise<void>;
}

/**
 * Adapts a reload-based native runtime such as React Native I18nManager.
 *
 * `forceRtl` is intentionally called for every hydrated preference. A rapid
 * RTL -> LTR change before restart must overwrite the previously prepared
 * native value even though `isRtl()` still reports the current process layout.
 */
export function createReloadLayoutDirectionAdapter(
  runtime: ReloadLayoutDirectionRuntime,
): HostLayoutDirectionAdapter {
  return {
    current: () => (runtime.isRtl() ? 'rtl' : 'ltr'),
    prepare: (direction) => {
      runtime.allowRtl(true);
      runtime.swapLeftAndRightInRtl(true);
      runtime.forceRtl(direction === 'rtl');
    },
    restart: () => runtime.restart(),
  };
}

/** Prevents a transient boot default from overwriting persisted RTL state. */
export function prepareHydratedLayoutDirection(
  adapter: HostLayoutDirectionAdapter | undefined,
  hydrated: boolean,
  direction: LayoutDirection,
): boolean {
  if (!adapter || !hydrated) return false;
  adapter.prepare(direction);
  return true;
}
