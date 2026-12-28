import { useEffect, useId, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Platform, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  G,
  Line,
  Polyline,
  Rect,
  Text as SvgText,
} from 'react-native-svg';
import type { PatternTraceEvent, PatternTraceSession, PollSample } from '@mibbeacon/core/client';
import { FocusPressable, a11yState, Mono, Row, Text, useTheme } from '@mibbeacon/ui';
import {
  chartPoints,
  formatAxisTime,
  formatCompact,
  patternLatencyPoints,
  patternMarkerX,
  polylinePoints,
  sampleAt,
  sampleGaps,
  sampleSegments,
  valueTicks,
} from '../tool-chart';
import { useTranslate } from '../i18n/context';
import { activeLocale } from '../i18n/runtime';

const PLOT_LEFT = 56;
const PLOT_TOP = 8;
const AXIS_HEIGHT = 34;
const LEGEND_ROW = 16;
/** Series differ by dash pattern too, so color is never the only cue. */
export const SERIES_DASHES = [undefined, '7 4', '2 3', '10 3 2 3'] as const;

export interface ToolChartSeries {
  id: string;
  name: string;
  color: string;
  samples: PollSample[];
  intervalMs: number;
  dash?: string;
}

export interface ToolLineChartHandle {
  exportPng: () => void;
}

export interface ChartPngExport {
  fileName: string;
  base64: string;
  mimeType: 'image/png';
  width: number;
  height: number;
}

export function ToolLineChart({
  ref,
  series,
  title,
  unit,
  rangeMs = null,
  height = 260,
  hiddenSeriesIds = [],
  onToggleSeries,
  patternSessions = [],
  patternEvents = {},
  hiddenPatternSessionIds = [],
  onTogglePatternSession,
  sharePng,
  onExportError,
}: {
  ref?: Ref<ToolLineChartHandle>;
  series: ToolChartSeries[];
  title?: string;
  unit?: string;
  /** Width of the time axis ending now; null shows every stored sample. */
  rangeMs?: number | null;
  height?: number;
  hiddenSeriesIds?: string[];
  onToggleSeries?: (seriesId: string) => void;
  patternSessions?: PatternTraceSession[];
  patternEvents?: Record<string, PatternTraceEvent[]>;
  hiddenPatternSessionIds?: string[];
  onTogglePatternSession?: (sessionId: string) => void;
  sharePng?: (capture: ChartPngExport) => Promise<void>;
  onExportError?: (cause: unknown) => void;
}) {
  const t = useTheme();
  const translate = useTranslate();
  const chartTitle = title ?? translate('toolsUi.chartTitle');
  const heading = unit ? `${chartTitle}, ${unit}` : chartTitle;
  const plotClipId = `tool-chart-plot-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [width, setWidth] = useState(520);
  const [cursorTime, setCursorTime] = useState<number | null>(null);
  const [focused, setFocused] = useState(false);
  const [exporting, setExporting] = useState(false);
  const svgRef = useRef<{
    elementRef?: { current?: SVGSVGElement | null };
    toDataURL?: (
      callback: (value: string) => void,
      options?: { width?: number; height?: number },
    ) => void;
  } | null>(null);

  const visible = series.filter((item) => !hiddenSeriesIds.includes(item.id));
  const visiblePatterns = patternSessions.filter(
    (session) => !hiddenPatternSessionIds.includes(session.id),
  );
  const traceTimes = visiblePatterns.flatMap((session) =>
    uniquePatternEvents(patternEvents[session.id] ?? []).map((event) => event.hitAt),
  );
  const allTimes = [
    ...visible.flatMap((item) => item.samples.map((sample) => sample.sampledAt)),
    ...traceTimes,
  ];
  // The axis ends now, so a paused or failing series shows as missing data.
  const maxTime = allTimes.reduce((latest, time) => Math.max(latest, time), Date.now());
  const minTime =
    rangeMs === null
      ? allTimes.reduce((earliest, time) => Math.min(earliest, time), maxTime)
      : maxTime - rangeMs;
  const span = Math.max(1, maxTime - minTime);
  const values = visible.flatMap((item) =>
    item.samples.flatMap((sample) =>
      sample.value !== null && Number.isFinite(sample.value) && sample.sampledAt >= minTime
        ? [sample.value]
        : [],
    ),
  );
  const hasData = values.length > 0 || traceTimes.length > 0;
  const low = values.reduce((result, value) => Math.min(result, value), Infinity);
  const high = values.reduce((result, value) => Math.max(result, value), -Infinity);
  const ticks = values.length
    ? valueTicks(low >= 0 && low < high / 2 ? 0 : low, high)
    : valueTicks(0, 1);
  const bounds = {
    minTime,
    maxTime,
    minValue: ticks[0]!,
    maxValue: ticks[ticks.length - 1]!,
  };
  const hasLatency = visiblePatterns.some((session) =>
    (patternEvents[session.id] ?? []).some((event) => event.latencyMs !== undefined),
  );
  const plotWidth = Math.max(120, width - PLOT_LEFT - (hasLatency ? 44 : 14));
  const plotHeight = Math.max(120, height - PLOT_TOP - AXIS_HEIGHT);
  const xOf = (time: number) => ((time - minTime) / span) * plotWidth;
  const yOf = (value: number) =>
    plotHeight -
    ((value - bounds.minValue) / Math.max(1e-12, bounds.maxValue - bounds.minValue)) * plotHeight;
  const rendered = visible.map((item) => ({
    ...item,
    segments: sampleSegments(item.samples, item.intervalMs).map((segment) =>
      chartPoints(segment, plotWidth, plotHeight, bounds),
    ),
  }));
  const gaps = visible.flatMap((item) => sampleGaps(item.samples, item.intervalMs, maxTime));
  const maxLatency = Math.max(
    1,
    ...visiblePatterns.flatMap((session) =>
      (patternEvents[session.id] ?? []).flatMap((event) =>
        event.latencyMs !== undefined && Number.isFinite(event.latencyMs) ? [event.latencyMs] : [],
      ),
    ),
  );
  const renderedPatterns = visiblePatterns.map((session) => {
    const events = limitPatternEvents(
      uniquePatternEvents(patternEvents[session.id] ?? []),
      plotWidth,
    );
    return {
      session,
      events,
      latencyPoints: patternLatencyPoints(events, plotWidth, plotHeight, {
        minTime,
        maxTime,
        maxLatency,
      }),
    };
  });
  const xTickCount = Math.max(2, Math.min(7, Math.floor(plotWidth / 90) + 1));
  const xTicks = Array.from(
    { length: xTickCount },
    (_value, index) => minTime + (span * index) / (xTickCount - 1),
  );

  const times = [
    ...new Set(
      visible.flatMap((item) =>
        item.samples.flatMap((sample) =>
          sample.value !== null && sample.sampledAt >= minTime ? [sample.sampledAt] : [],
        ),
      ),
    ),
  ].sort((a, b) => a - b);
  const cursor =
    cursorTime !== null && cursorTime >= minTime && cursorTime <= maxTime ? cursorTime : null;
  const readings =
    cursor === null
      ? []
      : visible.map((item) => ({
          item,
          sample: sampleAt(item.samples, cursor, item.intervalMs),
        }));
  const readout =
    cursor === null
      ? ''
      : [
          new Date(cursor).toLocaleString(activeLocale()),
          ...readings.map(
            ({ item, sample }) =>
              `${item.name} ${sample ? sample.value.toLocaleString(activeLocale()) : translate('toolsUi.noValue')}`,
          ),
        ].join(' · ');
  const cursorIndex =
    cursor === null
      ? times.length - 1
      : times.reduce(
          (best, time, index) =>
            Math.abs(time - cursor) < Math.abs(times[best]! - cursor) ? index : best,
          0,
        );

  const step = (delta: number) => {
    if (!times.length) return;
    const from = cursor === null ? times.length : cursorIndex;
    setCursorTime(times[Math.max(0, Math.min(times.length - 1, from + delta))]!);
  };
  const onKeyDown = (event: { key: string; preventDefault: () => void }) => {
    const moves: Record<string, number> = {
      ArrowLeft: -1,
      ArrowDown: -1,
      ArrowRight: 1,
      ArrowUp: 1,
      PageDown: -10,
      PageUp: 10,
      Home: -times.length,
      End: times.length,
    };
    if (event.key === 'Escape') setCursorTime(null);
    else if (moves[event.key] !== undefined) step(moves[event.key]!);
    else return;
    event.preventDefault();
  };

  const selectNearest = (event: GestureResponderEvent) => {
    if (!times.length) return;
    const x = Math.max(0, Math.min(plotWidth, event.nativeEvent.locationX - PLOT_LEFT));
    const time = minTime + (x / plotWidth) * span;
    setCursorTime(
      times.reduce((best, item) => (Math.abs(item - time) < Math.abs(best - time) ? item : best)),
    );
  };

  // The exported image carries its own title and legend.
  const legend = [
    ...visible.map((item) => ({
      key: item.id,
      name: item.name,
      color: item.color,
      dash: item.dash,
    })),
    ...visiblePatterns.map((session) => ({
      key: session.id,
      name: translate('toolsUi.traceName', { name: session.name }),
      color: session.color,
      dash: '5 3',
    })),
  ];
  const header = exporting ? 26 + legend.length * LEGEND_ROW : 0;
  const svgHeight = header + PLOT_TOP + plotHeight + AXIS_HEIGHT;

  const exportPng = () => setExporting(true);
  useImperativeHandle(ref, () => ({ exportPng }));

  // The export effect runs once per request; it reads the latest render through this ref.
  const captureRef = useRef<() => void>(() => undefined);
  captureRef.current = () => {
    const downloadName = 'performance-history.png';
    const exportWidth = Math.max(1, Math.round(width));
    const exportHeight = Math.round(svgHeight);
    const finish = (cause?: unknown) => {
      setExporting(false);
      if (cause) onExportError?.(cause);
    };

    if (Platform.OS !== 'web' || typeof document === 'undefined') {
      svgRef.current?.toDataURL?.(
        (base64) => {
          finish();
          void sharePng?.({
            fileName: downloadName,
            base64,
            mimeType: 'image/png',
            width: exportWidth,
            height: exportHeight,
          }).catch((cause) => onExportError?.(cause));
        },
        { width: exportWidth, height: exportHeight },
      );
      return;
    }
    const source = svgRef.current?.elementRef?.current;
    if (!source) return finish(new Error(translate('toolExports.chartNotReady')));
    const clone = source.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(exportWidth));
    clone.setAttribute('height', String(exportHeight));
    clone.setAttribute('font-family', 'sans-serif');
    const background = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    background.setAttribute('width', '100%');
    background.setAttribute('height', '100%');
    background.setAttribute('fill', t.surface);
    clone.insertBefore(background, clone.firstChild);
    const svgUrl = URL.createObjectURL(
      new Blob([new XMLSerializer().serializeToString(clone)], {
        type: 'image/svg+xml;charset=utf-8',
      }),
    );
    const image = new Image();
    image.onerror = () => {
      URL.revokeObjectURL(svgUrl);
      finish(new Error(translate('toolExports.chartRenderFailed')));
    };
    image.onload = () => {
      URL.revokeObjectURL(svgUrl);
      const canvas = document.createElement('canvas');
      canvas.width = exportWidth;
      canvas.height = exportHeight;
      canvas.getContext('2d')?.drawImage(image, 0, 0, exportWidth, exportHeight);
      canvas.toBlob((blob) => {
        if (!blob) return finish(new Error(translate('toolExports.chartEncodeFailed')));
        const objectUrl = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = downloadName;
        anchor.click();
        // Chromium starts blob-backed downloads asynchronously. Revoking on
        // the next tick can produce a successful zero-byte download.
        setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
        finish();
      }, 'image/png');
    };
    image.src = svgUrl;
  };
  useEffect(() => {
    if (!exporting) return;
    // One frame lets the header reach the native or DOM tree before capture.
    const timer = setTimeout(() => captureRef.current(), 60);
    return () => clearTimeout(timer);
  }, [exporting]);

  return (
    <View style={styles.root} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={[styles.heading, { color: t.text }]}>
          {heading}
        </Text>
        <Row style={styles.legend}>
          {series.map((item) => {
            const isHidden = hiddenSeriesIds.includes(item.id);
            return (
              <FocusPressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={translate(
                  isHidden ? 'toolsUi.showSeries' : 'toolsUi.hideSeries',
                  { name: item.name },
                )}
                {...a11yState({ selected: !isHidden })}
                focusColor={t.focus}
                onPress={() => onToggleSeries?.(item.id)}
                style={[
                  styles.legendItem,
                  { backgroundColor: isHidden ? t.components.disabled.background : 'transparent' },
                ]}
              >
                <LegendStroke
                  color={isHidden ? t.components.disabled.border : item.color}
                  dash={item.dash}
                />
                <Text
                  style={{
                    color: isHidden ? t.components.disabled.foreground : t.text,
                    fontSize: 12,
                  }}
                >
                  {item.name}
                </Text>
              </FocusPressable>
            );
          })}
          {patternSessions.map((session) => {
            const isHidden = hiddenPatternSessionIds.includes(session.id);
            return (
              <FocusPressable
                key={session.id}
                accessibilityRole="button"
                accessibilityLabel={translate(
                  isHidden ? 'toolsUi.showTrace' : 'toolsUi.hideTrace',
                  {
                    name: session.name,
                  },
                )}
                {...a11yState({ selected: !isHidden })}
                focusColor={t.focus}
                onPress={() => onTogglePatternSession?.(session.id)}
                style={[
                  styles.legendItem,
                  { backgroundColor: isHidden ? t.components.disabled.background : 'transparent' },
                ]}
              >
                <LegendStroke
                  color={isHidden ? t.components.disabled.border : session.color}
                  dash="5 3"
                />
                <Text
                  style={{
                    color: isHidden ? t.components.disabled.foreground : t.text,
                    fontSize: 12,
                  }}
                >
                  {translate('toolsUi.traceName', { name: session.name })}
                </Text>
              </FocusPressable>
            );
          })}
        </Row>
      </View>
      <View
        tabIndex={0}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={translate('toolsUi.chartLabel', { title: heading })}
        aria-valuemin={0}
        aria-valuemax={Math.max(0, times.length - 1)}
        aria-valuenow={Math.max(0, cursorIndex)}
        aria-valuetext={readout || translate(times.length ? 'toolsUi.gapNote' : 'toolsUi.noData')}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) =>
          step(event.nativeEvent.actionName === 'increment' ? 1 : -1)
        }
        // Time runs left to right in every locale, and the arrow keys follow it.
        {...({ onKeyDown, dir: 'ltr' } as object)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.plot, { borderColor: focused ? t.accent : 'transparent' }]}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={selectNearest}
        onResponderMove={selectNearest}
      >
        <View pointerEvents="none">
          <Svg ref={svgRef as never} width={width} height={svgHeight}>
            <Defs>
              <ClipPath id={plotClipId}>
                <Rect x={0} y={0} width={plotWidth} height={plotHeight} />
              </ClipPath>
            </Defs>
            {exporting ? (
              <>
                <SvgText x={8} y={18} fill={t.text} fontSize={13} fontWeight="bold">
                  {heading}
                </SvgText>
                {legend.map((item, index) => (
                  <G key={item.key} transform={`translate(8 ${28 + index * LEGEND_ROW})`}>
                    <Line
                      x1={0}
                      y1={4}
                      x2={22}
                      y2={4}
                      stroke={item.color}
                      strokeWidth={3}
                      strokeDasharray={item.dash}
                    />
                    <SvgText x={28} y={8} fill={t.text} fontSize={11}>
                      {item.name}
                    </SvgText>
                  </G>
                ))}
              </>
            ) : null}
            <G transform={`translate(0 ${header})`} {...({ fontFamily: 'sans-serif' } as object)}>
              {ticks.map((tick) => (
                <G key={tick}>
                  <Line
                    x1={PLOT_LEFT}
                    y1={PLOT_TOP + yOf(tick)}
                    x2={PLOT_LEFT + plotWidth}
                    y2={PLOT_TOP + yOf(tick)}
                    stroke={t.components.divider}
                  />
                  <SvgText
                    x={PLOT_LEFT - 6}
                    y={PLOT_TOP + yOf(tick) + 3}
                    textAnchor="end"
                    fill={t.textDim}
                    fontSize={11}
                  >
                    {formatCompact(tick)}
                  </SvgText>
                </G>
              ))}
              {unit ? (
                <SvgText
                  transform={`rotate(-90 10 ${PLOT_TOP + plotHeight / 2})`}
                  x={10}
                  y={PLOT_TOP + plotHeight / 2}
                  textAnchor="middle"
                  fill={t.textDim}
                  fontSize={11}
                >
                  {unit}
                </SvgText>
              ) : null}
              {xTicks.map((time, index) => (
                <G key={index}>
                  <Line
                    x1={PLOT_LEFT + xOf(time)}
                    y1={PLOT_TOP}
                    x2={PLOT_LEFT + xOf(time)}
                    y2={PLOT_TOP + plotHeight}
                    stroke={t.components.divider}
                  />
                  <SvgText
                    x={PLOT_LEFT + xOf(time)}
                    y={PLOT_TOP + plotHeight + 14}
                    textAnchor={
                      index === 0 ? 'start' : index === xTicks.length - 1 ? 'end' : 'middle'
                    }
                    fill={t.textDim}
                    fontSize={11}
                  >
                    {formatAxisTime(time, span)}
                  </SvgText>
                </G>
              ))}
              <SvgText
                x={PLOT_LEFT + plotWidth / 2}
                y={PLOT_TOP + plotHeight + 29}
                textAnchor="middle"
                fill={t.textDim}
                fontSize={11}
              >
                {`${translate('toolsUi.time')} (${new Date(maxTime).toLocaleDateString(activeLocale())})`}
              </SvgText>
              <Line
                x1={PLOT_LEFT}
                y1={PLOT_TOP}
                x2={PLOT_LEFT}
                y2={PLOT_TOP + plotHeight}
                stroke={t.border}
              />
              <Line
                x1={PLOT_LEFT}
                y1={PLOT_TOP + plotHeight}
                x2={PLOT_LEFT + plotWidth}
                y2={PLOT_TOP + plotHeight}
                stroke={t.border}
              />
              {hasLatency ? (
                <>
                  <Line
                    x1={PLOT_LEFT + plotWidth}
                    y1={PLOT_TOP}
                    x2={PLOT_LEFT + plotWidth}
                    y2={PLOT_TOP + plotHeight}
                    stroke={t.border}
                  />
                  <SvgText x={PLOT_LEFT + plotWidth + 4} y={14} fill={t.textDim} fontSize={9}>
                    {formatCompact(maxLatency)}ms
                  </SvgText>
                  <SvgText
                    x={PLOT_LEFT + plotWidth + 4}
                    y={PLOT_TOP + plotHeight}
                    fill={t.textDim}
                    fontSize={9}
                  >
                    0ms
                  </SvgText>
                </>
              ) : null}
              <G transform={`translate(${PLOT_LEFT} ${PLOT_TOP})`} clipPath={`url(#${plotClipId})`}>
                {hasData
                  ? gaps.map((gap, index) => (
                      <Rect
                        key={`gap-${index}`}
                        x={xOf(gap.from)}
                        y={0}
                        width={Math.max(0, xOf(gap.to) - xOf(gap.from))}
                        height={plotHeight}
                        fill={t.textDim}
                        fillOpacity={0.1}
                      />
                    ))
                  : null}
                {rendered.flatMap((item) =>
                  item.segments.map((points, index) =>
                    points.length === 1 ? (
                      <Circle
                        key={`${item.id}-${index}`}
                        cx={points[0]!.x}
                        cy={points[0]!.y}
                        r={2}
                        fill={item.color}
                      />
                    ) : (
                      <Polyline
                        key={`${item.id}-${index}`}
                        points={polylinePoints(points)}
                        fill="none"
                        stroke={item.color}
                        strokeWidth={2}
                        strokeDasharray={item.dash}
                      />
                    ),
                  ),
                )}
                {renderedPatterns.map(({ session, latencyPoints }) => (
                  <Polyline
                    key={`${session.id}-latency`}
                    points={polylinePoints(latencyPoints)}
                    fill="none"
                    stroke={session.color}
                    strokeDasharray="5 3"
                    strokeWidth={2}
                  />
                ))}
              </G>
              {renderedPatterns.flatMap(({ session, events }) =>
                events.map((event) => {
                  const x = patternMarkerX(event, plotWidth, bounds);
                  if (x < 0 || x > plotWidth) return null;
                  return (
                    <Line
                      key={`${session.id}-${event.id}`}
                      x1={PLOT_LEFT + x}
                      y1={PLOT_TOP}
                      x2={PLOT_LEFT + x}
                      y2={PLOT_TOP + plotHeight}
                      stroke={session.color}
                      strokeOpacity={0.7}
                      strokeDasharray="2 4"
                    />
                  );
                }),
              )}
              {cursor !== null && !exporting ? (
                <>
                  <Line
                    x1={PLOT_LEFT + xOf(cursor)}
                    y1={PLOT_TOP}
                    x2={PLOT_LEFT + xOf(cursor)}
                    y2={PLOT_TOP + plotHeight}
                    stroke={t.textDim}
                    strokeDasharray="3 3"
                  />
                  {readings.map(({ item, sample }) =>
                    sample ? (
                      <Circle
                        key={item.id}
                        cx={PLOT_LEFT + xOf(sample.sampledAt)}
                        cy={PLOT_TOP + yOf(sample.value)}
                        r={4}
                        fill={item.color}
                      />
                    ) : null,
                  )}
                </>
              ) : null}
            </G>
          </Svg>
        </View>
      </View>
      <View accessibilityLiveRegion="polite" style={styles.readout}>
        <Mono size={11}>
          {readout ||
            (!hasData
              ? translate('toolsUi.noData')
              : gaps.length
                ? translate('toolsUi.gapNote')
                : ' ')}
        </Mono>
      </View>
    </View>
  );
}

function LegendStroke({ color, dash }: { color: string; dash?: string }) {
  return (
    <Svg width={22} height={8}>
      <Line x1={0} y1={4} x2={22} y2={4} stroke={color} strokeWidth={3} strokeDasharray={dash} />
    </Svg>
  );
}

export function ToolSparkline({
  samples,
  color,
  intervalMs,
}: {
  samples: PollSample[];
  color: string;
  intervalMs?: number;
}) {
  const translate = useTranslate();
  const points = chartPoints(samples.slice(-80), 210, 44);
  const bySample = new Map(points.map((point) => [point.sample.id, point]));
  const segments =
    intervalMs === undefined
      ? [points]
      : sampleSegments(samples.slice(-80), intervalMs).map((segment) =>
          segment.map((sample) => bySample.get(sample.id)!),
        );
  return (
    <Svg
      width="100%"
      height={48}
      viewBox="0 0 210 48"
      accessibilityLabel={translate('toolExports.recentWatchValues')}
    >
      {segments.map((segment, index) => (
        <Polyline
          key={index}
          points={polylinePoints(segment)}
          fill="none"
          stroke={color}
          strokeWidth={2}
        />
      ))}
    </Svg>
  );
}

function limitPatternEvents(events: PatternTraceEvent[], width: number): PatternTraceEvent[] {
  if (events.length <= 2_000) return events;
  const stride = Math.ceil(events.length / Math.max(1, width * 4));
  return events.filter((_event, index) => index % stride === 0);
}

function uniquePatternEvents(events: PatternTraceEvent[]): PatternTraceEvent[] {
  const unique = new Map<string, PatternTraceEvent>();
  for (const event of events) unique.set(`${event.hitIndex}:${event.hitAt}`, event);
  return [...unique.values()];
}

const styles = StyleSheet.create({
  root: { gap: 5, minWidth: 0 },
  plot: { borderWidth: 2, borderRadius: 6, marginHorizontal: -2 },
  readout: { minHeight: 18 },
  head: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heading: { fontSize: 16, fontWeight: '600' },
  legend: { flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 3 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
