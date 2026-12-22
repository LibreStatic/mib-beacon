import { describe, expect, it, vi } from 'vitest';
import {
  createReloadLayoutDirectionAdapter,
  prepareHydratedLayoutDirection,
  type ReloadLayoutDirectionRuntime,
} from './layout-direction';

function runtime(isRtl = false) {
  const value: ReloadLayoutDirectionRuntime = {
    isRtl: vi.fn(() => isRtl),
    allowRtl: vi.fn(),
    swapLeftAndRightInRtl: vi.fn(),
    forceRtl: vi.fn(),
    restart: vi.fn(async () => undefined),
  };
  return value;
}

describe('reload layout direction adapter', () => {
  it('reports the active process direction without mutating native state', () => {
    const native = runtime(true);
    const adapter = createReloadLayoutDirectionAdapter(native);

    expect(adapter.current()).toBe('rtl');
    expect(native.forceRtl).not.toHaveBeenCalled();
  });

  it('prepares every hydrated selection so a rapid switch back wins before restart', () => {
    const native = runtime(false);
    const adapter = createReloadLayoutDirectionAdapter(native);

    adapter.prepare('rtl');
    adapter.prepare('ltr');

    expect(native.allowRtl).toHaveBeenNthCalledWith(1, true);
    expect(native.swapLeftAndRightInRtl).toHaveBeenNthCalledWith(1, true);
    expect(native.forceRtl).toHaveBeenNthCalledWith(1, true);
    expect(native.forceRtl).toHaveBeenNthCalledWith(2, false);
  });

  it('does not prepare a transient direction before locale hydration', () => {
    const native = runtime(false);
    const adapter = createReloadLayoutDirectionAdapter(native);

    expect(prepareHydratedLayoutDirection(adapter, false, 'rtl')).toBe(false);
    expect(native.forceRtl).not.toHaveBeenCalled();
    expect(prepareHydratedLayoutDirection(adapter, true, 'rtl')).toBe(true);
    expect(native.forceRtl).toHaveBeenCalledWith(true);
  });

  it('restarts only when explicitly requested', async () => {
    const native = runtime(false);
    const adapter = createReloadLayoutDirectionAdapter(native);

    adapter.prepare('rtl');
    expect(native.restart).not.toHaveBeenCalled();
    await adapter.restart();
    expect(native.restart).toHaveBeenCalledOnce();
  });
});
