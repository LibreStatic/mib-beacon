import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type {
  PatternTraceSession,
  PollChart,
  PollSample,
  PollSeries,
} from '@mibbeacon/core/client';
import {
  FocusPressable,
  a11yState,
  Button,
  DataTable,
  EmptyState,
  Field,
  Label,
  ListRow,
  Menu,
  Mono,
  Row,
  Section,
  SegmentedControl,
  StatusPill,
  Text,
  Toolbar,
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
import { useResponsiveLayout } from '../../responsive-context';
import { activeLocale } from '../../i18n/runtime';
import type { PatternPersistentCollectionsController } from '../../pattern-persistent-collections';
import { shareText } from '../../share-text';
import { GRAPH_RANGE_LABELS, GRAPH_RANGES, useAppStore, type GraphRange } from '../../store';
import { formatCompact, seriesQuantity } from '../../tool-chart';
import type { ToolsPersistentCollectionsController } from '../../tools-persistent-collections';
import {
  errorMessage,
  styles,
  Surface,
  toggle,
  ToolTargetSelector,
  type ToolContext,
} from './shared';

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
  // The width of the page, which is less than the window beside the tool list or the console.
  const window = useResponsiveLayout();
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
    Math.min(540, window.height - (window.width < 600 ? 560 : 340)),
  );

  const addPanel = tool.addOpen ? (
    <Surface>
      <ToolTargetSelector
        agents={context.agents}
        description={translate('toolScreens.graphsNeedAgent')}
        emptyTitle={translate('toolScreens.startGraph')}
        onAddTarget={onAddTarget}
        selects={[
          {
            label: translate('toolsUi.target'),
            value: tool.seriesAgent,
            onChange: tool.setSeriesAgent,
          },
        ]}
        title={translate('toolScreens.stepWhere')}
      />
      <Text accessibilityRole="header" style={[styles.heading, { color: t.text }]}>
        {translate('toolScreens.stepSeries')}
      </Text>
      {tool.seriesAgent ? (
        <>
          <Row style={styles.fields}>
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
          <Row style={styles.wrap}>
            <Button
              title={translate('toolScreens.createSeries')}
              disabled={persistentBlocked}
              onPress={tool.createSeries}
            />
          </Row>
        </>
      ) : (
        <Label tone="dim">{translate('toolScreens.choosePollTarget')}</Label>
      )}
    </Surface>
  ) : null;

  const phone = window.width < 600;
  // The three actions stay on one line on the narrowest phones without their icons.
  const tiny = window.width < 390;
  const addSeries = (
    <Button
      icon={tool.addOpen ? 'close' : 'add'}
      title={translate(tool.addOpen ? 'toolsUi.closeAddSeries' : 'toolsUi.addSeries')}
      variant={tool.addOpen ? 'quiet' : 'primary'}
      onPress={() => commands('tools:add-series')}
    />
  );
  const timeRange = (
    <View style={phone ? local.rangePhone : local.range}>
      <Label size={12}>{translate('toolsUi.timeRange')}</Label>
      <SegmentedControl
        stretch={phone}
        label={translate('toolsUi.timeRange')}
        options={(Object.keys(GRAPH_RANGES) as GraphRange[]).map((value) => ({
          value,
          label: translate(GRAPH_RANGE_LABELS[value]),
        }))}
        value={tool.range}
        onChange={tool.setRange}
      />
    </View>
  );

  const toolbar = (
    <View style={local.column}>
      {phone ? addSeries : null}
      <Toolbar end={phone ? undefined : timeRange}>
        {phone ? null : addSeries}
        <View style={phone ? local.grow : null}>
          <Button
            icon={tiny ? undefined : tool.allPaused ? 'play' : 'pause'}
            title={translate(tool.allPaused ? 'toolsUi.resume' : 'toolsUi.pause')}
            variant="quiet"
            small={phone}
            disabled={!tool.plotted.length || persistentBlocked}
            onPress={() => commands('tools:toggle-pause')}
          />
        </View>
        <View style={phone ? local.grow : null}>
          <Button
            icon={tiny ? undefined : 'refresh'}
            title={translate('toolsUi.sampleNow')}
            variant="quiet"
            small={phone}
            loading={tool.sampling}
            loadingTitle={translate('toolsUi.sampleNow')}
            disabled={!tool.plotted.length}
            onPress={() => commands('tools:sample-now')}
          />
        </View>
        <View style={phone ? local.grow : null}>
          <Menu
            label={translate('toolsUi.export')}
            items={[
              {
                key: 'png',
                icon: 'graph',
                label: translate('toolsUi.exportPng'),
                onPress: () => commands('tools:export-chart-png'),
              },
              ...tool.plotted.map((item) => ({
                key: item.id,
                icon: 'export' as const,
                label: translate('toolsUi.exportCsv', { name: item.name }),
                onPress: () => void tool.exportCsv([item]),
              })),
            ]}
            renderTrigger={(open) => (
              <Button
                icon={tiny ? undefined : 'export'}
                title={translate('toolsUi.export')}
                variant="quiet"
                small={phone}
                disabled={!tool.plotted.length}
                onPress={open}
              />
            )}
          />
        </View>
      </Toolbar>
      {phone ? timeRange : null}
      {tool.notice ? (
        <View accessibilityLiveRegion="polite">
          <Label size={12}>{tool.notice}</Label>
        </View>
      ) : null}
    </View>
  );

  const chartCard = (
    <Surface>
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
        <View style={{ minHeight: Math.min(chartHeight, 240), justifyContent: 'center' }}>
          <EmptyState
            icon="graph"
            title={translate('toolsUi.chartTitle')}
            hint={translate('toolsUi.noSeries')}
          />
        </View>
      )}
    </Surface>
  );

  const panel = (
    <View style={local.column}>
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
      <Section framed collapsible title={translate('toolsUi.savedCharts')}>
        <View style={styles.sectionBody}>
          {charts.map((chart) => (
            <ListRow
              key={chart.id}
              icon="graph"
              title={chart.name}
              selected={chart.id === tool.activeChartId}
              onPress={() => tool.openChart(chart)}
            />
          ))}
          <Field
            label={translate('toolsUi.chartName')}
            value={tool.chartName}
            onChangeText={tool.setChartName}
          />
          <Row style={styles.wrap}>
            {tool.activeChart ? (
              <Button
                icon="save"
                title={translate('toolsUi.saveChart')}
                small
                variant="quiet"
                disabled={!selected.length || persistentBlocked}
                onPress={() => commands('tools:save-chart')}
              />
            ) : null}
            <Button
              title={translate('toolsUi.saveChartAs')}
              small
              variant="quiet"
              disabled={!selected.length || persistentBlocked}
              onPress={() => commands('tools:save-chart-as')}
            />
            {tool.activeChart ? (
              <Button
                icon="delete"
                title={translate('toolsUi.deleteChart')}
                small
                variant="danger"
                disabled={persistentBlocked}
                onPress={() => commands('tools:delete-chart')}
              />
            ) : null}
          </Row>
        </View>
      </Section>
      {chartSeries.length ? (
        <Section
          framed
          collapsible
          title={translate('toolsUi.recentSamples')}
          defaultOpen={window.height >= 1000}
        >
          <RecentSamples series={chartSeries} />
        </Section>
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
  const [width, setWidth] = useState(0);
  const columns = width >= 380;
  const since = rangeMs === null ? 0 : Date.now() - rangeMs;
  const headings = ['toolsUi.current', 'toolsUi.min', 'toolsUi.max', 'toolsUi.average'] as const;
  const headText = [local.headText, { color: t.components.table.headerForeground }];
  return (
    <Section framed title={translate('toolsUi.seriesHeading', { count: series.length })}>
      <View style={local.table} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {columns ? (
          <View
            style={[
              local.tableRow,
              local.tableHead,
              {
                backgroundColor: t.components.table.headerBackground,
                borderBottomColor: t.components.divider,
              },
            ]}
          >
            <View style={local.nameCell}>
              <Text style={headText}>{translate('toolsUi.name')}</Text>
            </View>
            {headings.map((key) => (
              <View key={key} style={local.valueCell}>
                <Text style={headText}>{translate(key)}</Text>
              </View>
            ))}
            <View style={{ width: t.density.controlMinHeight }} />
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
          const tone = state === 'degraded' ? 'danger' : state === 'paused' ? 'neutral' : 'success';
          const status =
            persistent.statusFor(`poll:update:${item.id}`) ??
            persistent.statusFor(`poll:remove:${item.id}`);
          return (
            <View
              key={item.id}
              style={[local.seriesBlock, { borderBottomColor: t.components.divider }]}
            >
              <View style={local.tableRow}>
                <FocusPressable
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
                    <Text style={[local.seriesName, { color: t.text }]}>{item.name}</Text>
                    {state === 'active' ? null : (
                      <StatusPill tone={tone} label={translate(`toolsUi.${state}`)} />
                    )}
                  </View>
                </FocusPressable>
                {(columns ? stats : stats.slice(0, 1)).map((value, index) => (
                  <View key={index} style={local.valueCell}>
                    <Text style={[local.value, { color: t.text }]}>{value}</Text>
                  </View>
                ))}
                <Menu
                  label={translate('toolsUi.seriesActions', { name: item.name })}
                  header={
                    <View style={local.menuHeader}>
                      <Mono dim size={11}>
                        {agents.find((agent) => agent.id === item.agentId)?.name ??
                          translate('toolsUi.unknownAgent')}{' '}
                        · {item.oid} · {item.intervalMs} ms
                      </Mono>
                      <StatusPill tone={tone} label={translate(`toolsUi.${state}`)} />
                    </View>
                  }
                  items={[
                    {
                      key: 'pause',
                      icon: item.paused ? 'play' : 'pause',
                      label: translate(item.paused ? 'toolsUi.resume' : 'toolsUi.pause'),
                      disabled: persistentBlocked,
                      onPress: () =>
                        void persistent
                          .updatePoll(item.id, { paused: !item.paused }, ownsEngine)
                          .catch(report),
                    },
                    ...MODES.map((mode, index) => ({
                      key: mode,
                      heading: index ? undefined : translate('toolScreens.sampleMode'),
                      label: translate(`toolScreens.sampleMode_${mode}`),
                      selected: item.mode === mode,
                      disabled: persistentBlocked,
                      onPress: () =>
                        void persistent.updatePoll(item.id, { mode }, ownsEngine).catch(report),
                    })),
                    {
                      key: 'csv',
                      icon: 'export',
                      label: 'CSV',
                      onPress: () => void tool.exportCsv([item]),
                    },
                    {
                      key: 'delete',
                      icon: 'delete',
                      danger: true,
                      label: translate('toolsUi.delete'),
                      disabled: persistentBlocked,
                      onPress: () => void persistent.removePoll(item.id, ownsEngine).catch(report),
                    },
                  ]}
                />
              </View>
              {!columns && plotted ? (
                <Label tone="dim" size={11}>
                  {headings
                    .slice(1)
                    .map((key, index) => `${translate(key)} ${stats[index + 1]}`)
                    .join(' · ')}
                </Label>
              ) : null}
              {item.lastError ? (
                <Label tone="error" size={11}>
                  {item.lastError}
                </Label>
              ) : null}
              {status ? (
                <Label tone="dim" size={11}>
                  {status}
                </Label>
              ) : null}
            </View>
          );
        })}
      </View>
    </Section>
  );
}

const format = (value: number) =>
  value.toLocaleString(activeLocale(), { maximumFractionDigits: 2 });

/** The chart values as a table, newest first. */
function RecentSamples({ series }: { series: (ToolChartSeries & { unit: string })[] }) {
  const translate = useTranslate();
  const times = [
    ...new Set(series.flatMap((item) => item.samples.slice(-8).map((sample) => sample.sampledAt))),
  ]
    .sort((a, b) => b - a)
    .slice(0, 8);
  return (
    <DataTable
      label={translate('toolsUi.recentSamples')}
      rows={times}
      rowKey={(time) => String(time)}
      virtualized={false}
      compactBelow={0}
      style={styles.flush}
      columns={[
        {
          key: 'time',
          title: translate('toolsUi.time'),
          text: (time) => new Date(time).toLocaleTimeString(activeLocale()),
        },
        ...series.map((item) => ({
          key: item.id,
          title: `${item.name} (${item.unit})`,
          align: 'end' as const,
          text: (time: number) => {
            const value = item.samples.find((sample) => sample.sampledAt === time)?.value;
            return value === null || value === undefined ? '—' : format(value);
          },
        })),
      ]}
    />
  );
}

const local = StyleSheet.create({
  column: { gap: 12, minWidth: 0 },
  range: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  rangePhone: { gap: 6 },
  grow: { flexGrow: 1 },
  split: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  main: { flex: 1, minWidth: 0 },
  side: { width: 440, flexShrink: 0 },
  table: { marginHorizontal: -12 },
  tableRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tableHead: { minHeight: 36, borderBottomWidth: 1, paddingHorizontal: 12 },
  headText: { fontSize: 13, fontWeight: '600' },
  seriesBlock: { borderBottomWidth: 1, paddingHorizontal: 12, paddingVertical: 2, gap: 3 },
  nameCell: { flex: 1.6, minWidth: 0 },
  nameText: { flex: 1, minWidth: 0, alignItems: 'flex-start', gap: 2 },
  seriesName: { fontSize: 14, fontWeight: '600' },
  value: { fontSize: 13 },
  plot: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  swatch: { width: 14, height: 14, borderRadius: 7, borderWidth: 1 },
  valueCell: { flex: 1, minWidth: 0, alignItems: 'flex-end' },
  menuHeader: { paddingHorizontal: 15, paddingVertical: 8, gap: 6, alignItems: 'flex-start' },
});
