import type { PatternTraceEvent, PollSample } from '@mibbeacon/core/client';

export interface ChartPoint {
  x: number;
  y: number;
  sample: PollSample;
}

export interface PatternLatencyPoint {
  x: number;
  y: number;
  event: PatternTraceEvent;
}

export function chartPoints(
  samples: readonly PollSample[],
  width: number,
  height: number,
  bounds?: { minTime: number; maxTime: number; minValue: number; maxValue: number },
): ChartPoint[] {
  const usable = samples.filter(
    (sample): sample is PollSample & { value: number } =>
      sample.value !== null && Number.isFinite(sample.value),
  );
  if (usable.length === 0) return [];
  const minTime = bounds?.minTime ?? Math.min(...usable.map((sample) => sample.sampledAt));
  const maxTime = bounds?.maxTime ?? Math.max(...usable.map((sample) => sample.sampledAt));
  const minValue = bounds?.minValue ?? Math.min(...usable.map((sample) => sample.value));
  const maxValue = bounds?.maxValue ?? Math.max(...usable.map((sample) => sample.value));
  const timeSpan = Math.max(1, maxTime - minTime);
  const valueSpan = Math.max(1e-12, maxValue - minValue);
  return usable.map((sample) => ({
    x: ((sample.sampledAt - minTime) / timeSpan) * width,
    y: height - ((sample.value - minValue) / valueSpan) * height,
    sample,
  }));
}

/** Samples further apart than this did not come from consecutive polls. */
export function gapThresholdMs(intervalMs: number): number {
  return Math.max(intervalMs * 1.75, intervalMs + 1_500);
}

type UsableSample = PollSample & { value: number };

const isUsable = (sample: PollSample): sample is UsableSample =>
  sample.value !== null && Number.isFinite(sample.value);

/** Runs of consecutive samples: a missing value or a skipped poll ends a run. */
export function sampleSegments(
  samples: readonly PollSample[],
  intervalMs: number,
): UsableSample[][] {
  const segments: UsableSample[][] = [];
  let current: UsableSample[] = [];
  let previousAt: number | undefined;
  for (const sample of samples) {
    const skipped =
      previousAt !== undefined && sample.sampledAt - previousAt > gapThresholdMs(intervalMs);
    previousAt = sample.sampledAt;
    if ((skipped || !isUsable(sample)) && current.length) {
      segments.push(current);
      current = [];
    }
    if (isUsable(sample)) current.push(sample);
  }
  if (current.length) segments.push(current);
  return segments;
}

/** Intervals without any stored sample: pauses, outages and failed polls. */
export function sampleGaps(
  samples: readonly PollSample[],
  intervalMs: number,
  until?: number,
): { from: number; to: number }[] {
  const gaps: { from: number; to: number }[] = [];
  const limit = gapThresholdMs(intervalMs);
  for (let index = 1; index < samples.length; index += 1) {
    const from = samples[index - 1]!.sampledAt;
    const to = samples[index]!.sampledAt;
    if (to - from > limit) gaps.push({ from, to });
  }
  const last = samples.at(-1);
  if (last && until !== undefined && until - last.sampledAt > limit) {
    gaps.push({ from: last.sampledAt, to: until });
  }
  return gaps;
}

/** The sample that describes `time`, or undefined when the series has no data there. */
export function sampleAt(
  samples: readonly PollSample[],
  time: number,
  intervalMs: number,
): UsableSample | undefined {
  let best: UsableSample | undefined;
  for (const sample of samples) {
    if (!isUsable(sample)) continue;
    if (!best || Math.abs(sample.sampledAt - time) < Math.abs(best.sampledAt - time)) best = sample;
  }
  return best && Math.abs(best.sampledAt - time) <= gapThresholdMs(intervalMs) / 2
    ? best
    : undefined;
}

/** Evenly spaced round numbers that enclose [min, max]. */
export function valueTicks(min: number, max: number, count = 5): number[] {
  const low = Math.min(min, max);
  const high = max === low ? low + Math.max(1, Math.abs(low)) : Math.max(min, max);
  const rough = (high - low) / Math.max(1, count - 1);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((item) => item >= rough)!;
  const first = Math.floor(low / step);
  const last = Math.ceil(high / step);
  return Array.from({ length: last - first + 1 }, (_value, index) =>
    Number(((first + index) * step).toPrecision(12)),
  );
}

export function formatCompact(value: number): string {
  const absolute = Math.abs(value);
  for (const [limit, suffix] of [
    [1e12, 'T'],
    [1e9, 'G'],
    [1e6, 'M'],
    [1e3, 'k'],
  ] as const) {
    if (absolute >= limit) return `${Number((value / limit).toPrecision(3))} ${suffix}`;
  }
  return String(Number(value.toPrecision(3)));
}

/** Axis time label; the date is included once the axis spans more than a day. */
export function formatAxisTime(time: number, spanMs: number): string {
  const date = new Date(time);
  const two = (value: number) => String(value).padStart(2, '0');
  const clock = `${two(date.getHours())}:${two(date.getMinutes())}`;
  if (spanMs >= 86_400_000) return `${two(date.getMonth() + 1)}-${two(date.getDate())} ${clock}`;
  return spanMs < 600_000 ? `${clock}:${two(date.getSeconds())}` : clock;
}

export type SeriesQuantity = 'bytes' | 'errors' | 'value';

/** What a series measures, as far as its OID tells. */
export function seriesQuantity(oid: string): SeriesQuantity {
  const column = oid.replace(/^\./, '').replace(/\.\d+$/, '');
  if (/^1\.3\.6\.1\.2\.1\.(2\.2\.1\.(10|16)|31\.1\.1\.1\.(6|10))$/.test(column)) return 'bytes';
  if (/^1\.3\.6\.1\.2\.1\.2\.2\.1\.(14|20)$/.test(column)) return 'errors';
  return 'value';
}

export function polylinePoints(points: readonly { x: number; y: number }[]): string {
  return points.map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
}

export function patternMarkerX(
  event: Pick<PatternTraceEvent, 'hitAt'>,
  width: number,
  bounds: { minTime: number; maxTime: number },
): number {
  const timeSpan = Math.max(1, bounds.maxTime - bounds.minTime);
  return ((event.hitAt - bounds.minTime) / timeSpan) * width;
}

export function patternLatencyPoints(
  events: readonly PatternTraceEvent[],
  width: number,
  height: number,
  bounds: { minTime: number; maxTime: number; maxLatency: number },
): PatternLatencyPoint[] {
  const maxLatency = Math.max(1, bounds.maxLatency);
  return events.flatMap((event) => {
    if (event.latencyMs === undefined || !Number.isFinite(event.latencyMs)) return [];
    return [
      {
        x: patternMarkerX(event, width, bounds),
        y: height - (Math.max(0, event.latencyMs) / maxLatency) * height,
        event,
      },
    ];
  });
}
