import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { AutomationEvent, AutomationRun } from '@mibbeacon/core/client';
import { Button, Label, Mono, Row, Select, Text, useTheme, FocusScrollView } from '@mibbeacon/ui';
import { useEngine } from '../engine-context';
import { useTranslate } from '../i18n/context';
import { filterRuns, RUN_STATES, type RunFilter } from '../automation/run-status';

const KINDS = ['notify', 'sound', 'email', 'forward-trap', 'command', 'shell'] as const;

/** Durable action runs with their errors, triggers and live state changes. */
export function AutomationRunHistory({
  onExport,
  request,
}: {
  onExport?: (content: string) => void | Promise<void>;
  /** Command Palette request against the newest run it applies to. */
  request?: { action: 'retry-run' | 'cancel-run'; sequence: number } | null;
}) {
  const engine = useEngine();
  const t = useTheme();
  const translate = useTranslate();
  const [runs, setRuns] = useState<AutomationRun[]>([]);
  const [loaded, setLoaded] = useState(false);
  const handled = useRef(0);
  const [filter, setFilter] = useState<RunFilter>({});
  const [openId, setOpenId] = useState<string | null>(null);
  const [events, setEvents] = useState<AutomationEvent[]>([]);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sequence = useRef(0);

  const refresh = useCallback(async () => {
    const current = ++sequence.current;
    const next = await engine.automation.runs.list(200);
    if (current !== sequence.current) return;
    setRuns(next);
    setLoaded(true);
  }, [engine]);
  const report = useCallback(
    (cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)),
    [],
  );
  const run = useCallback(
    (operation: () => Promise<unknown>) => {
      setError(null);
      void operation().then(refresh).catch(report);
    },
    [refresh, report],
  );
  useEffect(() => {
    void refresh().catch(report);
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Coalesce bursts of state changes into one reload.
    const unsubscribe = engine.events.subscribe('automation', () => {
      timer ??= setTimeout(() => {
        timer = undefined;
        void refresh().catch(report);
      }, 250);
    });
    return () => {
      unsubscribe();
      if (timer) clearTimeout(timer);
      sequence.current += 1;
    };
  }, [engine, refresh, report]);

  useEffect(() => {
    if (!request || !loaded || handled.current === request.sequence) return;
    handled.current = request.sequence;
    if (request.action === 'cancel-run') {
      const queued = runs.find((item) => item.state === 'queued');
      if (queued) run(() => engine.automation.runs.cancel(queued.id));
      return;
    }
    const failed = runs.find((item) => item.state === 'failed' || item.state === 'uncertain');
    if (!failed) return;
    setFilter({});
    // Retrying repeats a side effect, so it still asks for confirmation.
    setConfirmingId(failed.id);
  }, [request, loaded, runs, run, engine]);

  const toggle = (id: string) => {
    if (openId === id) return setOpenId(null);
    setOpenId(id);
    setEvents([]);
    void engine.automation.runs.events(id).then(setEvents).catch(report);
  };
  const shown = filterRuns(runs, filter);
  const filterSelect = <T extends string>(
    label: string,
    values: readonly T[],
    selected: T | undefined,
    text: (value: T) => string,
    select: (value: T | undefined) => void,
  ) => (
    <Select
      label={label}
      style={styles.select}
      value={selected ?? ''}
      onChange={(value) => select(value === '' ? undefined : (value as T))}
      options={[
        { value: '', label: translate('trapsUi.filterAll') },
        ...values.map((value) => ({ value: value as string, label: text(value) })),
      ]}
    />
  );

  return (
    <View style={styles.root}>
      <Label size={11}>{translate('trapsUi.historyTitle')}</Label>
      <View style={styles.filters}>
        {filterSelect(
          translate('trapsUi.filterState'),
          RUN_STATES,
          filter.state,
          (state) => translate(`trapsUi.state_${state}`),
          (state) => setFilter((current) => ({ ...current, state })),
        )}
        {filterSelect(
          translate('trapsUi.filterKind'),
          KINDS,
          filter.kind,
          (kind) => translate(`trapsUi.kind_${kind}`),
          (kind) => setFilter((current) => ({ ...current, kind })),
        )}
        {filterSelect(
          translate('trapsUi.filterTrigger'),
          ['trap-rule', 'watch-transition'] as const,
          filter.trigger,
          (value) =>
            translate(value === 'trap-rule' ? 'trapsUi.triggerTrap' : 'trapsUi.triggerWatch'),
          (trigger) => setFilter((current) => ({ ...current, trigger })),
        )}
      </View>
      <Row style={styles.wrap}>
        <Button
          title={translate('trapsUi.historyRefresh')}
          small
          variant="text"
          onPress={() => run(refresh)}
        />
        {onExport ? (
          <Button
            title={translate('trapsUi.historyExport')}
            small
            variant="text"
            onPress={() => run(async () => onExport(await engine.automation.runs.export()))}
          />
        ) : null}
      </Row>
      {error ? <Label tone="error">{translate('trapsUi.runFailed', { error })}</Label> : null}
      {!shown.length ? (
        <Label tone="dim" size={11}>
          {translate('trapsUi.historyEmpty')}
        </Label>
      ) : null}
      <FocusScrollView style={styles.list} nestedScrollEnabled>
        {shown.map((item) => (
          <View key={item.id} style={[styles.item, { borderTopColor: t.border }]}>
            <Text style={{ color: t.text, fontSize: 12, fontWeight: '700' }}>
              {translate(`trapsUi.kind_${item.actionKind as (typeof KINDS)[number]}`)} ·{' '}
              {translate(`trapsUi.state_${item.state}`)}
            </Text>
            <Text style={{ color: t.textDim, fontSize: 11 }}>
              {new Date(item.createdAt).toLocaleString()} ·{' '}
              {translate(
                item.trigger.kind === 'trap-rule' ? 'trapsUi.triggerTrap' : 'trapsUi.triggerWatch',
              )}{' '}
              · {translate('trapsUi.attempt', { count: item.attempt })}
            </Text>
            {item.state === 'queued' && item.attempt > 0 ? (
              <Label tone="warn" size={11}>
                {translate('trapsUi.nextAttempt', {
                  time: new Date(item.nextAttemptAt).toLocaleTimeString(),
                })}
              </Label>
            ) : null}
            {item.errorMessage ? (
              <Label tone="error" size={11}>
                {item.errorCode}: {item.errorMessage}
              </Label>
            ) : null}
            <Row style={styles.wrap}>
              <Button
                title={translate(openId === item.id ? 'trapsUi.close' : 'trapsUi.details')}
                small
                variant="text"
                onPress={() => toggle(item.id)}
              />
              {item.state === 'queued' ? (
                <Button
                  title={translate('trapsUi.cancelRun')}
                  small
                  variant="danger"
                  onPress={() => run(() => engine.automation.runs.cancel(item.id))}
                />
              ) : null}
              {['failed', 'uncertain'].includes(item.state) && confirmingId !== item.id ? (
                <Button
                  title={translate('trapsUi.retry')}
                  small
                  variant="text"
                  onPress={() => setConfirmingId(item.id)}
                />
              ) : null}
            </Row>
            {confirmingId === item.id ? (
              <View style={styles.filter}>
                <Label tone="warn" size={11}>
                  {translate('trapsUi.confirmRetry')}
                </Label>
                <Row style={styles.wrap}>
                  <Button
                    title={translate('trapsUi.confirm')}
                    small
                    onPress={() => {
                      setConfirmingId(null);
                      run(() => engine.automation.runs.retry(item.id));
                    }}
                  />
                  <Button
                    title={translate('trapsUi.cancelRun')}
                    small
                    variant="text"
                    onPress={() => setConfirmingId(null)}
                  />
                </Row>
              </View>
            ) : null}
            {openId === item.id ? (
              <View>
                <Mono dim size={10}>
                  {JSON.stringify(item.snapshot)}
                </Mono>
                {events.map((event) => (
                  <Mono key={event.id} dim size={10}>
                    {new Date(event.at).toLocaleTimeString()}{' '}
                    {translate(`trapsUi.state_${event.toState}`)}
                  </Mono>
                ))}
              </View>
            ) : null}
          </View>
        ))}
      </FocusScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 8, minWidth: 0 },
  filter: { gap: 4 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  select: { flexGrow: 1, flexBasis: 150, minWidth: 0 },
  wrap: { flexWrap: 'wrap' },
  list: { maxHeight: 420 },
  item: {
    gap: 3,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
