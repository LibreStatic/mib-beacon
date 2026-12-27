/** What a horizontal strip needs to know to keep a tab on screen. All sizes are in pixels. */
export interface StripMetrics {
  /** Scroll offset as the platform reports it. */
  offset: number;
  viewport: number;
  content: number;
  /** Browsers count a right-to-left strip down from zero; its physical left edge is negative. */
  negativeOffsets?: boolean;
}

const maxOffset = ({ viewport, content }: StripMetrics) => Math.max(0, content - viewport);

/** Which physical sides of the strip hide more tabs. */
export function hiddenSides(metrics: StripMetrics): { left: boolean; right: boolean } {
  const max = maxOffset(metrics);
  const left = metrics.negativeOffsets ? metrics.offset + max : metrics.offset;
  // Offsets are fractional on dense screens, so the ends allow for one pixel.
  return { left: left > 1, right: left < max - 1 };
}

/** The offset that centers a tab, so its neighbors show on both sides where there are any. */
export function centeredOffset(
  tab: { x: number; width: number },
  metrics: Omit<StripMetrics, 'offset'>,
): number {
  const max = maxOffset({ ...metrics, offset: 0 });
  const left = Math.min(max, Math.max(0, tab.x + tab.width / 2 - metrics.viewport / 2));
  return metrics.negativeOffsets ? left - max : left;
}
