import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import type { PollSample, PollSeries, PortViewRow } from '@mibbeacon/core/client';
import { Button, Card, Chip, Label, Mono, Pill, Row, SectionTitle, useTheme } from '@mibbeacon/ui';
import { ToolSparkline } from '../../components/ToolLineChart';
import { useTranslate } from '../../i18n/context';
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
  const rows = loaded.agentId === agentId ? loaded.rows : [];
  const visibleRows = useMemo(
    () =>
      rows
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
    [rows, filter, sort],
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
        description="Choose the saved SNMP agent whose interfaces you want to inspect."
        emptyTitle="Start a port view"
        onAddTarget={onAddTarget}
        onToggle={tool.selectAgent}
        selected={[tool.agentId]}
        title="1. Choose a port target"
      />
      <Card>
        <SectionTitle>2. Load interface data</SectionTitle>
        {tool.agentId ? (
          <>
            <Row>
              <Button
                title={tool.handle ? 'Loading…' : 'Load ifTable / ifXTable'}
                disabled={Boolean(tool.handle)}
                onPress={onStart}
              />
              <Button title="Cancel" variant="ghost" disabled={!tool.handle} onPress={onCancel} />
            </Row>
            <Row style={styles.wrap}>
              {(['all', 'up', 'down'] as const).map((value) => (
                <Chip
                  key={value}
                  label={`Status: ${value}`}
                  active={tool.filter === value}
                  onPress={() => tool.setFilter(value)}
                />
              ))}
              {(['index', 'name', 'speed'] as const).map((value) => (
                <Chip
                  key={value}
                  label={`Sort: ${value}`}
                  active={tool.sort === value}
                  onPress={() => tool.setSort(value)}
                />
              ))}
            </Row>
          </>
        ) : (
          <Label tone="dim">Choose a port target above to load its interface table.</Label>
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
                index {port.index}
                {port.alias ? ` · ${port.alias}` : ''}
              </Label>
            </View>
            <Row>
              <Pill
                text={`ADMIN ${port.adminStatus === 1 ? 'UP' : port.adminStatus === 2 ? 'DOWN' : '?'}`}
                color={
                  port.adminStatus === 1
                    ? t.semantic.status.up
                    : port.adminStatus === 2
                      ? t.semantic.status.down
                      : t.semantic.status.unknown
                }
              />
              <Pill
                text={`OPER ${port.operStatus === 1 ? 'UP' : port.operStatus === 2 ? 'DOWN' : '?'}`}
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
            admin {port.adminStatus === 1 ? 'up' : port.adminStatus === 2 ? 'down' : 'unknown'} ·
            speed{' '}
            {port.speedBitsPerSecond
              ? `${port.speedBitsPerSecond} bps`
              : 'unknown · absolute bps remains available'}{' '}
            · {port.highCapacity ? 'HC counters' : '32-bit fallback'}
          </Label>
          <Mono dim size={9}>
            in {port.inBitsPerSecond ?? port.inOctets ?? '—'}{' '}
            {port.inBitsPerSecond === undefined ? 'octets' : 'bps'}
            {port.inUtilizationPercent === undefined
              ? ''
              : ` · ${port.inUtilizationPercent.toFixed(2)}%`}{' '}
            · out {port.outBitsPerSecond ?? port.outOctets ?? '—'}{' '}
            {port.outBitsPerSecond === undefined ? 'octets' : 'bps'}
            {port.outUtilizationPercent === undefined
              ? ''
              : ` · ${port.outUtilizationPercent.toFixed(2)}%`}{' '}
            · error rate {port.inErrorRate ?? '—'}/{port.outErrorRate ?? '—'}
          </Mono>
          <Row>
            <Button
              title={tool.detail === port.index ? 'Hide details' : 'Details'}
              small
              variant="ghost"
              onPress={() => tool.setDetail(tool.detail === port.index ? null : port.index)}
            />
            <Button title="Monitor & graph" small onPress={() => onMonitor(port)} />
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
                        ? ` · ${translate('toolsUi.latestValue', { value: latest.value!.toLocaleString() })}`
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
