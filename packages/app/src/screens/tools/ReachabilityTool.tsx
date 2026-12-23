import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Button, Card, Chip, Field, Label, Mono, Row, SectionTitle, useTheme } from '@mibbeacon/ui';
import { useTranslate } from '../../i18n/context';
import { toolErrorText } from '../../tool-error-text';
import type { RunToolStart, ToolContext } from './shared';

interface PingSummary {
  transmitted: number;
  received: number;
  lossPercent: number;
  minMs?: number;
  avgMs?: number;
  maxMs?: number;
}

export function useReachabilityTool(
  { engine, ownsEngine }: ToolContext,
  runToolStart: RunToolStart,
) {
  const [kind, setKind] = useState<'ping' | 'traceroute'>('ping');
  const [target, setTarget] = useState('127.0.0.1');
  const [count, setCount] = useState('4');
  const [interval, setIntervalText] = useState('1000');
  const [handle, setHandle] = useState<string | null>(null);
  const [lines, setLines] = useState<string[]>([]);
  const [summary, setSummary] = useState<PingSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const handleRef = useRef<string | null>(null);

  useEffect(() => {
    const off = engine.events.subscribe('tools', (event) => {
      if (!ownsEngine() || !handleRef.current || event.handleId !== handleRef.current) return;
      if (event.kind === 'reachability-line')
        setLines((current) => [...current.slice(-199), (event.payload as { line: string }).line]);
      if (event.kind === 'done')
        setSummary((event.payload as { summary?: PingSummary }).summary ?? null);
      if (event.kind === 'error') setError((event.payload as { message: string }).message);
      if (['done', 'cancelled', 'error'].includes(event.kind)) setHandle(null);
    });
    return () => {
      off();
      if (handleRef.current)
        void engine.tools.reachability.cancel(handleRef.current).catch(() => undefined);
    };
  }, [engine, ownsEngine]);

  const start = () => {
    setLines([]);
    setSummary(null);
    setError(null);
    return runToolStart(
      'tools-reachability',
      () =>
        engine.tools.reachability.start({
          kind,
          target,
          count: Number(count),
          intervalMs: Number(interval),
        }),
      (id) => engine.tools.reachability.cancel(id),
      (id) => {
        handleRef.current = id;
        setHandle(id);
      },
    );
  };
  const cancel = () => (handle ? engine.tools.reachability.cancel(handle) : undefined);

  return {
    kind,
    setKind,
    target,
    setTarget,
    count,
    setCount,
    interval,
    setIntervalText,
    handle,
    lines,
    summary,
    error,
    start,
    cancel,
  };
}

export function ReachabilityTool({
  tool,
  onStart,
  onCancel,
}: {
  tool: ReturnType<typeof useReachabilityTool>;
  onStart: () => void;
  onCancel: () => void;
}) {
  const t = useTheme();
  const translate = useTranslate();
  return (
    <Card>
      <SectionTitle>{translate('toolScreens.desktopReach')}</SectionTitle>
      <Row>
        {(['ping', 'traceroute'] as const).map((value) => (
          <Chip
            key={value}
            label={value}
            active={tool.kind === value}
            onPress={() => tool.setKind(value)}
          />
        ))}
      </Row>
      <Field
        label={translate('toolScreens.hostOrAddress')}
        value={tool.target}
        onChangeText={tool.setTarget}
      />
      {tool.kind === 'ping' ? (
        <Row>
          <Field
            label={translate('toolScreens.pingCount')}
            value={tool.count}
            onChangeText={tool.setCount}
          />
          <Field
            label={translate('toolScreens.pingInterval')}
            value={tool.interval}
            onChangeText={tool.setIntervalText}
          />
        </Row>
      ) : null}
      <Label tone="dim" size={10}>
        {Platform.OS === 'web'
          ? translate('toolScreens.reachDesktopHint')
          : translate('toolScreens.reachMobileHint')}
      </Label>
      <Row>
        <Button
          title={tool.handle ? translate('toolScreens.running') : translate('toolScreens.run')}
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
      {tool.error ? (
        <View accessibilityRole="alert">
          <Label tone="error">
            {translate('toolsUi.toolFailed', {
              tool: translate('toolsUi.toolReach'),
              message: toolErrorText(tool.error),
            })}
          </Label>
        </View>
      ) : null}
      {tool.summary ? (
        <Card>
          <SectionTitle>{translate('toolScreens.pingStats')}</SectionTitle>
          <Label>
            {translate('toolScreens.received', {
              received: tool.summary.received,
              sent: tool.summary.transmitted,
              loss: tool.summary.lossPercent,
            })}
            {tool.summary.avgMs === undefined
              ? ''
              : ` · ${translate('toolScreens.rtt', {
                  min: tool.summary.minMs ?? '—',
                  avg: tool.summary.avgMs,
                  max: tool.summary.maxMs ?? '—',
                })}`}
          </Label>
        </Card>
      ) : null}
      <View style={[styles.console, { backgroundColor: t.bg }]}>
        {tool.lines.map((line, index) => (
          <Mono key={`${index}-${line}`} size={9}>
            {line}
          </Mono>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  console: { minHeight: 180, maxHeight: 420, padding: 10, borderRadius: 8 },
});
