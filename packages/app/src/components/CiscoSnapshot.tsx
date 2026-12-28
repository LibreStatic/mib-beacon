import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';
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
  EmptyState,
  Label,
  Mono,
  Row,
  SearchField,
  Section,
  Select,
  StatusPill,
  Text,
  useTheme,
  Toolbar,
  directionalGlyph,
  FocusScrollView,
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
        <EmptyState
          icon="server"
          title={translate('toolExports.ciscoTitle')}
          hint={translate('toolExports.ciscoNoTarget')}
          action={{
            label: translate('toolExports.addSnmpTarget'),
            icon: 'add',
            onPress: onAddTarget,
          }}
        />
      </Card>
    );

  const isCisco = probe?.detection.isCiscoEnterprise === true;
  const busy = status?.state === 'running' || status?.state === 'queued';
  const heading = (text: string) => (
    <Text accessibilityRole="header" style={[styles.subheading, { color: theme.text }]}>
      {text}
    </Text>
  );
  return (
    <View style={styles.root}>
      <Card style={styles.surface}>
        <Text accessibilityRole="header" style={[styles.heading, { color: theme.text }]}>
          {translate('toolExports.ciscoTitle')}
        </Text>
        <Text style={[styles.hint, { color: theme.textDim }]}>
          {translate('toolExports.ciscoProbeFirst')}
        </Text>
        <Row style={styles.fields}>
          <Select
            label={translate('toolsUi.target')}
            value={selectedAgentId || undefined}
            onChange={(id) => {
              if (id === selectedAgentId) return;
              onSelectedAgentIdChange(id);
              setProbe(null);
              setStatus(null);
            }}
            style={styles.select}
            options={agents.map((candidate) => ({ value: candidate.id, label: candidate.name }))}
          />
        </Row>
        <Row>
          <Button
            icon="add"
            title={translate('toolExports.addTarget')}
            small
            variant="quiet"
            onPress={onAddTarget}
          />
        </Row>
        {agent ? (
          <Mono dim size={11}>
            {agent.name} — {agent.host}:{agent.port} · SNMP {agent.version}
          </Mono>
        ) : null}
        <Toolbar>
          <Button
            icon="search"
            title={translate('toolExports.probeCisco')}
            variant={isCisco ? 'quiet' : 'primary'}
            onPress={() => void runProbe()}
            disabled={!selectedAgentId}
          />
          <Button
            icon="play"
            title={busy ? translate('toolExports.running') : translate('toolExports.runSnapshot')}
            variant={isCisco ? 'primary' : 'quiet'}
            onPress={() => void run()}
            disabled={!isCisco || busy}
          />
          <Button
            icon="stop"
            title={translate('toolExports.cancel')}
            variant="quiet"
            onPress={() => void cancel()}
            disabled={!busy}
          />
          <Button
            icon="history"
            title={translate('toolExports.compareHistory')}
            variant="quiet"
            onPress={() => void compare()}
            disabled={snapshots.length < 2}
          />
          <Button
            icon="export"
            title={translate('toolExports.exportJson')}
            variant="quiet"
            onPress={() => void exportLatest()}
            disabled={!snapshots.length}
          />
        </Toolbar>
        {!probe ? (
          <Label tone="dim" size={12}>
            {translate('toolExports.noProbeCisco')}
          </Label>
        ) : null}
        {probe && !isCisco ? (
          <View style={styles.block}>
            {heading(translate('toolExports.notCiscoTitle'))}
            <Label>
              {translate('toolExports.notCiscoHint', {
                kind: translate(
                  probe.detection.vendor === 'non-cisco'
                    ? 'toolExports.nonCisco'
                    : 'toolExports.standardsOnly',
                ),
              })}
            </Label>
            <View style={styles.wrap}>
              <Button
                title={translate('toolExports.openSwitchMapper')}
                small
                variant="quiet"
                onPress={onOpenSwitchMapper}
              />
            </View>
          </View>
        ) : null}
        {isCisco && probe ? (
          <View style={styles.block}>
            {heading(translate('toolExports.capabilityProbe'))}
            <View style={styles.wrap}>
              {probe.sections.map((item) => (
                <StatusPill
                  key={item.section}
                  tone={item.state === 'supported' ? 'success' : 'warning'}
                  label={`${item.section}: ${toolStateLabel(translate, item.state)}`}
                />
              ))}
            </View>
          </View>
        ) : null}
        {probe?.sections.some((item) => item.state === 'missing-mib') ? (
          <View style={styles.block}>
            <Label tone="warn" size={12}>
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
            <View style={styles.wrap}>
              <Button
                icon="import"
                title={translate('toolExports.importMib')}
                small
                variant="quiet"
                onPress={onOpenMibImport}
              />
              <Button
                title={translate('toolExports.resolveDependency')}
                small
                variant="quiet"
                onPress={onOpenMibResolver}
              />
              <Button
                title={translate('toolExports.signedPacks')}
                small
                variant="text"
                disabled
                onPress={() => undefined}
              />
            </View>
            <Label tone="dim" size={12}>
              {translate('toolExports.signedPacksHint')}
            </Label>
          </View>
        ) : null}
        {status ? (
          <Label tone="dim" size={12}>
            {translate('toolExports.operation', {
              state: toolStateLabel(translate, status.state),
            })}
            {status.error ? ` · ${status.error}` : ''}
          </Label>
        ) : null}
        {error ? (
          <Label tone="error" size={12}>
            {error}
          </Label>
        ) : null}
      </Card>
      <SearchField
        ref={filterRef}
        label={translate('toolExports.filterSections')}
        placeholder={translate('toolExports.filterSections')}
        value={filter}
        onChangeText={setFilter}
      />
      <FocusScrollView
        style={styles.results}
        contentContainerStyle={styles.root}
        nestedScrollEnabled
      >
        {visibleSections.length ? (
          visibleSections.map((section) => (
            <Section key={section.section} framed collapsible defaultOpen title={section.section}>
              <View style={styles.block}>
                <View style={styles.wrap}>
                  <StatusPill
                    tone={
                      stateTone(section.state) === 'success'
                        ? 'success'
                        : stateTone(section.state) === 'error'
                          ? 'danger'
                          : 'warning'
                    }
                    label={toolStateLabel(translate, section.state)}
                  />
                </View>
                <Label tone="dim" size={11}>
                  {translate('toolExports.sources', {
                    sources: section.sources.join(', ') || '—',
                  })}
                  {section.truncated ? ` · ${translate('toolExports.truncated')}` : ''}
                </Label>
                {section.diagnostics.map((diagnostic, index) => (
                  <Label
                    key={`${diagnostic.code}-${index}`}
                    tone={diagnostic.code === 'missing-mib' ? 'warn' : 'dim'}
                    size={11}
                  >
                    {diagnostic.message}
                    {diagnostic.oid ? ` · OID ${diagnostic.oid}` : ''}
                  </Label>
                ))}
                {section.values.slice(0, 100).map((value, index) => (
                  <View
                    key={`${value.oid}-${value.index ?? index}`}
                    style={[styles.value, { borderBottomColor: theme.components.divider }]}
                  >
                    <Mono size={11}>
                      {value.name ?? value.oid} {value.index ? `[${value.index}]` : ''}:{' '}
                      {value.formattedValue ?? value.enumLabel ?? String(value.value)}
                    </Mono>
                    {preferences.includeRawOids ? (
                      <Mono dim size={10}>
                        {translate('toolExports.rawOid', { oid: value.oid })}
                        {value.rawHex ? ` · ${value.rawHex}` : ''} ·{' '}
                        {translate('toolExports.sourceOid', { oid: value.sourceOid })}
                      </Mono>
                    ) : null}
                  </View>
                ))}
              </View>
            </Section>
          ))
        ) : (
          <Label tone="dim" size={12}>
            {status?.result
              ? translate('toolExports.noSections')
              : translate('toolExports.runForSections')}
          </Label>
        )}
      </FocusScrollView>
      {snapshots.length ? (
        <Card style={styles.surface}>
          {heading(translate('toolExports.history'))}
          {snapshots.slice(0, 5).map((item) => (
            <Mono key={item.id} size={11}>
              {new Date(item.capturedAt).toLocaleString(activeLocale())} ·{' '}
              {Object.entries(item.sectionStates)
                .map(([key, value]) => `${key}:${toolStateLabel(translate, value)}`)
                .join(', ')}
            </Mono>
          ))}
        </Card>
      ) : null}
      {diff ? (
        <Card style={styles.surface}>
          {heading(translate('toolExports.latestDiff'))}
          <Label tone="dim" size={11}>
            {translate('toolExports.diffSummary', {
              structural: diff.structural.length,
              volatile: diff.volatile.length,
              capability: diff.support.length,
            })}
          </Label>
          {[...diff.structural, ...diff.support].slice(0, 100).map((item, index) => (
            <Mono key={`${item.section}-${item.key}-${index}`} size={11}>
              {toolStateLabel(translate, item.kind)}: {item.section} {item.key}
            </Mono>
          ))}
          {diff.volatile.slice(0, 100).map((item, index) => (
            <Mono key={`volatile-${item.section}-${item.key}-${index}`} size={11} dim>
              {item.section} {item.key}: {item.before?.value ?? '-'} {directionalGlyph('→')}{' '}
              {item.after?.value ?? '-'}
            </Mono>
          ))}
        </Card>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { gap: 12, minWidth: 0 },
  surface: { gap: 12 },
  block: { gap: 8, paddingBottom: 8 },
  heading: { fontSize: 16, fontWeight: '600' },
  subheading: { fontSize: 15, fontWeight: '600' },
  hint: { fontSize: 13 },
  fields: { gap: 8 },
  select: { flexGrow: 1, flexShrink: 1, flexBasis: 200, maxWidth: 360 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  results: { maxHeight: 460 },
  value: { paddingVertical: 5, gap: 2, borderBottomWidth: 1 },
});
