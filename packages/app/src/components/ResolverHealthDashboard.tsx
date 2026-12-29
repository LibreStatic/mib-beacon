import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type {
  EngineAPI,
  ResolverHealthSchedule,
  ResolverSourceHealthRecord,
  ResolverSourceHealthSummary,
  SourceConfig,
} from '@mibbeacon/core/client';
import {
  Button,
  Chip,
  IconButton,
  Label,
  Pill,
  Row,
  SectionTitle,
  Text,
  useTheme,
  FocusScrollView,
} from '@mibbeacon/ui';
import { useResolverUiCommands, type ResolverHealthCommands } from '../resolver-ui-commands';
import { usePublishedCommands } from '../use-published-commands';
import { useTranslate, type Translate } from '../i18n/context';
import { activeLocale } from '../i18n/runtime';

const REFRESH_MS = 15_000;
const TERMINAL_STATES = new Set(['done', 'partial', 'incomplete', 'error', 'cancelled', 'expired']);

export interface ResolverHealthDashboardProps {
  engine: Pick<EngineAPI, 'resolver'>;
  sources: readonly SourceConfig[];
  onConfigureSources: () => void;
  onOpenPrivacy?: () => void;
}

function formatTime(tr: Translate, value: number | undefined): string {
  if (value === undefined) return tr('sourcesUi.checkedNever');
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? tr('sourcesUi.checkedUnknown')
    : date.toLocaleString(activeLocale());
}

function formatInterval(value: number): string {
  const hours = Math.round(value / (60 * 60 * 1_000));
  return hours % 24 === 0 ? `${hours / 24}d` : `${hours}h`;
}

function statusTone(state: ResolverSourceHealthSummary['state']): 'ok' | 'warn' | 'error' | 'dim' {
  if (state === 'healthy') return 'ok';
  if (state === 'degraded' || state === 'queued' || state === 'checking' || state === 'uncertain')
    return 'warn';
  if (state === 'failed') return 'error';
  return 'dim';
}

export function ResolverHealthDashboard({
  engine,
  sources,
  onConfigureSources,
  onOpenPrivacy,
}: ResolverHealthDashboardProps) {
  const tr = useTranslate();
  const t = useTheme();
  const [summary, setSummary] = useState<ResolverSourceHealthSummary[]>([]);
  const [schedule, setSchedule] = useState<ResolverHealthSchedule | null>(null);
  const [loading, setLoading] = useState(true);
  const [busySourceId, setBusySourceId] = useState<string | null>(null);
  const [activeRuns, setActiveRuns] = useState<Record<string, string>>({});
  const [historySourceId, setHistorySourceId] = useState<string | null>(null);
  const [history, setHistory] = useState<ResolverSourceHealthRecord[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [focusedSourceId, setFocusedSourceId] = useState<string | null>(null);
  const publish = useResolverUiCommands((state) => state.publish);
  const publishHealth = useCallback(
    (commands: ResolverHealthCommands | null) => publish('health', commands),
    [publish],
  );
  const loadRevision = useRef(0);
  const sourceMap = useMemo(() => new Map(sources.map((source) => [source.id, source])), [sources]);
  const configuredSources = useMemo(
    () => sources.filter((source) => source.kind !== 'cache'),
    [sources],
  );

  const load = useCallback(async () => {
    const revision = ++loadRevision.current;
    try {
      const [nextSummary, nextSchedule] = await Promise.all([
        engine.resolver.health.summary(),
        engine.resolver.health.schedule(),
      ]);
      if (revision !== loadRevision.current) return;
      setSummary(nextSummary.filter((item) => sourceMap.has(item.sourceId)));
      setSchedule(nextSchedule);
      setMessage(null);
    } catch (cause) {
      if (revision !== loadRevision.current) return;
      setMessage(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (revision === loadRevision.current) setLoading(false);
    }
  }, [engine, sourceMap]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const requireConsent = useCallback(async (): Promise<boolean> => {
    const settings = await engine.resolver.settings.get();
    if (settings.externalConsentRemembered) return true;
    setMessage(tr('sourcesUi.consentFirst'));
    onOpenPrivacy?.();
    return false;
  }, [engine, onOpenPrivacy, tr]);

  const monitor = useCallback(
    async (sourceId: string, handleId: string) => {
      const deadline = Date.now() + 30_000;
      try {
        while (Date.now() < deadline) {
          const status = await engine.resolver.status(handleId);
          if (!status || TERMINAL_STATES.has(status.state)) break;
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        await load();
      } catch (cause) {
        setMessage(cause instanceof Error ? cause.message : String(cause));
      } finally {
        setActiveRuns((current) => {
          if (current[sourceId] !== handleId) return current;
          const next = { ...current };
          delete next[sourceId];
          return next;
        });
      }
    },
    [engine, load],
  );

  const checkSource = useCallback(
    async (sourceId: string) => {
      if (!(await requireConsent())) return;
      setFocusedSourceId(sourceId);
      setBusySourceId(sourceId);
      setMessage(null);
      try {
        const operation = await engine.resolver.health.check(sourceId);
        setActiveRuns((current) => ({ ...current, [sourceId]: operation.handleId }));
        void monitor(sourceId, operation.handleId);
      } catch (cause) {
        setMessage(cause instanceof Error ? cause.message : String(cause));
      } finally {
        setBusySourceId(null);
      }
    },
    [engine, monitor, requireConsent],
  );

  const checkAll = useCallback(async () => {
    if (!(await requireConsent())) return;
    for (const source of configuredSources.filter((item) => item.enabled)) {
      await checkSource(source.id);
    }
  }, [checkSource, configuredSources, requireConsent]);

  const cancelSource = useCallback(
    async (sourceId: string) => {
      const handleId = activeRuns[sourceId];
      if (!handleId) return;
      await engine.resolver.health.cancel(handleId);
      await load();
    },
    [activeRuns, engine, load],
  );

  const showHistory = useCallback(
    async (sourceId: string) => {
      setHistorySourceId(sourceId);
      setFocusedSourceId(sourceId);
      try {
        setHistory(await engine.resolver.health.history(sourceId, 100));
      } catch (cause) {
        setMessage(cause instanceof Error ? cause.message : String(cause));
      }
    },
    [engine],
  );

  const updateGlobalSchedule = useCallback(
    async (patch: { enabled?: boolean; intervalMs?: number; concurrency?: number }) => {
      if (patch.enabled && !(await requireConsent())) return;
      try {
        const next = await engine.resolver.health.updateSchedule(patch);
        setSchedule(next);
        await load();
      } catch (cause) {
        setMessage(cause instanceof Error ? cause.message : String(cause));
      }
    },
    [engine, load, requireConsent],
  );

  const updateSourceSchedule = useCallback(
    async (sourceId: string, enabled: boolean) => {
      if (enabled && !(await requireConsent())) return;
      try {
        await engine.resolver.health.updateSchedule({ sourceId, enabled });
        await load();
      } catch (cause) {
        setMessage(cause instanceof Error ? cause.message : String(cause));
      }
    },
    [engine, load, requireConsent],
  );

  // Single-source palette commands follow the source last acted on.
  const focused =
    configuredSources.find((source) => source.id === focusedSourceId) ?? configuredSources[0];
  const focusedId = focused?.id;
  const focusedName = focused?.name;
  const scheduleEnabled = schedule?.enabled;
  const running = Object.keys(activeRuns);
  usePublishedCommands(
    focusedId && focusedName
      ? {
          sourceName: focusedName,
          checkSource: () => void checkSource(focusedId),
          checkAll: () => void checkAll(),
          cancel: running.length ? () => running.forEach((id) => void cancelSource(id)) : undefined,
          openHistory: () => void showHistory(focusedId),
          toggleSchedule:
            scheduleEnabled === undefined
              ? undefined
              : () => void updateGlobalSchedule({ enabled: !scheduleEnabled }),
        }
      : null,
    publishHealth,
  );

  if (!configuredSources.length) {
    return (
      <View style={{ gap: 8 }}>
        <View accessibilityLiveRegion="polite" style={styles.gate}>
          <SectionTitle>{tr('sourcesUi.healthTitle')}</SectionTitle>
          <Label>{tr('sourcesUi.healthNoSource')}</Label>
          <Button title={tr('sourcesUi.createSource')} small onPress={onConfigureSources} />
        </View>
      </View>
    );
  }

  return (
    <View style={{ gap: 8 }}>
      <View style={styles.header}>
        <View style={styles.copy}>
          <SectionTitle>{tr('sourcesUi.healthTitle')}</SectionTitle>
          <Label tone="dim" size={11}>
            {tr('sourcesUi.healthNote')}
          </Label>
        </View>
        <Pill
          text={
            loading
              ? tr('sourcesUi.loadingCaps')
              : tr('sourcesUi.sourceTotal', { count: summary.length })
          }
          color={loading ? t.textDim : t.accent}
        />
      </View>
      <Row style={styles.wrap}>
        <Button
          variant="ghost"
          title={tr('sourcesUi.checkEnabled')}
          small
          onPress={() => void checkAll()}
          disabled={busySourceId !== null}
        />
        <Button
          title={tr('sourcesUi.refreshHealth')}
          small
          variant="ghost"
          onPress={() => void load()}
          disabled={loading}
        />
      </Row>
      {schedule ? (
        <View style={[styles.schedule, { borderColor: t.components.divider }]}>
          <View style={styles.scheduleHeader}>
            <View style={styles.copy}>
              <Text style={{ color: t.text, fontSize: 13, fontWeight: '700' }}>
                {tr('sourcesUi.scheduledChecks')}
              </Text>
              <Label tone="dim" size={10}>
                {tr('sourcesUi.scheduledNote')}
              </Label>
            </View>
            <Chip
              label={schedule.enabled ? tr('sourcesUi.enabledOn') : tr('sourcesUi.disabledOff')}
              active={schedule.enabled}
              onPress={() => void updateGlobalSchedule({ enabled: !schedule.enabled })}
            />
          </View>
          <Label size={11}>{tr('sourcesUi.interval')}</Label>
          <Row style={styles.wrap}>
            {[1, 6, 24, 168].map((hours) => (
              <Chip
                key={hours}
                label={hours >= 24 ? `${hours / 24}d` : `${hours}h`}
                active={schedule.intervalMs === hours * 60 * 60 * 1_000}
                onPress={() => void updateGlobalSchedule({ intervalMs: hours * 60 * 60 * 1_000 })}
              />
            ))}
          </Row>
          <Label size={11}>{tr('sourcesUi.concurrency')}</Label>
          <Row style={styles.wrap}>
            {[1, 2, 3, 4].map((concurrency) => (
              <Chip
                key={concurrency}
                label={String(concurrency)}
                active={schedule.concurrency === concurrency}
                onPress={() => void updateGlobalSchedule({ concurrency })}
              />
            ))}
          </Row>
        </View>
      ) : null}
      {message ? (
        <Label tone="error" size={11}>
          {message}
        </Label>
      ) : null}
      <View style={styles.rows}>
        {summary.map((item) => {
          const source = sourceMap.get(item.sourceId);
          if (!source) return null;
          const activeHandle = activeRuns[item.sourceId];
          return (
            <View
              key={item.sourceId}
              style={[styles.sourceRow, { borderColor: t.components.divider }]}
            >
              <View style={styles.copy}>
                <View style={styles.nameRow}>
                  <Text style={{ color: t.text, fontSize: 13, fontWeight: '700' }}>
                    {source.name}
                  </Text>
                  <Pill
                    text={tr(`sourcesUi.health_${item.state}`)}
                    color={
                      statusTone(item.state) === 'ok'
                        ? t.ok
                        : statusTone(item.state) === 'error'
                          ? t.error
                          : statusTone(item.state) === 'warn'
                            ? t.warn
                            : t.textDim
                    }
                  />
                </View>
                <Label tone="dim" size={10}>
                  {tr('sourcesUi.lastChecked', {
                    value: item.stage ? `${tr(`sourcesUi.stage_${item.stage}`)} · ` : '',
                    checkedAt: formatTime(tr, item.checkedAt),
                    value2:
                      item.latencyMs === undefined
                        ? ''
                        : tr('sourcesUi.latency', { latencyMs: item.latencyMs }),
                  })}
                </Label>
                <Label tone="dim" size={10}>
                  {tr('sourcesUi.scheduleLine', {
                    value: item.schedule.enabled
                      ? tr('sourcesUi.scheduleWorkers', {
                          intervalMs: formatInterval(item.schedule.intervalMs),
                          concurrency: item.schedule.concurrency,
                        })
                      : 'off',
                  })}
                </Label>
                {item.remediation ? (
                  <Label tone="dim" size={10}>
                    {tr('sourcesUi.nextStep', { remediation: item.remediation })}
                  </Label>
                ) : null}
                {item.current?.errorMessage ? (
                  <Text style={{ color: t.warn, fontSize: 10 }}>{item.current.errorMessage}</Text>
                ) : null}
              </View>
              <Row style={styles.actions}>
                {activeHandle ? (
                  <Button
                    title={tr('sourcesUi.cancel')}
                    small
                    variant="ghost"
                    onPress={() => void cancelSource(item.sourceId)}
                  />
                ) : (
                  <Button
                    variant="ghost"
                    title={tr('sourcesUi.check')}
                    small
                    onPress={() => void checkSource(item.sourceId)}
                    disabled={busySourceId !== null}
                  />
                )}
                <Button
                  title={tr('sourcesUi.history')}
                  small
                  variant="ghost"
                  onPress={() => void showHistory(item.sourceId)}
                />
                <Chip
                  label={
                    item.schedule.enabled ? tr('sourcesUi.scheduled') : tr('sourcesUi.schedule')
                  }
                  active={item.schedule.enabled}
                  onPress={() => void updateSourceSchedule(item.sourceId, !item.schedule.enabled)}
                />
              </Row>
            </View>
          );
        })}
      </View>
      {historySourceId ? (
        <View style={[styles.history, { borderColor: t.components.divider }]}>
          <View style={styles.nameRow}>
            <SectionTitle>{tr('sourcesUi.healthHistory')}</SectionTitle>
            <IconButton
              icon="close"
              label={tr('sourcesUi.close')}
              onPress={() => setHistorySourceId(null)}
            />
          </View>
          <FocusScrollView style={styles.historyScroll} nestedScrollEnabled>
            {history.length ? (
              history.map((record) => (
                <View key={`${record.runId}-${record.revision}`} style={styles.historyRow}>
                  <Pill
                    text={tr(`sourcesUi.health_${record.state}`)}
                    color={
                      statusTone(record.state) === 'ok'
                        ? t.ok
                        : statusTone(record.state) === 'error'
                          ? t.error
                          : t.warn
                    }
                  />
                  <Label tone="dim" size={10}>
                    {tr('sourcesUi.recordLine', {
                      stage: tr(`sourcesUi.stage_${record.stage}`),
                      checkedAt: formatTime(tr, record.checkedAt),
                      revision: record.revision,
                    })}
                  </Label>
                  {record.errorMessage ? (
                    <Text style={{ color: t.warn, fontSize: 10 }}>{record.errorMessage}</Text>
                  ) : null}
                </View>
              ))
            ) : (
              <EmptyHistory />
            )}
          </FocusScrollView>
        </View>
      ) : null}
    </View>
  );
}

function EmptyHistory() {
  const tr = useTranslate();
  return (
    <Label tone="dim" size={11}>
      {tr('sourcesUi.noHealth')}
    </Label>
  );
}

const styles = StyleSheet.create({
  gate: { gap: 8 },
  header: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
  },
  copy: { flex: 1, minWidth: 0 },
  wrap: { flexWrap: 'wrap' },
  schedule: { borderTopWidth: 1, gap: 8, marginTop: 10, paddingVertical: 10 },
  scheduleHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'space-between',
  },
  rows: { gap: 8, marginTop: 12 },
  sourceRow: { borderTopWidth: 1, gap: 8, paddingVertical: 10 },
  nameRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
  },
  actions: { flexWrap: 'wrap' },
  history: { borderTopWidth: 1, gap: 8, marginTop: 12, paddingVertical: 10 },
  historyScroll: { maxHeight: 240 },
  historyRow: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
});
