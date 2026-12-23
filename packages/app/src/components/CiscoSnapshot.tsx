import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ScrollView, StyleSheet, View, type TextInput } from 'react-native';
import { shareText } from '../share-text';
import { activeLocale } from '../i18n/runtime';
import { toolStateLabel } from './tool-state-label';
import type {
  AgentProfile,
  CiscoSnapshotCollectedSection,
  CiscoSnapshotDiff,
  CiscoSnapshotOperationStatus,
  CiscoSnapshotProbeResult,
  CiscoSnapshotSummary,
  EngineAPI,
} from '@mibbeacon/core/client';
import type { CiscoSnapshotPreferences } from '../store';
import {
  Button,
  Card,
  Chip,
  Field,
  Label,
  Mono,
  Pill,
  Row,
  SectionTitle,
  useTheme,
  directionalGlyph,
} from '@mibbeacon/ui';
import { useTranslate } from '../i18n/context';

export interface CiscoSnapshotHandle {
  probe(): Promise<void>;
  start(): Promise<void>;
  cancel(): Promise<void>;
  compare(): Promise<void>;
  exportLatest(): Promise<void>;
  focusFilter(): void;
}

type Props = {
  agents: AgentProfile[];
  preferences?: CiscoSnapshotPreferences;
  selectedAgentId: string;
  onSelectedAgentIdChange: (id: string) => void;
  engine: EngineAPI;
  ownsEngine: () => boolean;
  onAddTarget: () => void;
  onOpenSwitchMapper: () => void;
  onOpenMibImport: () => void;
  onOpenMibResolver: () => void;
};

const DEFAULTS: CiscoSnapshotPreferences = {
  enabledSections: ['inventory', 'sensors', 'cpu', 'memory', 'software', 'neighbors', 'stack'],
  maxRows: 10_000,
  sectionTimeoutMs: 15_000,
  snapshotRetention: 20,
  includeRawOids: true,
  volatileDiffThreshold: 5,
};

function stateTone(
  state: CiscoSnapshotCollectedSection['state'],
): 'success' | 'warn' | 'error' | 'dim' {
  if (state === 'supported') return 'success';
  if (state === 'partial' || state === 'missing-mib') return 'warn';
  if (state === 'failed') return 'error';
  return 'dim';
}

export const CiscoSnapshot = forwardRef<CiscoSnapshotHandle, Props>(function CiscoSnapshot(
  {
    agents,
    preferences = DEFAULTS,
    selectedAgentId,
    onSelectedAgentIdChange,
    engine,
    ownsEngine,
    onAddTarget,
    onOpenSwitchMapper,
    onOpenMibImport,
    onOpenMibResolver,
  },
  ref,
) {
  const translate = useTranslate();
  const theme = useTheme();
  const filterRef = useRef<TextInput>(null);
  const [filter, setFilter] = useState('');
  const [probe, setProbe] = useState<CiscoSnapshotProbeResult | null>(null);
  const [status, setStatus] = useState<CiscoSnapshotOperationStatus | null>(null);
  const [snapshots, setSnapshots] = useState<CiscoSnapshotSummary[]>([]);
  const [diff, setDiff] = useState<CiscoSnapshotDiff | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const handleRef = useRef<string | null>(null);
  const agent = agents.find((candidate) => candidate.id === selectedAgentId);

  useEffect(() => {
    if (!agents.some((candidate) => candidate.id === selectedAgentId))
      onSelectedAgentIdChange(agents[0]?.id ?? '');
  }, [agents, onSelectedAgentIdChange, selectedAgentId]);

  const loadHistory = useCallback(async () => {
    if (!selectedAgentId) return;
    try {
      setSnapshots(await engine.tools.cisco.snapshots.list(selectedAgentId));
    } catch (caught) {
      if (ownsEngine()) setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [engine, ownsEngine, selectedAgentId]);
  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);
  useEffect(
    () => () => {
      if (pollRef.current) clearInterval(pollRef.current);
      handleRef.current = null;
    },
    [],
  );

  const runProbe = useCallback(async () => {
    if (!selectedAgentId || !ownsEngine()) return;
    setError(null);
    try {
      setProbe(await engine.tools.cisco.probe({ agentId: selectedAgentId }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [engine, ownsEngine, selectedAgentId]);

  const run = useCallback(async () => {
    if (
      !selectedAgentId ||
      !probe?.detection.isCiscoEnterprise ||
      !ownsEngine() ||
      status?.state === 'queued' ||
      status?.state === 'running'
    )
      return;
    setError(null);
    try {
      const handle = await engine.tools.cisco.start({
        agentId: selectedAgentId,
        saveSnapshot: true,
        maxRows: preferences.maxRows,
        sectionTimeoutMs: preferences.sectionTimeoutMs,
        snapshotRetention: preferences.snapshotRetention,
        enabledSections: preferences.enabledSections,
      });
      handleRef.current = handle.handleId;
      setStatus({
        handleId: handle.handleId,
        agentId: selectedAgentId,
        state: 'queued',
        startedAt: Date.now(),
      });
      if (pollRef.current) clearInterval(pollRef.current);
      pollRef.current = setInterval(() => {
        void engine.tools.cisco
          .status(handle.handleId)
          .then((next) => {
            if (handleRef.current !== handle.handleId || !next) return;
            setStatus(next);
            if (next.state !== 'queued' && next.state !== 'running') {
              if (pollRef.current) clearInterval(pollRef.current);
              pollRef.current = null;
              handleRef.current = null;
              void loadHistory();
            }
          })
          .catch((caught) => setError(caught instanceof Error ? caught.message : String(caught)));
      }, 500);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [engine, loadHistory, ownsEngine, preferences, probe, selectedAgentId, status?.state]);

  const cancel = useCallback(async () => {
    if (status?.state === 'queued' || status?.state === 'running')
      await engine.tools.cisco.cancel(status.handleId);
  }, [engine, status]);
  const compare = useCallback(async () => {
    if (snapshots.length < 2) return;
    try {
      setDiff(await engine.tools.cisco.diff(snapshots[1]!.id, snapshots[0]!.id));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [engine, snapshots]);
  const exportLatest = useCallback(async () => {
    if (!snapshots[0]) return;
    try {
      await shareText(
        await engine.tools.cisco.export(snapshots[0].id, 'json'),
        'cisco-snapshot.json',
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [engine, snapshots]);
  useImperativeHandle(
    ref,
    () => ({
      probe: runProbe,
      start: run,
      cancel,
      compare,
      exportLatest,
      focusFilter: () => filterRef.current?.focus(),
    }),
    [cancel, compare, exportLatest, run, runProbe],
  );

  const visibleSections = useMemo(
    () =>
      (status?.result?.sections ?? [])
        .filter(
          (section) =>
            preferences.enabledSections.includes(section.section) || section.section === 'identity',
        )
        .filter((section) => {
          const query = filter.trim().toLowerCase();
          return (
            !query ||
            section.section.includes(query) ||
            section.values.some((value) => JSON.stringify(value).toLowerCase().includes(query))
          );
        }),
    [filter, preferences.enabledSections, status?.result?.sections],
  );

  if (!agents.length)
    return (
      <Card>
        <SectionTitle>{translate('toolExports.ciscoTitle')}</SectionTitle>
        <Label>{translate('toolExports.ciscoNoTarget')}</Label>
        <Button title={translate('toolExports.addSnmpTarget')} onPress={onAddTarget} />
      </Card>
    );

  const isCisco = probe?.detection.isCiscoEnterprise === true;
  return (
    <Card>
      <Row style={styles.between}>
        <View style={styles.copy}>
          <SectionTitle>{translate('toolExports.ciscoTitle')}</SectionTitle>
          <Label tone="dim" size={10}>
            {translate('toolExports.ciscoProbeFirst')}
          </Label>
        </View>
        <Button
          title={translate('toolExports.addTarget')}
          small
          variant="ghost"
          onPress={onAddTarget}
        />
      </Row>
      <Row style={styles.wrap}>
        {agents.map((candidate) => (
          <Chip
            key={candidate.id}
            label={candidate.name}
            active={candidate.id === selectedAgentId}
            onPress={() => {
              onSelectedAgentIdChange(candidate.id);
              setProbe(null);
              setStatus(null);
            }}
          />
        ))}
      </Row>
      {agent ? (
        <Mono dim size={10}>
          {agent.name} — {agent.host}:{agent.port} · SNMP {agent.version}
        </Mono>
      ) : null}
      <Row style={styles.wrap}>
        <Button
          title={translate('toolExports.probeCisco')}
          small
          onPress={() => void runProbe()}
          disabled={!selectedAgentId}
        />
        <Button
          title={
            status?.state === 'running' || status?.state === 'queued'
              ? translate('toolExports.running')
              : translate('toolExports.runSnapshot')
          }
          small
          onPress={() => void run()}
          disabled={!isCisco || status?.state === 'running' || status?.state === 'queued'}
        />
        <Button
          title={translate('toolExports.cancel')}
          small
          variant="ghost"
          onPress={() => void cancel()}
          disabled={status?.state !== 'running' && status?.state !== 'queued'}
        />
        <Button
          title={translate('toolExports.compareHistory')}
          small
          variant="ghost"
          onPress={() => void compare()}
          disabled={snapshots.length < 2}
        />
        <Button
          title={translate('toolExports.exportJson')}
          small
          variant="ghost"
          onPress={() => void exportLatest()}
          disabled={!snapshots.length}
        />
      </Row>
      {!probe ? (
        <Label tone="dim" size={10}>
          {translate('toolExports.noProbeCisco')}
        </Label>
      ) : null}
      {probe && !isCisco ? (
        <Card style={styles.inner}>
          <SectionTitle>{translate('toolExports.notCiscoTitle')}</SectionTitle>
          <Label>
            {translate('toolExports.notCiscoHint', {
              kind: translate(
                probe.detection.vendor === 'non-cisco'
                  ? 'toolExports.nonCisco'
                  : 'toolExports.standardsOnly',
              ),
            })}
          </Label>
          <Button
            title={translate('toolExports.openSwitchMapper')}
            small
            onPress={onOpenSwitchMapper}
          />
        </Card>
      ) : null}
      {probe?.detection.isCiscoEnterprise ? (
        <Card style={styles.inner}>
          <SectionTitle>{translate('toolExports.capabilityProbe')}</SectionTitle>
          <View style={styles.wrap}>
            {probe.sections.map((item) => (
              <Pill
                key={item.section}
                text={`${item.section}: ${toolStateLabel(translate, item.state)}`}
                color={
                  item.state === 'supported'
                    ? theme.semantic.diff.added
                    : theme.semantic.diff.changed
                }
              />
            ))}
          </View>
        </Card>
      ) : null}
      {probe?.sections.some((item) => item.state === 'missing-mib') ? (
        <Card style={styles.inner}>
          <Label tone="warn" size={10}>
            {translate('toolExports.missingMibModules', {
              modules:
                [
                  ...new Set(
                    probe.sections
                      .filter((item) => item.state === 'missing-mib')
                      .flatMap((item) =>
                        item.sources.map((source) => source.module).filter(Boolean),
                      ),
                  ),
                ].join(', ') || translate('toolExports.noTextMetadata'),
            })}
          </Label>
          <Row style={styles.wrap}>
            <Button title={translate('toolExports.importMib')} small onPress={onOpenMibImport} />
            <Button
              title={translate('toolExports.resolveDependency')}
              small
              variant="ghost"
              onPress={onOpenMibResolver}
            />
            <Button
              title={translate('toolExports.signedPacks')}
              small
              variant="ghost"
              disabled
              onPress={() => undefined}
            />
          </Row>
          <Label tone="dim" size={10}>
            {translate('toolExports.signedPacksHint')}
          </Label>
        </Card>
      ) : null}
      {status ? (
        <Label tone="dim" size={10}>
          {translate('toolExports.operation', { state: toolStateLabel(translate, status.state) })}
          {status.error ? ` · ${status.error}` : ''}
        </Label>
      ) : null}
      {error ? (
        <Label tone="error" size={10}>
          {error}
        </Label>
      ) : null}
      <Field
        ref={filterRef}
        label={translate('toolExports.filterSections')}
        value={filter}
        onChangeText={setFilter}
      />
      <ScrollView style={styles.results} nestedScrollEnabled>
        {visibleSections.length ? (
          visibleSections.map((section) => (
            <Card key={section.section} style={styles.inner}>
              <Row style={styles.between}>
                <SectionTitle>{section.section}</SectionTitle>
                <Pill
                  text={toolStateLabel(translate, section.state)}
                  color={
                    theme.semantic.diff[
                      stateTone(section.state) === 'success'
                        ? 'added'
                        : stateTone(section.state) === 'error'
                          ? 'removed'
                          : 'changed'
                    ]
                  }
                />
              </Row>
              <Label tone="dim" size={9}>
                {translate('toolExports.sources', { sources: section.sources.join(', ') || '—' })}
                {section.truncated ? ` · ${translate('toolExports.truncated')}` : ''}
              </Label>
              {section.diagnostics.map((diagnostic, index) => (
                <Label
                  key={`${diagnostic.code}-${index}`}
                  tone={diagnostic.code === 'missing-mib' ? 'warn' : 'dim'}
                  size={9}
                >
                  {diagnostic.message}
                  {diagnostic.oid ? ` · OID ${diagnostic.oid}` : ''}
                </Label>
              ))}
              {section.values.slice(0, 100).map((value, index) => (
                <View
                  key={`${value.oid}-${value.index ?? index}`}
                  style={[styles.value, { borderBottomColor: theme.border }]}
                >
                  <Mono size={9}>
                    {value.name ?? value.oid} {value.index ? `[${value.index}]` : ''}:{' '}
                    {value.formattedValue ?? value.enumLabel ?? String(value.value)}
                  </Mono>
                  {preferences.includeRawOids ? (
                    <Mono dim size={8}>
                      {translate('toolExports.rawOid', { oid: value.oid })}
                      {value.rawHex ? ` · ${value.rawHex}` : ''} ·{' '}
                      {translate('toolExports.sourceOid', { oid: value.sourceOid })}
                    </Mono>
                  ) : null}
                </View>
              ))}
            </Card>
          ))
        ) : (
          <Label tone="dim" size={10}>
            {status?.result
              ? translate('toolExports.noSections')
              : translate('toolExports.runForSections')}
          </Label>
        )}
      </ScrollView>
      {snapshots.length ? (
        <Card style={styles.inner}>
          <SectionTitle>{translate('toolExports.history')}</SectionTitle>
          {snapshots.slice(0, 5).map((item) => (
            <Mono key={item.id} size={9}>
              {new Date(item.capturedAt).toLocaleString(activeLocale())} · {item.id} ·{' '}
              {Object.entries(item.sectionStates)
                .map(([key, value]) => `${key}:${toolStateLabel(translate, value)}`)
                .join(', ')}
            </Mono>
          ))}
        </Card>
      ) : null}
      {diff ? (
        <Card style={styles.inner}>
          <SectionTitle>{translate('toolExports.latestDiff')}</SectionTitle>
          <Label tone="dim" size={9}>
            {translate('toolExports.diffSummary', {
              structural: diff.structural.length,
              volatile: diff.volatile.length,
              capability: diff.support.length,
            })}
          </Label>
          {[...diff.structural, ...diff.support].slice(0, 100).map((item, index) => (
            <Mono key={`${item.section}-${item.key}-${index}`} size={9}>
              {toolStateLabel(translate, item.kind)}: {item.section} {item.key}
            </Mono>
          ))}
          {diff.volatile.slice(0, 100).map((item, index) => (
            <Mono key={`volatile-${item.section}-${item.key}-${index}`} size={9} dim>
              {item.section} {item.key}: {item.before?.value ?? '-'} {directionalGlyph('→')}{' '}
              {item.after?.value ?? '-'}
            </Mono>
          ))}
        </Card>
      ) : null}
    </Card>
  );
});

const styles = StyleSheet.create({
  between: { justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  inner: { gap: 6 },
  results: { maxHeight: 460, minHeight: 120 },
  value: { paddingVertical: 5, gap: 2, borderBottomWidth: StyleSheet.hairlineWidth },
});
