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
  Chip,
  Field,
  Label,
  Mono,
  Pill,
  Row,
  SectionTitle,
  useTheme,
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
        <SectionTitle>{translate('toolExports.switchTitle')}</SectionTitle>
        <Label>{translate('toolExports.switchNoAgent')}</Label>
        <Button title={translate('toolExports.addSnmpTarget')} onPress={onAddTarget} />
      </Card>
    );
  }

  return (
    <Card>
      <Row style={styles.between}>
        <View style={styles.copy}>
          <SectionTitle>{translate('toolExports.switchTitle')}</SectionTitle>
          <Label tone="dim" size={10}>
            {translate('toolExports.switchHint')}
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
        {agents.map((agent) => (
          <Chip
            key={agent.id}
            label={agent.name}
            active={agent.id === agentId}
            onPress={() => onSelectedAgentIdChange(agent.id)}
          />
        ))}
      </Row>
      {selectedAgent ? (
        <Mono dim size={10}>
          {selectedAgent.name} — {selectedAgent.host}:{selectedAgent.port} · SNMP{' '}
          {selectedAgent.version}
        </Mono>
      ) : null}
      <Row style={styles.wrap}>
        <Button
          title={translate('toolExports.probe')}
          small
          onPress={() => void runProbe()}
          disabled={!agentId}
        />
        <Button
          title={
            status?.state === 'running' || status?.state === 'queued'
              ? translate('toolExports.running')
              : translate('toolExports.runAndSave')
          }
          small
          onPress={() => void run()}
          disabled={!agentId || status?.state === 'running' || status?.state === 'queued'}
        />
        <Button
          title={translate('toolExports.cancel')}
          small
          variant="ghost"
          onPress={() => void cancel()}
          disabled={status?.state !== 'running' && status?.state !== 'queued'}
        />
        <Button
          title={translate('toolExports.compareLatest')}
          small
          variant="ghost"
          onPress={() => void compare()}
          disabled={snapshots.length < 2}
        />
        <Button
          title={translate('toolExports.exportCsv')}
          small
          variant="ghost"
          onPress={() => void exportLatest()}
          disabled={!snapshots.length}
        />
      </Row>
      {probe ? (
        <Card style={styles.innerCard}>
          <SectionTitle>{translate('toolExports.capabilityProbe')}</SectionTitle>
          <View style={styles.wrap}>
            {Object.entries(probe.roots).map(([root, capability]) => (
              <Pill
                key={root}
                text={`${root}: ${toolStateLabel(translate, capability.state)}`}
                color={
                  capability.state === 'supported'
                    ? theme.semantic.diff.added
                    : theme.semantic.diff.changed
                }
              />
            ))}
          </View>
        </Card>
      ) : (
        <Label tone="dim" size={10}>
          {translate('toolExports.noProbe')}
        </Label>
      )}
      {status ? (
        <Label tone="dim" size={10}>
          {translate('toolExports.switchOperation', {
            state: toolStateLabel(translate, status.state),
            rows: status.rowsCollected,
          })}
          {status.truncated ? ` · ${translate('toolExports.truncated')}` : ''}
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
        label={translate('toolExports.filterEndpoints')}
        value={filter}
        onChangeText={setFilter}
      />
      <ScrollView style={styles.results} nestedScrollEnabled>
        {rows.length ? (
          rows.map((endpoint) => (
            <View
              key={`${endpoint.vlanId ?? endpoint.vlanCandidates?.join('-') ?? '?'}:${endpoint.mac}`}
              style={[styles.endpoint, { borderBottomColor: theme.border }]}
            >
              <Row style={styles.between}>
                <Mono size={10}>{endpoint.mac}</Mono>
                <Pill
                  text={toolStateLabel(translate, endpoint.confidence)}
                  color={
                    endpoint.confidence === 'high'
                      ? theme.semantic.diff.added
                      : theme.semantic.diff.changed
                  }
                />
              </Row>
              <Label size={10}>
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
              <Mono dim size={9}>
                {translate('toolExports.evidence', { evidence: endpoint.evidence.join(', ') })}
                {endpoint.neighbor
                  ? ` · ${translate('toolExports.neighbor', { name: endpoint.neighbor.systemName ?? endpoint.neighbor.chassisId ?? endpoint.neighbor.portId ?? translate('toolExports.identified') })}`
                  : ''}
              </Mono>
              {endpoint.warnings?.map((warning) => (
                <Label key={warning} tone="warn" size={9}>
                  {warning}
                </Label>
              ))}
            </View>
          ))
        ) : (
          <Label tone="dim" size={10}>
            {status?.result
              ? translate('toolExports.noEndpointMatch')
              : translate('toolExports.runToSee')}
          </Label>
        )}
      </ScrollView>
      {snapshots.length ? (
        <Label tone="dim" size={10}>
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
        <Card style={styles.innerCard}>
          <SectionTitle>
            {translate('toolExports.structuralDiff', { count: diff.length })}
          </SectionTitle>
          {diff.slice(0, 100).map((item, index) => (
            <Mono key={`${item.key}-${item.kind}-${index}`} size={9}>
              {toolStateLabel(translate, item.kind)}: {item.key}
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
  innerCard: { gap: 6 },
  results: { maxHeight: 420, minHeight: 120 },
  endpoint: { paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, gap: 3 },
});
