/**
 * Collect engine events and hand them over once per animation frame, so a fast
 * walk costs one render per frame instead of one per event.
 */
export function createFrameBatcher<T>(
  apply: (items: T[]) => void,
  schedule: (run: () => void) => () => void = scheduleFrame,
) {
  let pending: T[] = [];
  let cancel: (() => void) | null = null;
  const flush = () => {
    cancel?.();
    cancel = null;
    if (pending.length === 0) return;
    const items = pending;
    pending = [];
    apply(items);
  };
  return {
    push(item: T) {
      pending.push(item);
      cancel ??= schedule(flush);
    },
    flush,
    clear() {
      cancel?.();
      cancel = null;
      pending = [];
    },
  };
}

function scheduleFrame(run: () => void): () => void {
  // A hidden page gets no animation frames; the timer keeps results flowing.
  let done = false;
  const once = () => {
    if (done) return;
    done = true;
    cancelTimers();
    run();
  };
  const frame =
    typeof requestAnimationFrame === 'function' ? requestAnimationFrame(once) : undefined;
  const timer = setTimeout(once, frame === undefined ? 16 : 250);
  const cancelTimers = () => {
    clearTimeout(timer);
    if (frame !== undefined) cancelAnimationFrame(frame);
  };
  return () => {
    done = true;
    cancelTimers();
  };
}
