import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { EngineInfo, PollSample, PortViewRow } from '@mibbeacon/core/client';
import { Button, Card, Chip, Label, Row, SectionTitle, useTheme } from '@mibbeacon/ui';
import { useEngine, useEngineOwnership } from '../engine-context';
import { useAppStore } from '../store';
import { refreshAgentProfiles, saveAgentProfile } from '../actions';
import { AgentProfileDialog } from '../components/AgentProfileDialog';
import type { ChartPngExport } from '../components/ToolLineChart';
import { agentPersistentCollectionsController } from '../agent-persistent-collections';
import { WorkspaceHeader } from '../components/WorkspaceHeader';
import { AgentCollectionRecovery } from '../components/AgentCollectionRecovery';
import { useResponsiveLayout } from '../responsive-context';
import { engineStartArbitration } from '../engine-start-arbitration';
import {
  agentDraftFromEditor,
  EMPTY_AGENT_EDITOR,
  type AgentEditorState,
} from '../agent-profile-form';
import {
  toolsCollectionStatusText,
  toolsPersistentCollectionsController,
} from '../tools-persistent-collections';
import { ToolsRefreshCoordinator } from '../tools-refresh-coordinator';
import { patternPersistentCollectionsController } from '../pattern-persistent-collections';
import {
  useRegisteredActionDispatcher,
  useRegisteredCatalogActions,
} from '../action-registry-react';
import { keyboardAction } from '../keyboard-action-catalog';
import { MonitoringExportWizard } from '../components/MonitoringExportWizard';
import type { PacketCaptureExportReader } from '../AppRoot';
import type { I18nInstance } from '../i18n';
import { useTranslate } from '../i18n/context';
import { SwitchPortMapper } from '../components/SwitchPortMapper';
import { CiscoSnapshot } from '../components/CiscoSnapshot';
import { useAutomationSurface } from '../components/AutomationSurface';
import { CompareTool, useCompareTool } from './tools/CompareTool';
import { DiscoveryTool, useDiscoveryTool } from './tools/DiscoveryTool';
import { GraphsTool, useGraphsTool } from './tools/GraphsTool';
import { PatternTracer } from './tools/PatternTracer';
import { portSeries, PortsTool, usePortsTool } from './tools/PortsTool';
import { ReachabilityTool, useReachabilityTool } from './tools/ReachabilityTool';
import { toggle, type RunToolStart, type ToolContext, type ToolSection } from './tools/shared';
import { useWatchesTool, WatchesTool } from './tools/WatchesTool';
import { useWorkflowTools } from './tools/workflows';

type TargetSetupSection = Extract<ToolSection, 'graphs' | 'compare' | 'ports' | 'cisco'>;
const SECTIONS: { key: ToolSection; label: string }[] = [
  { key: 'graphs', label: 'Graphs' },
  { key: 'watches', label: 'Watches' },
  { key: 'discovery', label: 'Discovery' },
  { key: 'compare', label: 'Compare' },
  { key: 'ports', label: 'Ports' },
  { key: 'switch-map', label: 'Switch map' },
  { key: 'cisco', label: 'Cisco snapshot' },
  { key: 'reachability', label: 'Ping / trace' },
  { key: 'exports', label: 'Exports' },
];
/** Tabs always on screen; the others are listed under More. */
const PRIMARY_SECTIONS = 5;
export function ToolsScreen({
  info,
  shareChartPng,
  saveFile,
  i18n,
}: {
  info: EngineInfo | null;
  shareChartPng?: (capture: ChartPngExport) => Promise<void>;
  saveFile?: (reader: PacketCaptureExportReader) => Promise<void>;
  i18n?: I18nInstance;
}) {
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  const translate = useTranslate();
  const { supportsSplitView } = useResponsiveLayout();
  const agents = useAppStore((state) => state.agentProfiles);
  const switchMapPreferences = useAppStore((state) => state.switchMapPreferences);
  const ciscoSnapshotPreferences = useAppStore((state) => state.ciscoSnapshotPreferences);
  const [section, setSection] = useState<ToolSection>('graphs');
  const [moreOpen, setMoreOpen] = useState(false);
  const persistent = useMemo(
    () => toolsPersistentCollectionsController(engine, ownsEngine),
    [engine, ownsEngine],
  );
  const refreshCoordinator = useMemo(() => new ToolsRefreshCoordinator(), []);
  const subscribePersistent = useCallback(
    (listener: () => void) => persistent.subscribe(listener),
    [persistent],
  );
  const persistentSnapshot = useSyncExternalStore(
    subscribePersistent,
    () => persistent.snapshot(),
    () => persistent.snapshot(),
  );
  const agentCollections = useMemo(
    () => agentPersistentCollectionsController(engine, ownsEngine),
    [engine, ownsEngine],
  );
  const agentCollectionSnapshot = useSyncExternalStore(
    agentCollections.subscribe,
    agentCollections.snapshot,
    agentCollections.snapshot,
  );
  const agentCollectionsBlocked = ['error-reverted', 'uncertain', 'conflict'].includes(
    agentCollectionSnapshot.phase,
  );
  const series = persistentSnapshot.polls;
  const watches = persistentSnapshot.watches;
  const charts = persistentSnapshot.charts;
  const patterns = useMemo(
    () => patternPersistentCollectionsController(engine, ownsEngine),
    [engine, ownsEngine],
  );
  const patternSnapshot = useSyncExternalStore(
    patterns.subscribe.bind(patterns),
    patterns.snapshot.bind(patterns),
    patterns.snapshot.bind(patterns),
  );
  const patternSessions = patternSnapshot.sessions;
  const runningPattern = patternSessions.find((session) => session.status === 'running');
  const patternHandle = runningPattern?.operationHandleId ?? null;
  const patternStopping =
    patternSnapshot.phase === 'updating' && patternSnapshot.active === 'pattern:cancel';
  const patternBlocked =
    patternSnapshot.readiness.phase !== 'ready' ||
    ['error-reverted', 'uncertain', 'conflict'].includes(patternSnapshot.phase);
  const [samples, setSamples] = useState<Record<string, PollSample[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [selectedSeries, setSelectedSeries] = useState<string[]>([]);
  const autoSelected = useRef(false);
  const [targetSetupSection, setTargetSetupSection] = useState<TargetSetupSection | null>(null);
  const [targetEditor, setTargetEditor] = useState<AgentEditorState>(EMPTY_AGENT_EDITOR);
  const [targetBusy, setTargetBusy] = useState(false);
  const [targetError, setTargetError] = useState<string | null>(null);
  const automation = useAutomationSurface('watch');

  const report = useCallback(
    (value: unknown) => {
      if (ownsEngine()) setError(value instanceof Error ? value.message : String(value));
    },
    [ownsEngine],
  );
  const runToolStart = useCallback(
    async (
      resource: string,
      start: () => Promise<{ handleId: string }>,
      cancel: (handleId: string) => Promise<unknown>,
      accept: (handleId: string) => void,
    ) => {
      const claim = engineStartArbitration.begin(engine, resource);
      try {
        const { handleId } = await start();
        await engineStartArbitration.accept(claim, handleId, ownsEngine, cancel, accept);
      } catch (caught) {
        if (engineStartArbitration.isCurrent(claim, ownsEngine)) report(caught);
      }
    },
    [engine, ownsEngine, report],
  );
  const openTargetSetup = (next: TargetSetupSection) => {
    if (targetSetupSection !== next) setTargetEditor(EMPTY_AGENT_EDITOR);
    setTargetError(null);
    setTargetSetupSection(next);
  };
  const cancelTargetSetup = () => {
    setTargetSetupSection(null);
    setTargetEditor(EMPTY_AGENT_EDITOR);
    setTargetError(null);
  };

  const context: ToolContext = { engine, ownsEngine, agents, report };
  const runStart: RunToolStart = runToolStart;
  const discovery = useDiscoveryTool(context, runStart, agentCollections);
  const compare = useCompareTool(context, runStart);
  const ports = usePortsTool(context, runStart);
  const reachability = useReachabilityTool(context, runStart);
  const watchesTool = useWatchesTool(context, persistent);
  const workflows = useWorkflowTools(context, section);
  const detailSeriesKey = portSeries(series, ports.agentId, ports.detail)
    .map((item) => item.id)
    .join('|');
  const { setSnapshots } = compare;

  const refresh = useCallback(async () => {
    await refreshCoordinator.run(
      async (isCurrent) => {
        const [collections, nextSnapshots] = await Promise.all([
          persistent.refresh('refresh', isCurrent),
          engine.ops.snapshots.list(),
        ]);
        const initial =
          autoSelected.current || selectedSeries.length
            ? []
            : collections.polls.slice(0, 1).map((item) => item.id);
        const ids = [
          ...new Set([
            ...selectedSeries,
            ...initial,
            ...collections.watches.map((watch) => watch.seriesId),
            ...(detailSeriesKey ? detailSeriesKey.split('|') : []),
          ]),
        ];
        await patterns.refresh(isCurrent);
        const nextSamples = Object.fromEntries(
          await Promise.all(
            ids.map(async (id) => [id, await engine.tools.polls.samples(id)] as const),
          ),
        );
        return { initial, nextSnapshots, nextSamples };
      },
      ownsEngine,
      ({ initial, nextSnapshots, nextSamples }) => {
        setSnapshots(nextSnapshots);
        if (initial.length) {
          autoSelected.current = true;
          setSelectedSeries((current) => (current.length ? current : initial));
        }
        setSamples(nextSamples);
      },
    );
  }, [
    detailSeriesKey,
    engine,
    ownsEngine,
    patterns,
    persistent,
    refreshCoordinator,
    selectedSeries,
    setSnapshots,
  ]);

  useEffect(() => {
    persistent.activate();
    patterns.activate();
    refreshCoordinator.activate();
    void refresh().catch(report);
    const off = engine.events.subscribe('tools', (event) => {
      if (!ownsEngine()) return;
      if (['sample', 'watch-alert', 'watch-clear', 'poll-error'].includes(event.kind))
        void refresh().catch(report);
      if (event.handleId === patternHandle) {
        if (event.kind === 'pattern-event') refreshCoordinator.invalidate();
        if (['done', 'error', 'pattern-finished'].includes(event.kind)) {
          void refresh().catch(report);
        }
      }
    });
    return () => {
      refreshCoordinator.dispose();
      off();
    };
  }, [
    engine,
    ownsEngine,
    patternHandle,
    persistent,
    patterns,
    refreshCoordinator,
    refresh,
    report,
  ]);

  const persistentBlocked =
    persistentSnapshot.readiness.phase !== 'ready' ||
    ['error-reverted', 'uncertain', 'conflict'].includes(persistentSnapshot.phase);
  const graphs = useGraphsTool(context, {
    persistent,
    patterns,
    series,
    charts,
    patternSessions,
    selected: selectedSeries,
    setSelected: setSelectedSeries,
    refresh,
  });
  const activeChartId = graphs.activeChartId;
  const activeChartName = charts.find((chart) => chart.id === activeChartId)?.name;
  const stopPattern = useCallback(() => {
    if (!patternHandle || patternStopping) return;
    void patterns.cancel(patternHandle, ownsEngine).catch(report);
  }, [ownsEngine, patternHandle, patternStopping, patterns, report]);

  const createTarget = async () => {
    if (!ownsEngine()) return;
    if (!targetSetupSection || targetBusy || agentCollectionsBlocked) return;
    setTargetBusy(true);
    setTargetError(null);
    try {
      const { profile: created } = await saveAgentProfile(
        engine,
        null,
        agentDraftFromEditor(targetEditor),
        ownsEngine,
      );
      if (!ownsEngine()) return;
      await refreshAgentProfiles(engine, ownsEngine);
      if (!ownsEngine()) return;
      if (targetSetupSection === 'graphs') graphs.setSeriesAgent(created.id);
      if (targetSetupSection === 'ports') ports.selectAgent(created.id);
      if (targetSetupSection === 'ports') workflows.setSwitchMapAgentId(created.id);
      if (targetSetupSection === 'cisco') workflows.setCiscoSnapshotAgentId(created.id);
      if (targetSetupSection === 'compare') compare.addTarget(created.id);
      useAppStore.getState().pushToast({ tone: 'success', message: 'Target added' });
      cancelTargetSetup();
    } catch (caught) {
      if (!ownsEngine()) return;
      setTargetEditor((current) => ({ ...current, community: '', authKey: '', privKey: '' }));
      const message = caught instanceof Error ? caught.message : String(caught);
      setTargetError(message);
      useAppStore.getState().pushToast({ tone: 'error', message });
    } finally {
      if (ownsEngine()) setTargetBusy(false);
    }
  };

  const {
    captureSwitchMapRef,
    captureCiscoSnapshotRef,
    workflowEngine,
    switchMapAgentId,
    setSwitchMapAgentId,
    ciscoSnapshotAgentId,
    setCiscoSnapshotAgentId,
    workflowCommandNotice,
    setWorkflowCommandNotice,
    startSwitchMapFromCommand,
    cancelSwitchMapFromCommand,
    compareSwitchMapFromCommand,
    exportSwitchMapFromCommand,
    focusSwitchMapFilterFromCommand,
    probeCiscoSnapshotFromCommand,
    startCiscoSnapshotFromCommand,
    cancelCiscoSnapshotFromCommand,
    compareCiscoSnapshotFromCommand,
    exportCiscoSnapshotFromCommand,
    focusCiscoSnapshotFilterFromCommand,
    switchMapStartAvailability,
    switchMapCancelAvailability,
    switchMapCompareAvailability,
    switchMapExportAvailability,
    switchMapFilterAvailability,
    ciscoSnapshotProbeAvailability,
    ciscoSnapshotStartAvailability,
    ciscoSnapshotCancelAvailability,
    ciscoSnapshotCompareAvailability,
    ciscoSnapshotExportAvailability,
    ciscoSnapshotFilterAvailability,
  } = workflows;

  // Command handlers reach the tools through this, so registrations stay stable while they change.
  const latest = useRef({ graphs, discovery, compare, ports, reachability });
  latest.current = { graphs, discovery, compare, ports, reachability };
  const reportActionError = useCallback((message: string) => setError(message), []);
  const dispatchAction = useRegisteredActionDispatcher(reportActionError);
  const toolActions = useMemo(
    () => [
      ...SECTIONS.map(({ key, label }) =>
        keyboardAction(`tools:show-${key}`, `Show Tools ${label}`, 'Tools', () => setSection(key)),
      ),
      keyboardAction(
        'tools:start-pattern',
        graphs.patternMode === 'active' ? 'Start pattern trace' : 'Annotate pattern history',
        'Tools',
        () => latest.current.graphs.startPattern(),
        {
          enabled: !selectedSeries.length
            ? { value: false, reason: 'Select at least one series first.' }
            : patternHandle
              ? { value: false, reason: 'A pattern trace is already running.' }
              : patternBlocked
                ? { value: false, reason: 'Pattern state is not ready for changes.' }
                : { value: true },
        },
      ),
      keyboardAction('tools:stop-pattern', 'Stop pattern trace', 'Tools', stopPattern, {
        enabled:
          patternHandle && !patternStopping && !patternBlocked
            ? { value: true }
            : { value: false, reason: 'No stoppable pattern trace is running.' },
        confirmation: { kind: 'remote', title: 'Stop pattern trace?' },
      }),
      keyboardAction(
        'tools:sample-now',
        'Sample selected series now',
        'Tools',
        () => latest.current.graphs.sampleNow(),
        {
          enabled: selectedSeries.length
            ? { value: true }
            : { value: false, reason: 'Select at least one poll series first.' },
        },
      ),
      keyboardAction('tools:add-series', 'Add a graph series', 'Tools', () => {
        setSection('graphs');
        latest.current.graphs.setAddOpen(
          section === 'graphs' ? !latest.current.graphs.addOpen : true,
        );
      }),
      keyboardAction(
        'tools:toggle-pause',
        graphs.allPaused ? 'Resume plotted series' : 'Pause plotted series',
        'Tools',
        () => latest.current.graphs.togglePause(),
        {
          enabled: persistentBlocked
            ? { value: false, reason: 'Saved Tools state is not ready for changes.' }
            : selectedSeries.length
              ? { value: true }
              : { value: false, reason: 'Select at least one poll series first.' },
        },
      ),
      keyboardAction(
        'tools:export-chart-png',
        'Export chart as PNG',
        'Tools',
        () => latest.current.graphs.exportPng(),
        {
          enabled:
            section === 'graphs' && selectedSeries.length
              ? { value: true }
              : { value: false, reason: 'Open Graphs and plot a series first.' },
        },
      ),
      keyboardAction(
        'tools:export-series-csv',
        'Export plotted series as CSV',
        'Tools',
        () => latest.current.graphs.exportCsv(latest.current.graphs.plotted),
        {
          enabled: selectedSeries.length
            ? { value: true }
            : { value: false, reason: 'Select at least one poll series first.' },
        },
      ),
      keyboardAction('tools:cycle-range', 'Change chart time range', 'Tools', () =>
        latest.current.graphs.cycleRange(),
      ),
      keyboardAction(
        'tools:save-chart',
        'Save selected chart',
        'Tools',
        () => latest.current.graphs.saveChart(false),
        {
          enabled: persistentBlocked
            ? { value: false, reason: 'Saved Tools state is not ready for changes.' }
            : selectedSeries.length
              ? { value: true }
              : { value: false, reason: 'Select at least one poll series first.' },
        },
      ),
      keyboardAction(
        'tools:save-chart-as',
        'Save chart as a new chart',
        'Tools',
        () => latest.current.graphs.saveChart(true),
        {
          enabled: persistentBlocked
            ? { value: false, reason: 'Saved Tools state is not ready for changes.' }
            : selectedSeries.length
              ? { value: true }
              : { value: false, reason: 'Select at least one poll series first.' },
        },
      ),
      keyboardAction(
        'tools:delete-chart',
        'Delete saved chart',
        'Tools',
        () => latest.current.graphs.deleteChart(),
        {
          enabled: activeChartName
            ? { value: true }
            : { value: false, reason: 'Open a saved chart first.' },
          confirmation: { kind: 'remote', title: 'Delete saved chart?' },
        },
      ),
      keyboardAction(
        'tools:start-discovery',
        'Start discovery',
        'Tools',
        () => latest.current.discovery.start(),
        {
          enabled: discovery.handle
            ? { value: false, reason: 'A discovery is already running.' }
            : discovery.credentialIds.length || discovery.communities.trim()
              ? { value: true }
              : { value: false, reason: 'Choose a saved credential or enter a community first.' },
        },
      ),
      keyboardAction(
        'tools:start-compare',
        'Start live comparison',
        'Tools',
        () => latest.current.compare.start(),
        {
          enabled: compare.handle
            ? { value: false, reason: 'A live comparison is already running.' }
            : compare.agentA && compare.agentB
              ? { value: true }
              : { value: false, reason: 'Choose two saved agents first.' },
        },
      ),
      keyboardAction(
        'tools:start-ports',
        'Load interface table',
        'Tools',
        () => latest.current.ports.start(),
        {
          enabled: ports.handle
            ? { value: false, reason: 'An interface load is already running.' }
            : ports.agentId
              ? { value: true }
              : { value: false, reason: 'Choose a saved agent first.' },
        },
      ),
      keyboardAction(
        'tools:start-switch-map',
        'Run and save switch map snapshot',
        'Tools',
        startSwitchMapFromCommand,
        { enabled: switchMapStartAvailability },
      ),
      keyboardAction(
        'tools:save-switch-map',
        'Save switch map snapshot',
        'Tools',
        startSwitchMapFromCommand,
        { enabled: switchMapStartAvailability },
      ),
      keyboardAction(
        'tools:compare-switch-map',
        'Compare latest switch map snapshots',
        'Tools',
        compareSwitchMapFromCommand,
        { enabled: switchMapCompareAvailability },
      ),
      keyboardAction(
        'tools:export-switch-map',
        'Export switch map CSV',
        'Tools',
        exportSwitchMapFromCommand,
        { enabled: switchMapExportAvailability },
      ),
      keyboardAction(
        'tools:focus-switch-map-filter',
        'Focus switch map filter',
        'Tools',
        focusSwitchMapFilterFromCommand,
        { enabled: switchMapFilterAvailability },
      ),
      keyboardAction(
        'tools:cancel-switch-map',
        'Cancel switch map collection',
        'Tools',
        cancelSwitchMapFromCommand,
        {
          enabled: switchMapCancelAvailability,
          confirmation: { kind: 'remote', title: 'Cancel switch map collection?' },
        },
      ),
      keyboardAction(
        'tools:probe-cisco-snapshot',
        'Probe Cisco snapshot capabilities',
        'Tools',
        probeCiscoSnapshotFromCommand,
        { enabled: ciscoSnapshotProbeAvailability },
      ),
      keyboardAction(
        'tools:start-cisco-snapshot',
        'Run and save Cisco snapshot',
        'Tools',
        startCiscoSnapshotFromCommand,
        { enabled: ciscoSnapshotStartAvailability },
      ),
      keyboardAction(
        'tools:compare-cisco-snapshot',
        'Compare Cisco snapshot history',
        'Tools',
        compareCiscoSnapshotFromCommand,
        { enabled: ciscoSnapshotCompareAvailability },
      ),
      keyboardAction(
        'tools:export-cisco-snapshot',
        'Export latest Cisco snapshot',
        'Tools',
        exportCiscoSnapshotFromCommand,
        { enabled: ciscoSnapshotExportAvailability },
      ),
      keyboardAction(
        'tools:focus-cisco-snapshot-filter',
        'Focus Cisco snapshot filter',
        'Tools',
        focusCiscoSnapshotFilterFromCommand,
        { enabled: ciscoSnapshotFilterAvailability },
      ),
      keyboardAction(
        'tools:cancel-cisco-snapshot',
        'Cancel Cisco snapshot',
        'Tools',
        cancelCiscoSnapshotFromCommand,
        {
          enabled: ciscoSnapshotCancelAvailability,
          confirmation: { kind: 'remote', title: 'Cancel Cisco snapshot?' },
        },
      ),
      keyboardAction(
        'tools:start-reachability',
        'Run reachability tool',
        'Tools',
        () => latest.current.reachability.start(),
        {
          enabled: reachability.handle
            ? { value: false, reason: 'A reachability operation is already running.' }
            : reachability.target.trim()
              ? { value: true }
              : { value: false, reason: 'Enter a host or address first.' },
          platforms: ['web', 'desktop'],
        },
      ),
      keyboardAction(
        'tools:cancel-discovery',
        'Cancel discovery',
        'Tools',
        () => latest.current.discovery.cancel(),
        {
          enabled: discovery.handle
            ? { value: true }
            : { value: false, reason: 'No discovery is running.' },
          confirmation: { kind: 'remote', title: 'Cancel discovery?' },
        },
      ),
      keyboardAction(
        'tools:cancel-compare',
        'Cancel live comparison',
        'Tools',
        () => latest.current.compare.cancel(),
        {
          enabled: compare.handle
            ? { value: true }
            : { value: false, reason: 'No live comparison is running.' },
          confirmation: { kind: 'remote', title: 'Cancel live comparison?' },
        },
      ),
      keyboardAction(
        'tools:cancel-ports',
        'Cancel interface load',
        'Tools',
        () => latest.current.ports.cancel(),
        {
          enabled: ports.handle
            ? { value: true }
            : { value: false, reason: 'No interface load is running.' },
          confirmation: { kind: 'remote', title: 'Cancel interface load?' },
        },
      ),
      keyboardAction(
        'tools:cancel-reachability',
        'Cancel reachability tool',
        'Tools',
        () => latest.current.reachability.cancel(),
        {
          enabled: reachability.handle
            ? { value: true }
            : { value: false, reason: 'No reachability operation is running.' },
          confirmation: { kind: 'remote', title: 'Cancel reachability operation?' },
        },
      ),
    ],
    [
      activeChartName,
      cancelCiscoSnapshotFromCommand,
      cancelSwitchMapFromCommand,
      ciscoSnapshotCancelAvailability,
      ciscoSnapshotCompareAvailability,
      ciscoSnapshotExportAvailability,
      ciscoSnapshotFilterAvailability,
      ciscoSnapshotProbeAvailability,
      ciscoSnapshotStartAvailability,
      compare.agentA,
      compare.agentB,
      compare.handle,
      compareCiscoSnapshotFromCommand,
      compareSwitchMapFromCommand,
      discovery.communities,
      discovery.credentialIds.length,
      discovery.handle,
      exportCiscoSnapshotFromCommand,
      exportSwitchMapFromCommand,
      focusCiscoSnapshotFilterFromCommand,
      focusSwitchMapFilterFromCommand,
      graphs.allPaused,
      graphs.patternMode,
      patternBlocked,
      patternHandle,
      patternStopping,
      persistentBlocked,
      ports.agentId,
      ports.handle,
      probeCiscoSnapshotFromCommand,
      reachability.handle,
      reachability.target,
      section,
      selectedSeries.length,
      startCiscoSnapshotFromCommand,
      startSwitchMapFromCommand,
      stopPattern,
      switchMapCancelAvailability,
      switchMapCompareAvailability,
      switchMapExportAvailability,
      switchMapFilterAvailability,
      switchMapStartAvailability,
    ],
  );
  useRegisteredCatalogActions('tools', toolActions);
  const commands = (id: `tools:${string}`) => void dispatchAction(id);
  const toggleSelected = (id: string) => setSelectedSeries((current) => toggle(current, id, 8));
  const openSetup = (next: TargetSetupSection) => () => openTargetSetup(next);
  const openSeriesSetup = () => {
    setSection('graphs');
    graphs.setAddOpen(true);
  };
  const monitorPort = (port: PortViewRow) =>
    void engine.tools.ports
      .monitor(ports.agentId, port.index, port.highCapacity)
      .then(async (created) => {
        setSelectedSeries(created.slice(0, 2).map((item) => item.id));
        ports.setDetail(port.index);
        await refresh();
      })
      .catch(report);
  const extraSections = SECTIONS.slice(PRIMARY_SECTIONS);
  const extraActive = extraSections.some((item) => item.key === section);
  const tab = (item: (typeof SECTIONS)[number]) => (
    <Chip
      key={item.key}
      label={item.label}
      active={section === item.key}
      onPress={() => commands(`tools:show-${item.key}`)}
    />
  );

  return (
    <View style={styles.root}>
      {supportsSplitView ? (
        <WorkspaceHeader
          title="Tools"
          subtitle="POLLS · GRAPHS · WATCHES · DISCOVERY · DIFF · PORTS · REACHABILITY · EXPORTS"
        />
      ) : null}
      <AgentCollectionRecovery engine={engine} owns={ownsEngine} />
      <View style={[styles.tabs, styles.tabContent, { borderBottomColor: t.border }]}>
        {SECTIONS.slice(0, PRIMARY_SECTIONS).map(tab)}
        <Chip
          label={`${translate('toolsUi.more')} ${moreOpen || extraActive ? '▴' : '▾'}`}
          active={extraActive}
          onPress={() => setMoreOpen((value) => !value)}
        />
        {moreOpen || extraActive ? extraSections.map(tab) : null}
      </View>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.content, section === 'graphs' ? styles.wide : null]}
        keyboardShouldPersistTaps="handled"
      >
        {error ? (
          <Card>
            <Label tone="error">{error}</Label>
            <Button title="Dismiss" small variant="ghost" onPress={() => setError(null)} />
          </Card>
        ) : null}
        {workflowCommandNotice ? (
          <Card>
            <Label>{workflowCommandNotice}</Label>
            <Button
              title="Dismiss"
              small
              variant="ghost"
              onPress={() => setWorkflowCommandNotice(null)}
            />
          </Card>
        ) : null}
        {persistentSnapshot.readiness.phase !== 'ready' ||
        persistentSnapshot.phase !== 'confirmed' ? (
          <Card>
            <Row style={styles.between}>
              <View style={{ flex: 1 }}>
                <SectionTitle>Saved tools state</SectionTitle>
                <Label
                  tone={
                    ['error-reverted', 'uncertain', 'conflict'].includes(
                      persistentSnapshot.phase,
                    ) || persistentSnapshot.readiness.phase === 'error'
                      ? 'error'
                      : 'dim'
                  }
                >
                  {toolsCollectionStatusText(persistentSnapshot)}
                </Label>
              </View>
              {persistentSnapshot.phase === 'error-reverted' ? (
                <>
                  <Button
                    title="Retry"
                    small
                    onPress={() => void persistent.retryFailed().catch(report)}
                  />
                  <Button
                    title="Acknowledge"
                    small
                    variant="ghost"
                    onPress={() => persistent.acknowledge()}
                  />
                </>
              ) : null}
              {persistentSnapshot.readiness.phase === 'error' ? (
                <Button
                  title="Retry load"
                  small
                  onPress={() => void persistent.load().catch(report)}
                />
              ) : null}
              {['uncertain', 'conflict'].includes(persistentSnapshot.phase) ? (
                <Button
                  title="Reconcile"
                  small
                  onPress={() => void persistent.reconcile().catch(report)}
                />
              ) : null}
            </Row>
          </Card>
        ) : null}
        {section === 'exports' ? (
          <MonitoringExportWizard
            engine={engine}
            ownsEngine={ownsEngine}
            saveFile={saveFile}
            i18n={i18n}
          />
        ) : null}
        {section === 'graphs' ? (
          <GraphsTool
            tool={graphs}
            context={context}
            persistent={persistent}
            persistentBlocked={persistentBlocked}
            patterns={patterns}
            series={series}
            charts={charts}
            selected={selectedSeries}
            onToggleSelected={toggleSelected}
            samples={samples}
            shareChartPng={shareChartPng}
            onAddTarget={openSetup('graphs')}
            commands={commands}
            tracer={
              <PatternTracer
                tool={graphs}
                context={context}
                patterns={patterns}
                selected={selectedSeries}
                patternHandle={patternHandle}
                patternStopping={patternStopping}
                patternBlocked={patternBlocked}
                onStart={() => commands('tools:start-pattern')}
                onStop={() => commands('tools:stop-pattern')}
              />
            }
          />
        ) : null}
        {section === 'watches' ? (
          <WatchesTool
            tool={watchesTool}
            context={context}
            persistent={persistent}
            persistentBlocked={persistentBlocked}
            series={series}
            watches={watches}
            samples={samples}
            automation={automation}
            onCreateSeries={openSeriesSetup}
          />
        ) : null}
        {section === 'discovery' ? (
          <DiscoveryTool
            tool={discovery}
            context={context}
            agentCollectionsBlocked={agentCollectionsBlocked}
            onStart={() => commands('tools:start-discovery')}
            onCancel={() => commands('tools:cancel-discovery')}
          />
        ) : null}
        {section === 'compare' ? (
          <CompareTool
            tool={compare}
            context={context}
            onAddTarget={openSetup('compare')}
            onStart={() => commands('tools:start-compare')}
            onCancel={() => commands('tools:cancel-compare')}
          />
        ) : null}
        {section === 'ports' ? (
          <PortsTool
            tool={ports}
            context={context}
            series={series}
            samples={samples}
            onAddTarget={openSetup('ports')}
            onStart={() => commands('tools:start-ports')}
            onCancel={() => commands('tools:cancel-ports')}
            onMonitor={monitorPort}
          />
        ) : null}
        {section === 'switch-map' ? (
          <SwitchPortMapper
            ref={captureSwitchMapRef}
            agents={agents}
            preferences={switchMapPreferences}
            selectedAgentId={switchMapAgentId}
            onSelectedAgentIdChange={setSwitchMapAgentId}
            engine={workflowEngine}
            ownsEngine={ownsEngine}
            onAddTarget={() => openTargetSetup('ports')}
          />
        ) : null}
        {section === 'cisco' ? (
          <CiscoSnapshot
            ref={captureCiscoSnapshotRef}
            agents={agents}
            preferences={ciscoSnapshotPreferences}
            selectedAgentId={ciscoSnapshotAgentId}
            onSelectedAgentIdChange={setCiscoSnapshotAgentId}
            engine={workflowEngine}
            ownsEngine={ownsEngine}
            onAddTarget={() => openTargetSetup('cisco')}
            onOpenSwitchMapper={() => setSection('switch-map')}
            onOpenMibImport={() => useAppStore.getState().setTab('mibs')}
            onOpenMibResolver={() => useAppStore.getState().setTab('settings')}
          />
        ) : null}
        {section === 'reachability' ? (
          <ReachabilityTool
            tool={reachability}
            onStart={() => commands('tools:start-reachability')}
            onCancel={() => commands('tools:cancel-reachability')}
          />
        ) : null}
      </ScrollView>
      <AgentProfileDialog
        visible={targetSetupSection !== null}
        editor={targetEditor}
        error={targetError}
        info={info}
        busy={targetBusy || agentCollectionsBlocked}
        title="Add an SNMP target"
        subtitle="Enter the SNMP target, credentials, and optional v3 security settings."
        submitTitle={
          targetSetupSection === 'compare' ? 'Save and add target' : 'Save and use target'
        }
        onEditorChange={setTargetEditor}
        onSubmit={() => void createTarget()}
        onClose={cancelTargetSetup}
      />
      {automation.dialogs}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minWidth: 0, minHeight: 0 },
  tabs: { flexGrow: 0, borderBottomWidth: 1 },
  tabContent: { flexDirection: 'row', flexWrap: 'wrap', padding: 8, gap: 6 },
  content: {
    padding: 12,
    gap: 10,
    paddingBottom: 48,
    maxWidth: 1100,
    width: '100%',
    alignSelf: 'center',
  },
  wide: { maxWidth: 1600 },
  between: { justifyContent: 'space-between', alignItems: 'center', gap: 8 },
});
