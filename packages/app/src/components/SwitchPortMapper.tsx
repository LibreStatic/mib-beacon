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
  EngineAPI,
  SwitchMapDiffRow,
  SwitchMapProbeResult,
  SwitchMapSnapshotSummary,
  SwitchMapOperationStatus,
} from '@mibbeacon/core/client';
import type { SwitchMapPreferences } from '../store';
import {
  Button,
  Card,
  DataTable,
  EmptyState,
  Label,
  Mono,
  Row,
  SearchField,
  Select,
  StatusPill,
  Text,
  Toolbar,
  useTheme,
  FocusScrollView,
} from '@mibbeacon/ui';
import { useTranslate } from '../i18n/context';

export interface SwitchPortMapperHandle {
  probe(): Promise<void>;
  start(): Promise<void>;
  cancel(): Promise<void>;
  compare(): Promise<void>;
  exportLatest(): Promise<void>;
  focusFilter(): void;
}

export const SwitchPortMapper = forwardRef<
  SwitchPortMapperHandle,
  {
    agents: AgentProfile[];
    preferences: SwitchMapPreferences;
    selectedAgentId: string;
    onSelectedAgentIdChange: (id: string) => void;
    engine: EngineAPI;
    ownsEngine: () => boolean;
    onAddTarget: () => void;
  }
>(function SwitchPortMapper(
  {
    agents,
    preferences,
    selectedAgentId,
    onSelectedAgentIdChange,
    engine,
    ownsEngine,
    onAddTarget,
  },
  ref,
) {
  const translate = useTranslate();
  const theme = useTheme();
  const filterRef = useRef<TextInput>(null);
  const [filter, setFilter] = useState('');
  const [probe, setProbe] = useState<SwitchMapProbeResult | null>(null);
  const [status, setStatus] = useState<SwitchMapOperationStatus | null>(null);
  const [snapshots, setSnapshots] = useState<SwitchMapSnapshotSummary[]>([]);
  const [diff, setDiff] = useState<SwitchMapDiffRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeHandleRef = useRef<string | null>(null);
  const agentId = selectedAgentId;
  const selectedAgent = agents.find((agent) => agent.id === agentId);

  useEffect(() => {
    if (!agents.some((agent) => agent.id === agentId)) onSelectedAgentIdChange(agents[0]?.id ?? '');
  }, [agentId, agents, onSelectedAgentIdChange]);

  const loadSnapshots = useCallback(async () => {
    if (!agentId) return;
    try {
      setSnapshots(await engine.tools.switchMap.snapshots.list(agentId));
    } catch (caught) {
      if (ownsEngine()) setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [agentId, engine, ownsEngine]);

  useEffect(() => {
    void loadSnapshots();
  }, [loadSnapshots]);

  useEffect(
    () => () => {
      if (pollRef.current) clearInterval(pollRef.current);
      activeHandleRef.current = null;
    },
    [],
  );

  const runProbe = useCallback(async () => {
    if (!agentId || !ownsEngine()) return;
    setError(null);
    try {
      setProbe(await engine.tools.switchMap.probe({ agentId }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [agentId, engine, ownsEngine]);

  const run = useCallback(async () => {
    if (!agentId || !ownsEngine() || status?.state === 'running' || status?.state === 'queued')
      return;
    setError(null);
    try {
      const handle = await engine.tools.switchMap.start({
        agentId,
        saveSnapshot: true,
        maxRows: preferences.maxRows,
        staleEvidenceThresholdMs: preferences.staleEvidenceThresholdMs,
        snapshotRetention: preferences.snapshotRetention,
      });
      activeHandleRef.current = handle.handleId;
      const initial: SwitchMapOperationStatus = {
        handleId: handle.handleId,
        agentId,
        state: 'queued',
        rowsCollected: 0,
        truncated: false,
        startedAt: Date.now(),
      };
      setStatus(initial);
      if (pollRef.current) clearInterval(pollRef.current);
      pollRef.current = setInterval(() => {
        void engine.tools.switchMap
          .status(handle.handleId)
          .then((next) => {
            if (activeHandleRef.current !== handle.handleId) return;
            if (!next) return;
            setStatus(next);
            if (next.state !== 'queued' && next.state !== 'running') {
              if (pollRef.current) clearInterval(pollRef.current);
              pollRef.current = null;
              activeHandleRef.current = null;
              void loadSnapshots();
            }
          })
          .catch((caught) => setError(caught instanceof Error ? caught.message : String(caught)));
      }, 500);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [agentId, engine, loadSnapshots, ownsEngine, preferences, status?.state]);

  const cancel = useCallback(async () => {
    if (!status || (status.state !== 'running' && status.state !== 'queued')) return;
    await engine.tools.switchMap.cancel(status.handleId);
  }, [engine, status]);

  const compare = useCallback(async () => {
    if (snapshots.length < 2) return;
    try {
      setDiff(await engine.tools.switchMap.diff(snapshots[1]!.id, snapshots[0]!.id));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [engine, snapshots]);

  const exportLatest = useCallback(async () => {
    const latest = snapshots[0];
    if (!latest) return;
    try {
      const message = await engine.tools.switchMap.export(latest.id, 'csv');
      await shareText(message, 'switch-map.csv');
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

  const rows = useMemo(() => {
    const result = status?.result?.normalized;
    const query = filter.trim().toLowerCase();
    return (result?.endpoints ?? [])
      .filter((endpoint) => preferences.includeLowConfidence || endpoint.confidence !== 'low')
      .filter(
        (endpoint) =>
          !query ||
          [
            endpoint.mac,
            endpoint.interfaceName,
            ...endpoint.ipAddresses,
            endpoint.neighbor?.systemName,
            endpoint.neighbor?.portId,
            endpoint.confidence,
          ]
            .filter(Boolean)
            .some((value) => String(value).toLowerCase().includes(query)),
      );
  }, [filter, preferences.includeLowConfidence, status?.result?.normalized]);

  if (agents.length === 0) {
    return (
      <Card>
        <EmptyState
          icon="server"
          title={translate('toolExports.switchTitle')}
          hint={translate('toolExports.switchNoAgent')}
          action={{
            label: translate('toolExports.addSnmpTarget'),
            icon: 'add',
            onPress: onAddTarget,
          }}
        />
      </Card>
    );
  }

  const busy = status?.state === 'running' || status?.state === 'queued';
  return (
    <View style={styles.root}>
      <Card style={styles.surface}>
        <Text accessibilityRole="header" style={[styles.heading, { color: theme.text }]}>
          {translate('toolExports.switchTitle')}
        </Text>
        <Text style={[styles.hint, { color: theme.textDim }]}>
          {translate('toolExports.switchHint')}
        </Text>
        <Row style={styles.fields}>
          <Select
            label={translate('toolsUi.target')}
            value={agentId || undefined}
            onChange={onSelectedAgentIdChange}
            style={styles.select}
            options={agents.map((agent) => ({ value: agent.id, label: agent.name }))}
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
        {selectedAgent ? (
          <Mono dim size={11}>
            {selectedAgent.name} — {selectedAgent.host}:{selectedAgent.port} · SNMP{' '}
            {selectedAgent.version}
          </Mono>
        ) : null}
        <Toolbar>
          <Button
            icon="play"
            title={busy ? translate('toolExports.running') : translate('toolExports.runAndSave')}
            onPress={() => void run()}
            disabled={!agentId || busy}
          />
          <Button
            icon="search"
            title={translate('toolExports.probe')}
            variant="quiet"
            onPress={() => void runProbe()}
            disabled={!agentId}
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
            title={translate('toolExports.compareLatest')}
            variant="quiet"
            onPress={() => void compare()}
            disabled={snapshots.length < 2}
          />
          <Button
            icon="export"
            title={translate('toolExports.exportCsv')}
            variant="quiet"
            onPress={() => void exportLatest()}
            disabled={!snapshots.length}
          />
        </Toolbar>
        {probe ? (
          <View style={styles.probe}>
            <Text accessibilityRole="header" style={[styles.subheading, { color: theme.text }]}>
              {translate('toolExports.capabilityProbe')}
            </Text>
            <View style={styles.wrap}>
              {Object.entries(probe.roots).map(([root, capability]) => (
                <StatusPill
                  key={root}
                  tone={capability.state === 'supported' ? 'success' : 'warning'}
                  label={`${root}: ${toolStateLabel(translate, capability.state)}`}
                />
              ))}
            </View>
          </View>
        ) : (
          <Label tone="dim" size={12}>
            {translate('toolExports.noProbe')}
          </Label>
        )}
        {status ? (
          <Label tone="dim" size={12}>
            {translate('toolExports.switchOperation', {
              state: toolStateLabel(translate, status.state),
              rows: status.rowsCollected,
            })}
            {status.truncated ? ` · ${translate('toolExports.truncated')}` : ''}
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
        label={translate('toolExports.filterEndpoints')}
        placeholder={translate('toolExports.filterEndpoints')}
        value={filter}
        onChangeText={setFilter}
      />
      <FocusScrollView style={styles.results} nestedScrollEnabled>
        {rows.length ? (
          <DataTable
            label={translate('toolExports.switchTitle')}
            rows={rows}
            rowKey={(endpoint) =>
              `${endpoint.vlanId ?? endpoint.vlanCandidates?.join('-') ?? '?'}:${endpoint.mac}`
            }
            virtualized={false}
            compactBelow={720}
            columns={[
              {
                key: 'mac',
                title: translate('toolsUi.mac'),
                flex: 1.4,
                mono: true,
                compact: 'title',
                text: (endpoint) => endpoint.mac,
              },
              {
                key: 'detail',
                title: translate('toolsUi.port'),
                flex: 3,
                compact: 'meta',
                text: (endpoint) => endpoint.interfaceName ?? '',
                render: (endpoint) => (
                  <View style={styles.cell}>
                    <Label size={12}>
                      {translate('toolExports.endpointLine', {
                        vlan:
                          endpoint.vlanId ??
                          (endpoint.vlanCandidates?.length
                            ? `? (${endpoint.vlanCandidates.join(', ')})`
                            : translate('toolExports.unknown')),
                        port:
                          endpoint.interfaceName ??
                          translate('toolExports.bridgePort', {
                            port: endpoint.bridgePort ?? translate('toolExports.unknown'),
                          }),
                        ips: endpoint.ipAddresses.join(', ') || '—',
                      })}
                    </Label>
                    <Mono dim size={11}>
                      {translate('toolExports.evidence', {
                        evidence: endpoint.evidence.join(', '),
                      })}
                      {endpoint.neighbor
                        ? ` · ${translate('toolExports.neighbor', { name: endpoint.neighbor.systemName ?? endpoint.neighbor.chassisId ?? endpoint.neighbor.portId ?? translate('toolExports.identified') })}`
                        : ''}
                    </Mono>
                    {endpoint.warnings?.map((warning) => (
                      <Label key={warning} tone="warn" size={11}>
                        {warning}
                      </Label>
                    ))}
                  </View>
                ),
              },
              {
                key: 'confidence',
                title: translate('toolsUi.confidence'),
                width: 110,
                compact: 'trailing',
                text: (endpoint) => toolStateLabel(translate, endpoint.confidence),
                render: (endpoint) => (
                  <StatusPill
                    tone={endpoint.confidence === 'high' ? 'success' : 'warning'}
                    label={toolStateLabel(translate, endpoint.confidence)}
                  />
                ),
              },
            ]}
          />
        ) : (
          <Label tone="dim" size={12}>
            {status?.result
              ? translate('toolExports.noEndpointMatch')
              : translate('toolExports.runToSee')}
          </Label>
        )}
      </FocusScrollView>
      {snapshots.length ? (
        <Label tone="dim" size={12}>
          {translate('toolExports.snapshots', {
            list: snapshots
              .slice(0, 5)
              .map(
                (snapshot) =>
                  `${new Date(snapshot.capturedAt).toLocaleString(activeLocale())} (${snapshot.rowCount})`,
              )
              .join(' · '),
          })}
        </Label>
      ) : null}
      {diff.length ? (
        <Card style={styles.surface}>
          <Text accessibilityRole="header" style={[styles.subheading, { color: theme.text }]}>
            {translate('toolExports.structuralDiff', { count: diff.length })}
          </Text>
          {diff.slice(0, 100).map((item, index) => (
            <Mono key={`${item.key}-${item.kind}-${index}`} size={11}>
              {toolStateLabel(translate, item.kind)}: {item.key}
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
  heading: { fontSize: 16, fontWeight: '600' },
  subheading: { fontSize: 15, fontWeight: '600' },
  hint: { fontSize: 13 },
  fields: { gap: 8 },
  select: { flexGrow: 1, flexShrink: 1, flexBasis: 200, maxWidth: 360 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  probe: { gap: 6 },
  results: { maxHeight: 460 },
  cell: { minWidth: 0, gap: 2 },
});
