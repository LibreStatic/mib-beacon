import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import type { PollSample, PollSeries, PortViewRow } from '@mibbeacon/core/client';
import {
  Button,
  DataTable,
  Label,
  Mono,
  Row,
  SegmentedControl,
  Select,
  StatusPill,
  Text,
  Toolbar,
  useTheme,
} from '@mibbeacon/ui';
import { ToolSparkline } from '../../components/ToolLineChart';
import { useTranslate } from '../../i18n/context';
import { activeLocale } from '../../i18n/runtime';
import { styles, Surface, ToolTargetSelector, type RunToolStart, type ToolContext } from './shared';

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

const adminLabel = (status: number | undefined) =>
  status === 1 ? 'UP' : status === 2 ? 'DOWN' : '?';
const statusTone = (status: number | undefined) =>
  status === 1 ? 'success' : status === 2 ? 'danger' : 'neutral';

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
  // One interface is always shown in detail, so its actions are on screen once.
  const detail =
    tool.visibleRows.find((port) => port.index === tool.detail) ?? tool.visibleRows[0] ?? null;
  const rate = (value: number | undefined, octets: number | string | undefined, percent?: number) =>
    `${value ?? octets ?? '—'} ${
      value === undefined ? translate('toolScreens.octets') : 'bps'
    }${percentSuffix(percent)}`;
  return (
    <>
      <Surface>
        <ToolTargetSelector
          agents={context.agents}
          description={translate('toolScreens.portsPickAgent')}
          emptyTitle={translate('toolScreens.startPortView')}
          onAddTarget={onAddTarget}
          selects={[
            { label: translate('toolsUi.target'), value: tool.agentId, onChange: tool.selectAgent },
          ]}
          title={translate('toolScreens.stepPortTarget')}
        />
        {tool.agentId ? (
          <Toolbar
            end={
              <Select
                label={translate('toolsUi.sort')}
                hideLabel
                value={tool.sort}
                onChange={tool.setSort}
                options={(['index', 'name', 'speed'] as const).map((value) => ({
                  value,
                  label: translate('toolScreens.sortBy', {
                    value: translate(SORT_LABELS[value]),
                  }),
                }))}
              />
            }
          >
            <Button
              icon="download"
              title={
                tool.handle
                  ? translate('toolScreens.loading')
                  : translate('toolScreens.loadIfTable')
              }
              disabled={Boolean(tool.handle)}
              onPress={onStart}
            />
            <Button
              icon="stop"
              title={translate('toolScreens.cancel')}
              variant="quiet"
              disabled={!tool.handle}
              onPress={onCancel}
            />
            <SegmentedControl
              label={translate('toolsUi.statusFilter')}
              options={(['all', 'up', 'down'] as const).map((value) => ({
                value,
                label: translate(STATUS_FILTER_LABELS[value]),
              }))}
              value={tool.filter}
              onChange={tool.setFilter}
            />
          </Toolbar>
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
      </Surface>
      {detail ? (
        <>
          <Surface>
            <Text accessibilityRole="header" style={[styles.heading, { color: t.text }]}>
              {detail.name}
            </Text>
            <Label tone="dim" size={12}>
              {translate('toolScreens.ifIndex', { index: detail.index })}
              {detail.alias ? ` · ${detail.alias}` : ''}
            </Label>
            <Label size={12}>
              {translate('toolScreens.portSummary', {
                admin: translate(
                  detail.adminStatus === 1
                    ? 'toolScreens.adminUp'
                    : detail.adminStatus === 2
                      ? 'toolScreens.adminDown'
                      : 'toolScreens.unknownState',
                ),
                speed: detail.speedBitsPerSecond
                  ? translate('toolScreens.speedBps', { speed: detail.speedBitsPerSecond })
                  : translate('toolScreens.speedUnknown'),
                counters: translate(
                  detail.highCapacity ? 'toolScreens.hcCounters' : 'toolScreens.fallback32',
                ),
              })}
            </Label>
            <Mono dim size={11}>
              {translate('toolScreens.portTraffic', {
                in: detail.inBitsPerSecond ?? detail.inOctets ?? '—',
                inUnit:
                  (detail.inBitsPerSecond === undefined ? translate('toolScreens.octets') : 'bps') +
                  percentSuffix(detail.inUtilizationPercent),
                out: detail.outBitsPerSecond ?? detail.outOctets ?? '—',
                outUnit:
                  (detail.outBitsPerSecond === undefined
                    ? translate('toolScreens.octets')
                    : 'bps') + percentSuffix(detail.outUtilizationPercent),
                errors: `${detail.inErrorRate ?? '—'}/${detail.outErrorRate ?? '—'}`,
              })}
            </Mono>
            <Row style={styles.wrap}>
              <Button
                icon="graph"
                title={translate('toolScreens.monitorGraph')}
                onPress={() => onMonitor(detail)}
              />
            </Row>
            {portSeries(series, tool.agentId, detail.index).map((item, index) => {
              const latest = samples[item.id]?.filter((sample) => sample.value !== null).at(-1);
              return (
                <View key={item.id}>
                  <Label tone="dim" size={11}>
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
          </Surface>
          <DataTable
            label={translate('toolScreens.stepInterfaceData')}
            rows={tool.visibleRows}
            rowKey={(port) => port.index}
            selectedKey={detail.index}
            onSelect={tool.setDetail}
            virtualized={false}
            compactBelow={680}
            columns={[
              {
                key: 'name',
                title: translate('toolsUi.interfaceName'),
                flex: 2,
                compact: 'title',
                text: (port) => port.name,
              },
              {
                key: 'admin',
                title: translate('toolsUi.admin'),
                width: 120,
                compact: 'meta',
                text: (port) =>
                  translate('toolScreens.adminPill', { status: adminLabel(port.adminStatus) }),
                render: (port) => (
                  <StatusPill
                    tone={statusTone(port.adminStatus)}
                    label={translate('toolScreens.adminPill', {
                      status: adminLabel(port.adminStatus),
                    })}
                  />
                ),
              },
              {
                key: 'oper',
                title: translate('toolsUi.oper'),
                width: 120,
                compact: 'trailing',
                text: (port) =>
                  translate('toolScreens.operPill', { status: adminLabel(port.operStatus) }),
                render: (port) => (
                  <StatusPill
                    tone={statusTone(port.operStatus)}
                    label={translate('toolScreens.operPill', {
                      status: adminLabel(port.operStatus),
                    })}
                  />
                ),
              },
              {
                key: 'in',
                title: translate('toolsUi.inbound'),
                flex: 1.5,
                compact: 'meta',
                hideBelow: 800,
                text: (port) =>
                  rate(port.inBitsPerSecond, port.inOctets, port.inUtilizationPercent),
              },
              {
                key: 'out',
                title: translate('toolsUi.outbound'),
                flex: 1.5,
                compact: 'meta',
                hideBelow: 800,
                text: (port) =>
                  rate(port.outBitsPerSecond, port.outOctets, port.outUtilizationPercent),
              },
            ]}
          />
        </>
      ) : null}
    </>
  );
}
