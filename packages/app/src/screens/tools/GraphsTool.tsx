import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import type {
  PatternTraceSession,
  PollChart,
  PollSample,
  PollSeries,
} from '@mibbeacon/core/client';
import {
  a11yState,
  Button,
  Card,
  Chip,
  Field,
  Label,
  Mono,
  Pill,
  Row,
  SectionTitle,
  SegmentedControl,
  Text,
  useTheme,
} from '@mibbeacon/ui';
import {
  SERIES_DASHES,
  ToolLineChart,
  type ChartPngExport,
  type ToolChartSeries,
  type ToolLineChartHandle,
} from '../../components/ToolLineChart';
import { useTranslate, type Translate } from '../../i18n/context';
import { activeLocale } from '../../i18n/runtime';
import type { PatternPersistentCollectionsController } from '../../pattern-persistent-collections';
import { shareText } from '../../share-text';
import { GRAPH_RANGE_LABELS, GRAPH_RANGES, useAppStore, type GraphRange } from '../../store';
import { formatCompact, seriesQuantity } from '../../tool-chart';
import type { ToolsPersistentCollectionsController } from '../../tools-persistent-collections';
import { errorMessage, styles, toggle, ToolTargetSelector, type ToolContext } from './shared';

const MODES = ['raw', 'delta', 'rate-per-sec'] as const;
/** Content width from which the series panel sits beside the chart. */
const SIDE_BY_SIDE_WIDTH = 900;

export function seriesUnit(series: Pick<PollSeries, 'oid' | 'mode'>, translate: Translate): string {
  const quantity = seriesQuantity(series.oid);
  const unit = translate(
    quantity === 'bytes'
      ? 'toolsUi.unitBytes'
      : quantity === 'errors'
        ? 'toolsUi.unitErrors'
        : 'toolsUi.unitValue',
  );
  if (series.mode === 'raw') return unit;
  return translate(series.mode === 'delta' ? 'toolsUi.perSample' : 'toolsUi.perSecond', { unit });
}

export function useGraphsTool(
  { engine, ownsEngine, report }: ToolContext,
  {
    persistent,
    patterns,
    series,
    charts,
    patternSessions,
    selected,
    setSelected,
    refresh,
  }: {
    persistent: ToolsPersistentCollectionsController;
    patterns: PatternPersistentCollectionsController;
    series: PollSeries[];
    charts: PollChart[];
    patternSessions: PatternTraceSession[];
    selected: string[];
    setSelected: (update: (current: string[]) => string[]) => void;
    refresh: () => Promise<void>;
  },
) {
  const translate = useTranslate();
  const patternTraceColor = useAppStore((state) => state.patternTraceColor);
  const range = useAppStore((state) => state.graphRange);
  const setRange = useAppStore((state) => state.setGraphRange);
  const [seriesName, setSeriesName] = useState(translate('toolScreens.newSeries'));
  const [seriesAgent, setSeriesAgent] = useState('');
  const [seriesOid, setSeriesOid] = useState('1.3.6.1.2.1.1.3.0');
  const [interval, setIntervalText] = useState('5000');
  const [mode, setMode] = useState<PollSeries['mode']>('raw');
  const [addOpen, setAddOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [hiddenSeries, setHiddenSeries] = useState<string[]>([]);
  const [hiddenPatternSessionIds, setHiddenPatternSessionIds] = useState<string[]>([]);
  const [activeChartId, setActiveChartId] = useState<string | null>(null);
  const [chartName, setChartName] = useState('');
  const [sampling, setSampling] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [patternMode, setPatternMode] = useState<'active' | 'passive'>('active');
  const [patternName, setPatternName] = useState(translate('toolScreens.patternTrace'));
  const [patternCadence, setPatternCadence] = useState('500');
  const [patternDuration, setPatternDuration] = useState('60000');
  const [patternStart, setPatternStart] = useState(() =>
    new Date(Date.now() - 60_000).toISOString(),
  );
  const [patternEnd, setPatternEnd] = useState(() => new Date().toISOString());
  const chartRef = useRef<ToolLineChartHandle>(null);

  const plotted = selected.flatMap((id) => series.find((item) => item.id === id) ?? []);
  const patternHandle =
    patternSessions.find((session) => session.status === 'running')?.operationHandleId ?? null;
  const reportExport = useCallback(
    (cause: unknown) =>
      report(new Error(translate('toolsUi.exportFailed', { message: errorMessage(cause) }))),
    [report, translate],
  );

  const startPattern = async () => {
    if (!ownsEngine()) return;
    if (!selected.length || patternHandle) return;
    try {
      if (patternMode === 'active') {
        await patterns.start(
          {
            name: patternName,
            seriesIds: selected,
            cadenceMs: Number(patternCadence),
            durationMs: Number(patternDuration),
            color: patternTraceColor,
            chartId: activeChartId ?? undefined,
          },
          ownsEngine,
        );
      } else {
        await patterns.annotate(
          {
            name: patternName,
            seriesIds: selected,
            cadenceMs: Number(patternCadence),
            startAt: Date.parse(patternStart),
            endAt: Date.parse(patternEnd),
            color: patternTraceColor,
            chartId: activeChartId ?? undefined,
          },
          ownsEngine,
        );
      }
    } catch (caught) {
      if (ownsEngine()) report(caught);
    }
  };

  const sampleNow = async () => {
    const running = plotted.filter((item) => !item.paused);
    if (!running.length) {
      setNotice(translate('toolsUi.samplePaused'));
      return;
    }
    setSampling(true);
    setNotice(null);
    try {
      await engine.tools.polls.sampleNow(running.map((item) => item.id));
      await refresh();
      if (!ownsEngine()) return;
      const failed = persistent
        .snapshot()
        .polls.filter((item) => selected.includes(item.id) && item.errorCount > 0).length;
      setNotice(
        failed
          ? translate('toolsUi.sampleFailed', { count: failed, total: running.length })
          : translate('toolsUi.sampled', { count: running.length }),
      );
    } finally {
      if (ownsEngine()) setSampling(false);
    }
  };

  const allPaused = plotted.length > 0 && plotted.every((item) => item.paused);
  const togglePause = () =>
    Promise.all(
      plotted
        .filter((item) => item.paused === allPaused)
        .map((item) => persistent.updatePoll(item.id, { paused: !allPaused }, ownsEngine)),
    ).then(() => undefined);

  const createSeries = () =>
    void persistent
      .createPoll(
        {
          name: seriesName,
          agentId: seriesAgent,
          oid: seriesOid,
          intervalMs: Number(interval),
          mode,
        },
        ownsEngine,
      )
      .then(() => {
        if (!ownsEngine()) return;
        const created = persistent
          .snapshot()
          .polls.filter((item) => !series.some((known) => known.id === item.id));
        setSelected((current) => [...current, ...created.map((item) => item.id)].slice(-8));
        setAddOpen(false);
      })
      .catch(report);

  const openChart = (chart: PollChart) => {
    setActiveChartId(chart.id);
    setChartName(chart.name);
    setSelected(() => chart.seriesIds.filter((id) => series.some((item) => item.id === id)));
    setHiddenSeries(chart.hiddenSeriesIds ?? []);
    setHiddenPatternSessionIds(chart.hiddenPatternSessionIds ?? []);
  };
  const activeChart = charts.find((chart) => chart.id === activeChartId);
  const saveChart = async (asNew: boolean) => {
    const target = asNew ? undefined : activeChart;
    let name =
      chartName.trim() ||
      target?.name ||
      translate('toolScreens.chartDefaultName', {
        time: new Date().toLocaleTimeString(activeLocale()),
      });
    if (asNew && charts.some((chart) => chart.name === name)) name = `${name} (2)`;
    const known = new Set(charts.map((chart) => chart.id));
    await persistent.saveChart(
      {
        id: target?.id,
        name,
        seriesIds: selected,
        hiddenSeriesIds: hiddenSeries.filter((id) => selected.includes(id)),
        hiddenPatternSessionIds,
      },
      ownsEngine,
    );
    if (!ownsEngine()) return;
    const id = target?.id ?? persistent.snapshot().charts.find((chart) => !known.has(chart.id))?.id;
    setActiveChartId(id ?? null);
    setChartName(name);
  };
  const deleteChart = async () => {
    if (!activeChart) return;
    await persistent.removeChart(activeChart.id, ownsEngine);
    if (!ownsEngine()) return;
    setActiveChartId(null);
    setChartName('');
  };

  const exportCsv = async (items: PollSeries[]) => {
    try {
      for (const item of items) {
        const text = await engine.tools.polls.exportCsv(item.id);
        if (!ownsEngine()) return;
        await shareText(text, `${item.name}.csv`);
      }
    } catch (caught) {
      if (ownsEngine()) reportExport(caught);
    }
  };
  const exportPng = () => chartRef.current?.exportPng();
  const cycleRange = () => {
    const keys = Object.keys(GRAPH_RANGES) as GraphRange[];
    setRange(keys[(keys.indexOf(range) + 1) % keys.length]!);
  };

  // Deleted series leave the selection, or they would block chart saving and tracing.
  const seriesKey = series.map((item) => item.id).join('|');
  const ready = persistent.snapshot().readiness.phase === 'ready';
  useEffect(() => {
    if (!ready) return;
    const known = new Set(seriesKey.split('|'));
    const keep = (current: string[]) =>
      current.every((id) => known.has(id)) ? current : current.filter((id) => known.has(id));
    setSelected(keep);
    setHiddenSeries(keep);
  }, [ready, seriesKey, setSelected]);

  return {
    seriesName,
    setSeriesName,
    seriesAgent,
    setSeriesAgent,
    seriesOid,
    setSeriesOid,
    interval,
    setIntervalText,
    mode,
    setMode,
    createSeries,
    addOpen,
    setAddOpen,
    exportOpen,
    setExportOpen,
    range,
    setRange,
    cycleRange,
    plotted,
    allPaused,
    togglePause,
    sampling,
    sampleNow,
    notice,
    hiddenSeries,
    setHiddenSeries,
    hiddenPatternSessionIds,
    setHiddenPatternSessionIds,
    activeChartId,
    activeChart,
    chartName,
    setChartName,
    openChart,
    saveChart,
    deleteChart,
    exportCsv,
    exportPng,
    reportExport,
    chartRef,
    patternTraceColor,
    patternMode,
    setPatternMode,
    patternName,
    setPatternName,
    patternCadence,
    setPatternCadence,
    patternDuration,
    setPatternDuration,
    patternStart,
    setPatternStart,
    patternEnd,
    setPatternEnd,
    startPattern,
  };
}

export type GraphsToolState = ReturnType<typeof useGraphsTool>;

export function GraphsTool({
  tool,
  context,
  persistent,
  persistentBlocked,
  patterns,
  series,
  charts,
  selected,
  onToggleSelected,
  samples,
  shareChartPng,
  onAddTarget,
  commands,
  tracer,
}: {
  tool: GraphsToolState;
  context: ToolContext;
  persistent: ToolsPersistentCollectionsController;
  persistentBlocked: boolean;
  patterns: PatternPersistentCollectionsController;
  series: PollSeries[];
  charts: PollChart[];
  selected: string[];
  onToggleSelected: (seriesId: string) => void;
  samples: Record<string, PollSample[]>;
  shareChartPng?: (capture: ChartPngExport) => Promise<void>;
  onAddTarget: () => void;
  /** Runs a registered command, with its confirmation and availability checks. */
  commands: (id: `tools:${string}`) => void;
  tracer: ReactNode;
}) {
  const t = useTheme();
  const translate = useTranslate();
  const window = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const sideBySide = width >= SIDE_BY_SIDE_WIDTH;
  const patternSnapshot = patterns.snapshot();
  const chartPatterns = patternSnapshot.sessions.filter((session) =>
    session.seriesIds.some((id) => selected.includes(id)),
  );
  const rangeMs = GRAPH_RANGES[tool.range];
  const chartSeries: (ToolChartSeries & { unit: string })[] = tool.plotted.map((item, index) => ({
    id: item.id,
    name: item.name,
    color: t.chart.series[index % t.chart.series.length]!,
    dash: SERIES_DASHES[index % SERIES_DASHES.length],
    intervalMs: item.intervalMs,
    unit: seriesUnit(item, translate),
    samples: samples[item.id] ?? [],
  }));
  const units = [...new Set(chartSeries.map((item) => item.unit))];
  const unit = units.length > 1 ? translate('toolsUi.mixedUnits') : units[0];
  // Leave room for the navigation, tabs and toolbar so the whole chart is on screen.
  const chartHeight = Math.max(
    190,
    Math.min(460, window.height - (window.width < 600 ? 570 : 440)),
  );

  const addPanel = tool.addOpen ? (
    <View style={local.column}>
      <ToolTargetSelector
        agents={context.agents}
        description={translate('toolScreens.graphsNeedAgent')}
        emptyTitle={translate('toolScreens.startGraph')}
        onAddTarget={onAddTarget}
        onToggle={tool.setSeriesAgent}
        selected={[tool.seriesAgent]}
        title={translate('toolScreens.stepWhere')}
      />
      <Card>
        <SectionTitle>{translate('toolScreens.stepSeries')}</SectionTitle>
        {tool.seriesAgent ? (
          <>
            <Row style={styles.wrap}>
              <Field
                label={translate('toolScreens.name')}
                value={tool.seriesName}
                onChangeText={tool.setSeriesName}
              />
              <Field
                label={translate('toolScreens.numericOid')}
                value={tool.seriesOid}
                onChangeText={tool.setSeriesOid}
              />
              <Field
                label={translate('toolScreens.intervalMs')}
                value={tool.interval}
                onChangeText={tool.setIntervalText}
                keyboardType="numeric"
              />
            </Row>
            <SegmentedControl
              label={translate('toolScreens.sampleMode')}
              options={MODES.map((value) => ({
                value,
                label: translate(`toolScreens.sampleMode_${value}`),
              }))}
              value={tool.mode}
              onChange={tool.setMode}
            />
            <Button
              title={translate('toolScreens.createSeries')}
              disabled={persistentBlocked}
              onPress={tool.createSeries}
            />
          </>
        ) : (
          <Label tone="dim">{translate('toolScreens.choosePollTarget')}</Label>
        )}
      </Card>
    </View>
  ) : null;

  const toolbar = (
    <View style={local.column}>
      <Row style={local.toolbar}>
        <Button
          title={translate(tool.addOpen ? 'toolsUi.closeAddSeries' : 'toolsUi.addSeries')}
          small
          onPress={() => commands('tools:add-series')}
        />
        <Button
          title={translate(tool.allPaused ? 'toolsUi.resume' : 'toolsUi.pause')}
          small
          variant="ghost"
          disabled={!tool.plotted.length || persistentBlocked}
          onPress={() => commands('tools:toggle-pause')}
        />
        <Button
          title={translate('toolsUi.sampleNow')}
          small
          variant="ghost"
          loading={tool.sampling}
          loadingTitle={translate('toolsUi.sampleNow')}
          disabled={!tool.plotted.length}
          onPress={() => commands('tools:sample-now')}
        />
        <Button
          title={translate('toolsUi.export')}
          small
          variant="ghost"
          disabled={!tool.plotted.length}
          onPress={() => tool.setExportOpen(!tool.exportOpen)}
        />
        <View style={local.ranges}>
          <SegmentedControl
            label={translate('toolsUi.timeRange')}
            options={(Object.keys(GRAPH_RANGES) as GraphRange[]).map((value) => ({
              value,
              label: translate(GRAPH_RANGE_LABELS[value]),
            }))}
            value={tool.range}
            onChange={tool.setRange}
          />
        </View>
      </Row>
      {tool.exportOpen && tool.plotted.length ? (
        <Row style={styles.wrap}>
          <Button
            title={translate('toolsUi.exportPng')}
            small
            variant="ghost"
            onPress={() => commands('tools:export-chart-png')}
          />
          {tool.plotted.map((item) => (
            <Button
              key={item.id}
              title={translate('toolsUi.exportCsv', { name: item.name })}
              small
              variant="ghost"
              onPress={() => void tool.exportCsv([item])}
            />
          ))}
        </Row>
      ) : null}
      {tool.notice ? (
        <View accessibilityLiveRegion="polite">
          <Label size={11}>{tool.notice}</Label>
        </View>
      ) : null}
    </View>
  );

  const chartCard = (
    <Card>
      {chartSeries.length ? (
        <ToolLineChart
          ref={tool.chartRef}
          series={chartSeries}
          unit={unit}
          rangeMs={rangeMs}
          height={chartHeight}
          hiddenSeriesIds={tool.hiddenSeries}
          onToggleSeries={(id) => tool.setHiddenSeries((current) => toggle(current, id))}
          patternSessions={chartPatterns}
          patternEvents={patternSnapshot.events}
          hiddenPatternSessionIds={tool.hiddenPatternSessionIds}
          onTogglePatternSession={(id) =>
            tool.setHiddenPatternSessionIds((current) => toggle(current, id))
          }
          sharePng={shareChartPng}
          onExportError={tool.reportExport}
        />
      ) : (
        <View
          style={[local.empty, { minHeight: Math.min(chartHeight, 240), borderColor: t.border }]}
        >
          <SectionTitle>{translate('toolsUi.chartTitle')}</SectionTitle>
          <Label tone="dim">{translate('toolsUi.noSeries')}</Label>
          <Button
            title={translate('toolsUi.addSeries')}
            small
            onPress={() => tool.setAddOpen(true)}
          />
        </View>
      )}
    </Card>
  );

  const panel = (
    <View style={[local.column, sideBySide ? local.side : null]}>
      {series.length ? (
        <SeriesTable
          tool={tool}
          context={context}
          persistent={persistent}
          persistentBlocked={persistentBlocked}
          series={series}
          selected={selected}
          onToggleSelected={onToggleSelected}
          samples={samples}
          rangeMs={rangeMs}
          colors={chartSeries}
        />
      ) : null}
      <Disclosure title={translate('toolsUi.savedCharts')} initiallyOpen={false}>
        <Row style={styles.wrap}>
          {charts.map((chart) => (
            <Chip
              key={chart.id}
              label={chart.name}
              active={chart.id === tool.activeChartId}
              onPress={() => tool.openChart(chart)}
            />
          ))}
        </Row>
        <Field
          label={translate('toolsUi.chartName')}
          value={tool.chartName}
          onChangeText={tool.setChartName}
        />
        <Row style={styles.wrap}>
          {tool.activeChart ? (
            <Button
              title={translate('toolsUi.saveChart')}
              small
              disabled={!selected.length || persistentBlocked}
              onPress={() => commands('tools:save-chart')}
            />
          ) : null}
          <Button
            title={translate('toolsUi.saveChartAs')}
            small
            variant="ghost"
            disabled={!selected.length || persistentBlocked}
            onPress={() => commands('tools:save-chart-as')}
          />
          {tool.activeChart ? (
            <Button
              title={translate('toolsUi.deleteChart')}
              small
              variant="ghost"
              disabled={persistentBlocked}
              onPress={() => commands('tools:delete-chart')}
            />
          ) : null}
        </Row>
      </Disclosure>
      {chartSeries.length ? (
        <Disclosure
          title={translate('toolsUi.recentSamples')}
          initiallyOpen={window.height >= 1000}
        >
          <RecentSamples series={chartSeries} />
        </Disclosure>
      ) : null}
      {tracer}
    </View>
  );

  return (
    <View style={local.column} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {toolbar}
      {sideBySide ? (
        <View style={local.split}>
          <View style={local.main}>{chartCard}</View>
          <View style={[local.column, local.side]}>
            {addPanel}
            {panel}
          </View>
        </View>
      ) : (
        <>
          {addPanel}
          {chartCard}
          {panel}
        </>
      )}
    </View>
  );
}

export function Disclosure({
  title,
  initiallyOpen,
  forceOpen = false,
  badge,
  children,
}: {
  title: string;
  initiallyOpen: boolean;
  forceOpen?: boolean;
  badge?: ReactNode;
  children: ReactNode;
}) {
  const t = useTheme();
  const [openState, setOpen] = useState(initiallyOpen);
  const open = openState || forceOpen;
  return (
    <Card>
      <Pressable
        accessibilityRole="button"
        {...a11yState({ expanded: open })}
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        style={[local.disclosure, { minHeight: t.density.controlMinHeight }]}
      >
        <Text style={{ color: t.text, fontWeight: '800', flex: 1 }}>
          {open ? '▾' : '▸'} {title}
        </Text>
        {badge}
      </Pressable>
      {open ? children : null}
    </Card>
  );
}

function SeriesTable({
  tool,
  context,
  persistent,
  persistentBlocked,
  series,
  selected,
  onToggleSelected,
  samples,
  rangeMs,
  colors,
}: {
  tool: GraphsToolState;
  context: ToolContext;
  persistent: ToolsPersistentCollectionsController;
  persistentBlocked: boolean;
  series: PollSeries[];
  selected: string[];
  onToggleSelected: (seriesId: string) => void;
  samples: Record<string, PollSample[]>;
  rangeMs: number | null;
  colors: ToolChartSeries[];
}) {
  const t = useTheme();
  const translate = useTranslate();
  const { ownsEngine, report, agents } = context;
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [width, setWidth] = useState(0);
  const columns = width >= 360;
  const since = rangeMs === null ? 0 : Date.now() - rangeMs;
  const headings = ['toolsUi.current', 'toolsUi.min', 'toolsUi.max', 'toolsUi.average'] as const;
  return (
    <Card>
      <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        <SectionTitle>{translate('toolsUi.seriesHeading', { count: series.length })}</SectionTitle>
        {columns ? (
          <View style={[local.tableRow, { borderBottomColor: t.border }]}>
            <View style={local.nameCell}>
              <Label size={11}>{translate('toolsUi.name')}</Label>
            </View>
            {headings.map((key) => (
              <View key={key} style={local.valueCell}>
                <Label size={11}>{translate(key)}</Label>
              </View>
            ))}
            <View style={local.menuCell} />
          </View>
        ) : null}
        {series.map((item) => {
          const plotted = selected.includes(item.id);
          const style = colors.find((entry) => entry.id === item.id);
          const values = (samples[item.id] ?? []).flatMap((sample) =>
            plotted && sample.value !== null && sample.sampledAt >= since ? [sample.value] : [],
          );
          const stats = values.length
            ? [
                values.at(-1)!,
                values.reduce((a, b) => Math.min(a, b)),
                values.reduce((a, b) => Math.max(a, b)),
                values.reduce((a, b) => a + b, 0) / values.length,
              ].map((value) => (Math.abs(value) >= 1e4 ? formatCompact(value) : format(value)))
            : ['—', '—', '—', '—'];
          const state = item.paused ? 'paused' : item.errorCount >= 3 ? 'degraded' : 'active';
          const status =
            persistent.statusFor(`poll:update:${item.id}`) ??
            persistent.statusFor(`poll:remove:${item.id}`);
          const menuOpen = menuFor === item.id;
          return (
            <View key={item.id} style={[local.seriesBlock, { borderBottomColor: t.border }]}>
              <View style={local.tableRow}>
                <Pressable
                  accessibilityRole="checkbox"
                  {...a11yState({ checked: plotted }, 'checkbox')}
                  aria-checked={plotted}
                  accessibilityLabel={translate('toolsUi.plotSeries', { name: item.name })}
                  onPress={() => onToggleSelected(item.id)}
                  style={[local.nameCell, local.plot, { minHeight: t.density.controlMinHeight }]}
                >
                  <View
                    style={[
                      local.swatch,
                      { borderColor: t.textDim, backgroundColor: style?.color ?? 'transparent' },
                    ]}
                  />
                  <View style={local.nameText}>
                    <Text style={{ color: t.text, fontWeight: '700', fontSize: 12 }}>
                      {item.name}
                    </Text>
                    {state === 'active' ? null : (
                      <Label size={10}>{translate(`toolsUi.${state}`)}</Label>
                    )}
                  </View>
                </Pressable>
                {(columns ? stats : stats.slice(0, 1)).map((value, index) => (
                  <View key={index} style={local.valueCell}>
                    <Mono size={11}>{value}</Mono>
                  </View>
                ))}
                <Pressable
                  accessibilityRole="button"
                  {...a11yState({ expanded: menuOpen })}
                  aria-expanded={menuOpen}
                  accessibilityLabel={translate('toolsUi.seriesActions', { name: item.name })}
                  onPress={() => setMenuFor(menuOpen ? null : item.id)}
                  style={[local.menuCell, { minHeight: t.density.controlMinHeight }]}
                >
                  <Text style={{ color: t.text, fontWeight: '900' }}>⋯</Text>
                </Pressable>
              </View>
              {!columns && plotted ? (
                <Label tone="dim" size={10}>
                  {headings
                    .slice(1)
                    .map((key, index) => `${translate(key)} ${stats[index + 1]}`)
                    .join(' · ')}
                </Label>
              ) : null}
              {item.lastError ? (
                <Label tone="error" size={10}>
                  {item.lastError}
                </Label>
              ) : null}
              {status ? (
                <Label tone="dim" size={10}>
                  {status}
                </Label>
              ) : null}
              {menuOpen ? (
                <View style={local.column}>
                  <Row style={styles.between}>
                    <View style={local.nameText}>
                      <Mono dim size={10}>
                        {agents.find((agent) => agent.id === item.agentId)?.name} · {item.oid} ·{' '}
                        {item.mode} · {item.intervalMs} ms
                      </Mono>
                    </View>
                    <Pill
                      text={translate(`toolsUi.${state}`)}
                      color={state === 'degraded' ? t.error : state === 'paused' ? t.textDim : t.ok}
                    />
                  </Row>
                  <SegmentedControl
                    label={translate('toolScreens.sampleMode')}
                    options={MODES.map((value) => ({
                value,
                label: translate(`toolScreens.sampleMode_${value}`),
              }))}
                    value={item.mode}
                    disabled={persistentBlocked}
                    onChange={(value) =>
                      void persistent.updatePoll(item.id, { mode: value }, ownsEngine).catch(report)
                    }
                  />
                  <Row style={styles.wrap}>
                    <Button
                      title={translate(item.paused ? 'toolsUi.resume' : 'toolsUi.pause')}
                      small
                      variant="ghost"
                      disabled={persistentBlocked}
                      onPress={() =>
                        void persistent
                          .updatePoll(item.id, { paused: !item.paused }, ownsEngine)
                          .catch(report)
                      }
                    />
                    <Button
                      title="CSV"
                      small
                      variant="ghost"
                      onPress={() => void tool.exportCsv([item])}
                    />
                    <Button
                      title={translate('toolsUi.delete')}
                      small
                      variant="danger"
                      disabled={persistentBlocked}
                      onPress={() => void persistent.removePoll(item.id, ownsEngine).catch(report)}
                    />
                  </Row>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </Card>
  );
}

const format = (value: number) =>
  value.toLocaleString(activeLocale(), { maximumFractionDigits: 2 });

/** The chart values as a table, newest first. */
function RecentSamples({ series }: { series: (ToolChartSeries & { unit: string })[] }) {
  const t = useTheme();
  const translate = useTranslate();
  const times = [
    ...new Set(series.flatMap((item) => item.samples.slice(-8).map((sample) => sample.sampledAt))),
  ]
    .sort((a, b) => b - a)
    .slice(0, 8);
  return (
    <View>
      <View style={[local.tableRow, { borderBottomColor: t.border }]}>
        <View style={local.nameCell}>
          <Label size={11}>{translate('toolsUi.time')}</Label>
        </View>
        {series.map((item) => (
          <View key={item.id} style={local.valueCell}>
            <Label size={11}>
              {item.name} ({item.unit})
            </Label>
          </View>
        ))}
      </View>
      {times.map((time) => (
        <View key={time} style={[local.tableRow, { borderBottomColor: t.border }]}>
          <View style={local.nameCell}>
            <Mono size={11}>{new Date(time).toLocaleTimeString(activeLocale())}</Mono>
          </View>
          {series.map((item) => {
            const value = item.samples.find((sample) => sample.sampledAt === time)?.value;
            return (
              <View key={item.id} style={local.valueCell}>
                <Mono size={11}>{value === null || value === undefined ? '—' : format(value)}</Mono>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const local = StyleSheet.create({
  column: { gap: 8, minWidth: 0 },
  split: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  main: { flex: 1, minWidth: 0 },
  side: { width: 430, flexShrink: 0 },
  toolbar: { flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  ranges: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginStart: 'auto' },
  empty: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 8,
    padding: 16,
    gap: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disclosure: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 2,
  },
  seriesBlock: { borderBottomWidth: StyleSheet.hairlineWidth, paddingBottom: 4, gap: 3 },
  nameCell: { flex: 1.6, minWidth: 0 },
  nameText: { flex: 1, minWidth: 0 },
  plot: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  swatch: { width: 14, height: 14, borderRadius: 3, borderWidth: 1 },
  valueCell: { flex: 1, minWidth: 0, alignItems: 'flex-end' },
  menuCell: { width: 36, alignItems: 'center', justifyContent: 'center' },
});
