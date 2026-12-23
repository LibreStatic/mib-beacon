import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import type { PollSample, PollSeries, PortViewRow } from '@mibbeacon/core/client';
import { Button, Card, Chip, Label, Mono, Pill, Row, SectionTitle, useTheme } from '@mibbeacon/ui';
import { ToolSparkline } from '../../components/ToolLineChart';
import { useTranslate } from '../../i18n/context';
import { activeLocale } from '../../i18n/runtime';
import { styles, ToolTargetSelector, type RunToolStart, type ToolContext } from './shared';

export function usePortsTool({ engine, ownsEngine }: ToolContext, runToolStart: RunToolStart) {
  const [agentId, setAgentId] = useState('');
  // Rows remember their device, so they can never be shown or acted on for another one.
  const [loaded, setLoaded] = useState<{ agentId: string; rows: PortViewRow[] }>({
    agentId: '',
    rows: [],
  });
  const [handle, setHandle] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'up' | 'down'>('all');
  const [sort, setSort] = useState<'index' | 'name' | 'speed'>('index');
  const [detail, setDetail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const handleRef = useRef<string | null>(null);
  const loadingAgentRef = useRef('');

  useEffect(() => {
    const off = engine.events.subscribe('tools', (event) => {
      if (!ownsEngine() || !handleRef.current || event.handleId !== handleRef.current) return;
      if (event.kind === 'ports-result')
        setLoaded({ agentId: loadingAgentRef.current, rows: event.payload as PortViewRow[] });
      if (event.kind === 'error') setError((event.payload as { message: string }).message);
      if (['done', 'cancelled', 'error'].includes(event.kind)) setHandle(null);
    });
    return () => {
      off();
      if (handleRef.current)
        void engine.tools.ports.cancel(handleRef.current).catch(() => undefined);
    };
  }, [engine, ownsEngine]);

  const clear = () => {
    setLoaded({ agentId: '', rows: [] });
    setDetail(null);
    setError(null);
  };
  const selectAgent = (next: string) => {
    if (next === agentId) return;
    if (handle) void engine.tools.ports.cancel(handle).catch(() => undefined);
    handleRef.current = null;
    setHandle(null);
    setAgentId(next);
    clear();
  };
  const start = () => {
    clear();
    const requested = agentId;
    return runToolStart(
      'tools-ports',
      () => engine.tools.ports.start(requested),
      (id) => engine.tools.ports.cancel(id),
      (id) => {
        handleRef.current = id;
        loadingAgentRef.current = requested;
        setHandle(id);
      },
    );
  };
  const cancel = () => (handle ? engine.tools.ports.cancel(handle) : undefined);
  const visibleRows = useMemo(
    () =>
      (loaded.agentId === agentId ? loaded.rows : [])
        .filter((port) =>
          filter === 'all' ? true : filter === 'up' ? port.operStatus === 1 : port.operStatus !== 1,
        )
        .sort((a, b) =>
          sort === 'name'
            ? a.name.localeCompare(b.name)
            : sort === 'speed'
              ? (b.speedBitsPerSecond ?? -1) - (a.speedBitsPerSecond ?? -1)
              : Number(a.index) - Number(b.index),
        ),
    [loaded, agentId, filter, sort],
  );

  return {
    agentId,
    selectAgent,
    visibleRows,
    handle,
    filter,
    setFilter,
    sort,
    setSort,
    detail,
    setDetail,
    error,
    start,
    cancel,
  };
}

const STATUS_FILTER_LABELS = {
  all: 'toolScreens.filterAll',
  up: 'toolScreens.filterUp',
  down: 'toolScreens.filterDown',
} as const;
const SORT_LABELS = {
  index: 'toolScreens.sortIndex',
  name: 'toolScreens.sortName',
  speed: 'toolScreens.sortSpeed',
} as const;
const percentSuffix = (value: number | undefined) =>
  value === undefined ? '' : ` · ${value.toFixed(2)}%`;

export function portSeries(series: PollSeries[], agentId: string, index: string | null) {
  return index === null
    ? []
    : series.filter((item) => item.agentId === agentId && item.name.startsWith(`if${index} `));
}

export function PortsTool({
  tool,
  context,
  series,
  samples,
  onAddTarget,
  onStart,
  onCancel,
  onMonitor,
}: {
  tool: ReturnType<typeof usePortsTool>;
  context: ToolContext;
  series: PollSeries[];
  samples: Record<string, PollSample[]>;
  onAddTarget: () => void;
  onStart: () => void;
  onCancel: () => void;
  onMonitor: (port: PortViewRow) => void;
}) {
  const t = useTheme();
  const translate = useTranslate();
  return (
    <>
      <ToolTargetSelector
        agents={context.agents}
        description={translate('toolScreens.portsPickAgent')}
        emptyTitle={translate('toolScreens.startPortView')}
        onAddTarget={onAddTarget}
        onToggle={tool.selectAgent}
        selected={[tool.agentId]}
        title={translate('toolScreens.stepPortTarget')}
      />
      <Card>
        <SectionTitle>{translate('toolScreens.stepInterfaceData')}</SectionTitle>
        {tool.agentId ? (
          <>
            <Row>
              <Button
                title={
                  tool.handle
                    ? translate('toolScreens.loading')
                    : translate('toolScreens.loadIfTable')
                }
                disabled={Boolean(tool.handle)}
                onPress={onStart}
              />
              <Button
                title={translate('toolScreens.cancel')}
                variant="ghost"
                disabled={!tool.handle}
                onPress={onCancel}
              />
            </Row>
            <Row style={styles.wrap}>
              {(['all', 'up', 'down'] as const).map((value) => (
                <Chip
                  key={value}
                  label={translate('toolScreens.statusFilter', {
                    value: translate(STATUS_FILTER_LABELS[value]),
                  })}
                  active={tool.filter === value}
                  onPress={() => tool.setFilter(value)}
                />
              ))}
              {(['index', 'name', 'speed'] as const).map((value) => (
                <Chip
                  key={value}
                  label={translate('toolScreens.sortBy', { value: translate(SORT_LABELS[value]) })}
                  active={tool.sort === value}
                  onPress={() => tool.setSort(value)}
                />
              ))}
            </Row>
          </>
        ) : (
          <Label tone="dim">{translate('toolScreens.portsPickAbove')}</Label>
        )}
        {tool.error ? (
          <View accessibilityRole="alert">
            <Label tone="error">
              {translate('toolsUi.toolFailed', {
                tool: translate('toolsUi.toolPorts'),
                message: tool.error,
              })}
            </Label>
          </View>
        ) : null}
      </Card>
      {tool.visibleRows.map((port) => (
        <Card key={port.index}>
          <Row style={styles.between}>
            <View>
              <SectionTitle>{port.name}</SectionTitle>
              <Label tone="dim" size={10}>
                {translate('toolScreens.ifIndex', { index: port.index })}
                {port.alias ? ` · ${port.alias}` : ''}
              </Label>
            </View>
            <Row>
              <Pill
                text={translate('toolScreens.adminPill', {
                  status: port.adminStatus === 1 ? 'UP' : port.adminStatus === 2 ? 'DOWN' : '?',
                })}
                color={
                  port.adminStatus === 1
                    ? t.semantic.status.up
                    : port.adminStatus === 2
                      ? t.semantic.status.down
                      : t.semantic.status.unknown
                }
              />
              <Pill
                text={translate('toolScreens.operPill', {
                  status: port.operStatus === 1 ? 'UP' : port.operStatus === 2 ? 'DOWN' : '?',
                })}
                color={
                  port.operStatus === 1
                    ? t.semantic.status.up
                    : port.operStatus === 2
                      ? t.semantic.status.down
                      : t.semantic.status.unknown
                }
              />
            </Row>
          </Row>
          <Label size={10}>
            {translate('toolScreens.portSummary', {
              admin: translate(
                port.adminStatus === 1
                  ? 'toolScreens.adminUp'
                  : port.adminStatus === 2
                    ? 'toolScreens.adminDown'
                    : 'toolScreens.unknownState',
              ),
              speed: port.speedBitsPerSecond
                ? translate('toolScreens.speedBps', { speed: port.speedBitsPerSecond })
                : translate('toolScreens.speedUnknown'),
              counters: translate(
                port.highCapacity ? 'toolScreens.hcCounters' : 'toolScreens.fallback32',
              ),
            })}
          </Label>
          <Mono dim size={9}>
            {translate('toolScreens.portTraffic', {
              in: port.inBitsPerSecond ?? port.inOctets ?? '—',
              inUnit:
                (port.inBitsPerSecond === undefined ? translate('toolScreens.octets') : 'bps') +
                percentSuffix(port.inUtilizationPercent),
              out: port.outBitsPerSecond ?? port.outOctets ?? '—',
              outUnit:
                (port.outBitsPerSecond === undefined ? translate('toolScreens.octets') : 'bps') +
                percentSuffix(port.outUtilizationPercent),
              errors: `${port.inErrorRate ?? '—'}/${port.outErrorRate ?? '—'}`,
            })}
          </Mono>
          <Row>
            <Button
              title={translate(
                tool.detail === port.index ? 'toolScreens.hideDetails' : 'toolScreens.details',
              )}
              small
              variant="ghost"
              onPress={() => tool.setDetail(tool.detail === port.index ? null : port.index)}
            />
            <Button
              title={translate('toolScreens.monitorGraph')}
              small
              onPress={() => onMonitor(port)}
            />
          </Row>
          {tool.detail === port.index ? (
            <View>
              {portSeries(series, tool.agentId, port.index).map((item, index) => {
                const latest = samples[item.id]?.filter((sample) => sample.value !== null).at(-1);
                return (
                  <View key={item.id}>
                    <Label tone="dim" size={9}>
                      {item.name}
                      {latest
                        ? ` · ${translate('toolsUi.latestValue', { value: latest.value!.toLocaleString(activeLocale()) })}`
                        : ''}
                    </Label>
                    <ToolSparkline
                      samples={samples[item.id] ?? []}
                      intervalMs={item.intervalMs}
                      color={t.chart.series[index % t.chart.series.length]!}
                    />
                  </View>
                );
              })}
            </View>
          ) : null}
        </Card>
      ))}
    </>
  );
}
