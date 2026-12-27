import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { EngineInfo, PollSample, PortViewRow } from '@mibbeacon/core/client';
import {
  Button,
  Card,
  Label,
  PageHeader,
  Row,
  SectionTitle,
  Tabs,
  Text,
  useTheme,
} from '@mibbeacon/ui';
import { useEngine, useEngineOwnership } from '../engine-context';
import { useAppStore } from '../store';
import { refreshAgentProfiles, saveAgentProfile } from '../actions';
import { AgentProfileDialog } from '../components/AgentProfileDialog';
import type { ChartPngExport } from '../components/ToolLineChart';
import { agentPersistentCollectionsController } from '../agent-persistent-collections';
import { AgentCollectionRecovery } from '../components/AgentCollectionRecovery';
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
import { ResponsivePage, useResponsiveLayout } from '../responsive-context';
import { SwitchPortMapper } from '../components/SwitchPortMapper';
import { CiscoSnapshot } from '../components/CiscoSnapshot';
import { useAutomationSurface } from '../components/AutomationSurface';
import { useWatchEditor } from '../components/useWatchEditor';
import { CompareTool, useCompareTool } from './tools/CompareTool';
import { DiscoveryTool, useDiscoveryTool } from './tools/DiscoveryTool';
import { GraphsTool, useGraphsTool } from './tools/GraphsTool';
import { PatternTracer } from './tools/PatternTracer';
import { portSeries, PortsTool, usePortsTool } from './tools/PortsTool';
import { ReachabilityTool, useReachabilityTool } from './tools/ReachabilityTool';
import { toolErrorText } from '../tool-error-text';
import { toggle, type RunToolStart, type ToolContext, type ToolSection } from './tools/shared';
import { TOOL_SECTIONS, ToolSectionList } from './tools/section-list';
import { useWatchesTool, WatchesTool } from './tools/WatchesTool';
import { useWorkflowTools } from './tools/workflows';

type TargetSetupSection = Extract<ToolSection, 'graphs' | 'compare' | 'ports' | 'cisco'>;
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
  const translate = useTranslate();
  const t = useTheme();
  const { mode } = useResponsiveLayout();
  const agents = useAppStore((state) => state.agentProfiles);
  const switchMapPreferences = useAppStore((state) => state.switchMapPreferences);
  const ciscoSnapshotPreferences = useAppStore((state) => state.ciscoSnapshotPreferences);
  const [section, setSection] = useState<ToolSection>('graphs');
  // Every tool shares this scroll view: without the reset, the next one opens halfway down.
  const detailScroll = useRef<ScrollView>(null);
  useEffect(() => detailScroll.current?.scrollTo({ y: 0, animated: false }), [section]);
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
  const watchEditor = useWatchEditor({
    watches,
    ready: persistentSnapshot.readiness.phase === 'ready',
    saving: ['queued', 'updating'].includes(persistentSnapshot.phase),
    show: () => setSection('watches'),
    load: watchesTool.edit,
    reset: watchesTool.openNew,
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
      useAppStore
        .getState()
        .pushToast({ tone: 'success', message: translate('toolScreens.targetAdded') });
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
      ...TOOL_SECTIONS.map(({ key, label }) =>
        keyboardAction(
          `tools:show-${key}`,
          translate('toolScreens.showTools', { label: translate(label) }),
          translate('toolScreens.tools'),
          () => setSection(key),
        ),
      ),
      keyboardAction(
        'tools:start-pattern',
        graphs.patternMode === 'active'
          ? translate('toolScreens.startPattern')
          : translate('toolScreens.annotateHistory'),
        translate('toolScreens.tools'),
        () => latest.current.graphs.startPattern(),
        {
          enabled: !selectedSeries.length
            ? { value: false, reason: translate('toolScreens.selectSeriesFirst') }
            : patternHandle
              ? { value: false, reason: translate('toolScreens.patternRunning') }
              : patternBlocked
                ? { value: false, reason: translate('toolScreens.patternNotReady') }
                : { value: true },
        },
      ),
      keyboardAction(
        'tools:stop-pattern',
        translate('toolScreens.stopPattern'),
        translate('toolScreens.tools'),
        stopPattern,
        {
          enabled:
            patternHandle && !patternStopping && !patternBlocked
              ? { value: true }
              : { value: false, reason: translate('toolScreens.noPattern') },
          confirmation: { kind: 'remote', title: translate('toolScreens.stopPatternConfirm') },
        },
      ),
      keyboardAction(
        'tools:sample-now',
        translate('toolScreens.sampleSelected'),
        translate('toolScreens.tools'),
        () => latest.current.graphs.sampleNow(),
        {
          enabled: selectedSeries.length
            ? { value: true }
            : { value: false, reason: translate('toolScreens.selectPollSeries') },
        },
      ),
      keyboardAction(
        'tools:add-series',
        translate('toolScreens.addGraphSeries'),
        translate('toolScreens.tools'),
        () => {
          setSection('graphs');
          latest.current.graphs.setAddOpen(
            section === 'graphs' ? !latest.current.graphs.addOpen : true,
          );
        },
      ),
      keyboardAction(
        'tools:toggle-pause',
        graphs.allPaused
          ? translate('toolScreens.resumeSeries')
          : translate('toolScreens.pauseSeries'),
        translate('toolScreens.tools'),
        () => latest.current.graphs.togglePause(),
        {
          enabled: persistentBlocked
            ? { value: false, reason: translate('toolScreens.savedStateNotReady') }
            : selectedSeries.length
              ? { value: true }
              : { value: false, reason: translate('toolScreens.selectPollSeries') },
        },
      ),
      keyboardAction(
        'tools:export-chart-png',
        translate('toolScreens.exportPngCmd'),
        translate('toolScreens.tools'),
        () => latest.current.graphs.exportPng(),
        {
          enabled:
            section === 'graphs' && selectedSeries.length
              ? { value: true }
              : { value: false, reason: translate('toolScreens.openGraphsFirst') },
        },
      ),
      keyboardAction(
        'tools:export-series-csv',
        translate('toolScreens.exportCsvCmd'),
        translate('toolScreens.tools'),
        () => latest.current.graphs.exportCsv(latest.current.graphs.plotted),
        {
          enabled: selectedSeries.length
            ? { value: true }
            : { value: false, reason: translate('toolScreens.selectPollSeries') },
        },
      ),
      keyboardAction(
        'tools:cycle-range',
        translate('toolScreens.changeRange'),
        translate('toolScreens.tools'),
        () => latest.current.graphs.cycleRange(),
      ),
      keyboardAction(
        'tools:save-chart',
        translate('toolScreens.saveSelectedChart'),
        translate('toolScreens.tools'),
        () => latest.current.graphs.saveChart(false),
        {
          enabled: persistentBlocked
            ? { value: false, reason: translate('toolScreens.savedStateNotReady') }
            : selectedSeries.length
              ? { value: true }
              : { value: false, reason: translate('toolScreens.selectPollSeries') },
        },
      ),
      keyboardAction(
        'tools:save-chart-as',
        translate('toolScreens.saveChartNew'),
        translate('toolScreens.tools'),
        () => latest.current.graphs.saveChart(true),
        {
          enabled: persistentBlocked
            ? { value: false, reason: translate('toolScreens.savedStateNotReady') }
            : selectedSeries.length
              ? { value: true }
              : { value: false, reason: translate('toolScreens.selectPollSeries') },
        },
      ),
      keyboardAction(
        'tools:delete-chart',
        translate('toolScreens.deleteSavedChart'),
        translate('toolScreens.tools'),
        () => latest.current.graphs.deleteChart(),
        {
          enabled: activeChartName
            ? { value: true }
            : { value: false, reason: translate('toolScreens.openSavedFirst') },
          confirmation: { kind: 'remote', title: translate('toolScreens.deleteSavedChartConfirm') },
        },
      ),
      keyboardAction(
        'tools:start-discovery',
        translate('toolScreens.startDiscovery'),
        translate('toolScreens.tools'),
        () => latest.current.discovery.start(),
        {
          enabled: discovery.handle
            ? { value: false, reason: translate('toolScreens.discoveryRunning') }
            : discovery.credentialIds.length || discovery.communities.trim()
              ? { value: true }
              : { value: false, reason: translate('toolScreens.credentialFirst') },
        },
      ),
      keyboardAction(
        'tools:edit-setup',
        translate('toolsUi.editSetup'),
        translate('toolScreens.tools'),
        () => {
          if (section === 'discovery') latest.current.discovery.setEditing(true);
          else latest.current.compare.setEditing(true);
        },
        {
          enabled:
            (section === 'discovery' && discovery.results.length) ||
            (section === 'compare' && compare.rows.length)
              ? { value: true }
              : { value: false, reason: translate('toolsUi.noFoldedSetup') },
        },
      ),
      keyboardAction(
        'tools:start-compare',
        translate('toolScreens.startCompare'),
        translate('toolScreens.tools'),
        () => latest.current.compare.start(),
        {
          enabled: compare.handle
            ? { value: false, reason: translate('toolScreens.compareRunning') }
            : compare.agentA && compare.agentB
              ? { value: true }
              : { value: false, reason: translate('toolScreens.twoAgentsFirst') },
        },
      ),
      keyboardAction(
        'tools:start-ports',
        translate('toolScreens.loadInterfaces'),
        translate('toolScreens.tools'),
        () => latest.current.ports.start(),
        {
          enabled: ports.handle
            ? { value: false, reason: translate('toolScreens.interfacesRunning') }
            : ports.agentId
              ? { value: true }
              : { value: false, reason: translate('toolScreens.agentFirst') },
        },
      ),
      keyboardAction(
        'tools:start-switch-map',
        translate('toolScreens.runSwitchMap'),
        translate('toolScreens.tools'),
        startSwitchMapFromCommand,
        { enabled: switchMapStartAvailability },
      ),
      keyboardAction(
        'tools:save-switch-map',
        translate('toolScreens.saveSwitchMap'),
        translate('toolScreens.tools'),
        startSwitchMapFromCommand,
        { enabled: switchMapStartAvailability },
      ),
      keyboardAction(
        'tools:compare-switch-map',
        translate('toolScreens.compareSwitchMap'),
        translate('toolScreens.tools'),
        compareSwitchMapFromCommand,
        { enabled: switchMapCompareAvailability },
      ),
      keyboardAction(
        'tools:export-switch-map',
        translate('toolScreens.exportSwitchMap'),
        translate('toolScreens.tools'),
        exportSwitchMapFromCommand,
        { enabled: switchMapExportAvailability },
      ),
      keyboardAction(
        'tools:focus-switch-map-filter',
        translate('toolScreens.focusSwitchMap'),
        translate('toolScreens.tools'),
        focusSwitchMapFilterFromCommand,
        { enabled: switchMapFilterAvailability },
      ),
      keyboardAction(
        'tools:cancel-switch-map',
        translate('toolScreens.cancelSwitchMap'),
        translate('toolScreens.tools'),
        cancelSwitchMapFromCommand,
        {
          enabled: switchMapCancelAvailability,
          confirmation: { kind: 'remote', title: translate('toolScreens.cancelSwitchMapConfirm') },
        },
      ),
      keyboardAction(
        'tools:probe-cisco-snapshot',
        translate('toolScreens.probeCisco'),
        translate('toolScreens.tools'),
        probeCiscoSnapshotFromCommand,
        { enabled: ciscoSnapshotProbeAvailability },
      ),
      keyboardAction(
        'tools:start-cisco-snapshot',
        translate('toolScreens.runCisco'),
        translate('toolScreens.tools'),
        startCiscoSnapshotFromCommand,
        { enabled: ciscoSnapshotStartAvailability },
      ),
      keyboardAction(
        'tools:compare-cisco-snapshot',
        translate('toolScreens.compareCisco'),
        translate('toolScreens.tools'),
        compareCiscoSnapshotFromCommand,
        { enabled: ciscoSnapshotCompareAvailability },
      ),
      keyboardAction(
        'tools:export-cisco-snapshot',
        translate('toolScreens.exportCisco'),
        translate('toolScreens.tools'),
        exportCiscoSnapshotFromCommand,
        { enabled: ciscoSnapshotExportAvailability },
      ),
      keyboardAction(
        'tools:focus-cisco-snapshot-filter',
        translate('toolScreens.focusCisco'),
        translate('toolScreens.tools'),
        focusCiscoSnapshotFilterFromCommand,
        { enabled: ciscoSnapshotFilterAvailability },
      ),
      keyboardAction(
        'tools:cancel-cisco-snapshot',
        translate('toolScreens.cancelCisco'),
        translate('toolScreens.tools'),
        cancelCiscoSnapshotFromCommand,
        {
          enabled: ciscoSnapshotCancelAvailability,
          confirmation: { kind: 'remote', title: translate('toolScreens.cancelCiscoConfirm') },
        },
      ),
      keyboardAction(
        'tools:start-reachability',
        translate('toolScreens.runReach'),
        translate('toolScreens.tools'),
        () => latest.current.reachability.start(),
        {
          enabled: reachability.handle
            ? { value: false, reason: translate('toolScreens.reachRunning') }
            : reachability.target.trim()
              ? { value: true }
              : { value: false, reason: translate('toolScreens.hostFirst') },
          platforms: ['web', 'desktop'],
        },
      ),
      keyboardAction(
        'tools:cancel-discovery',
        translate('toolScreens.cancelDiscovery'),
        translate('toolScreens.tools'),
        () => latest.current.discovery.cancel(),
        {
          enabled: discovery.handle
            ? { value: true }
            : { value: false, reason: translate('toolScreens.noDiscovery') },
          confirmation: { kind: 'remote', title: translate('toolScreens.cancelDiscoveryConfirm') },
        },
      ),
      keyboardAction(
        'tools:cancel-compare',
        translate('toolScreens.cancelCompare'),
        translate('toolScreens.tools'),
        () => latest.current.compare.cancel(),
        {
          enabled: compare.handle
            ? { value: true }
            : { value: false, reason: translate('toolScreens.noCompare') },
          confirmation: { kind: 'remote', title: translate('toolScreens.cancelCompareConfirm') },
        },
      ),
      keyboardAction(
        'tools:cancel-ports',
        translate('toolScreens.cancelInterfaces'),
        translate('toolScreens.tools'),
        () => latest.current.ports.cancel(),
        {
          enabled: ports.handle
            ? { value: true }
            : { value: false, reason: translate('toolScreens.noInterfaces') },
          confirmation: { kind: 'remote', title: translate('toolScreens.cancelInterfacesConfirm') },
        },
      ),
      keyboardAction(
        'tools:cancel-reachability',
        translate('toolScreens.cancelReach'),
        translate('toolScreens.tools'),
        () => latest.current.reachability.cancel(),
        {
          enabled: reachability.handle
            ? { value: true }
            : { value: false, reason: translate('toolScreens.noReach') },
          confirmation: { kind: 'remote', title: translate('toolScreens.cancelReachConfirm') },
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
      compare.rows.length,
      discovery.results.length,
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
      translate,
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
  // The phone strip holds every section; wider pages list them beside the open tool.
  const indexWidth = mode === 'expanded' ? 260 : mode === 'medium' ? 220 : 0;
  const active = TOOL_SECTIONS.find((item) => item.key === section)!;
  const openSection = (key: ToolSection) => commands(`tools:show-${key}`);
  return (
    <View style={styles.root}>
      <PageHeader title={translate('toolScreens.tools')}>
        {indexWidth ? null : (
          <Tabs
            stacked
            label={translate('toolScreens.chooseTool')}
            tabs={TOOL_SECTIONS.map(({ key, icon, label }) => ({
              key,
              icon,
              label: translate(label),
            }))}
            value={section}
            onChange={openSection}
          />
        )}
      </PageHeader>
      <AgentCollectionRecovery engine={engine} owns={ownsEngine} />
      <View
        style={[
          styles.body,
          indexWidth ? { borderTopColor: t.components.divider } : null,
          indexWidth ? styles.ruled : null,
        ]}
      >
        {indexWidth ? (
          // Android does not draw an end border on a scroll view, so the frame carries it.
          <View
            testID="tools-index"
            style={[styles.index, { width: indexWidth, borderEndColor: t.components.divider }]}
          >
            <ScrollView>
              <ToolSectionList selected={section} onSelect={openSection} />
            </ScrollView>
          </View>
        ) : null}
        <ResponsivePage reservedWidth={indexWidth}>
          <ScrollView
            ref={detailScroll}
            testID="tools-detail"
            style={styles.detail}
            contentContainerStyle={[styles.content, indexWidth ? styles.wide : null]}
            keyboardShouldPersistTaps="handled"
          >
            {indexWidth ? (
              <Text
                accessibilityRole="header"
                aria-level={2}
                style={[styles.heading, { color: t.text }]}
              >
                {translate(active.label)}
              </Text>
            ) : null}
            {error ? (
              <Card>
                <Label tone="error">{toolErrorText(error)}</Label>
                <Button
                  title={translate('toolScreens.dismiss')}
                  small
                  variant="ghost"
                  onPress={() => setError(null)}
                />
              </Card>
            ) : null}
            {workflowCommandNotice ? (
              <Card>
                <Label>{workflowCommandNotice}</Label>
                <Button
                  title={translate('toolScreens.dismiss')}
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
                    <SectionTitle>{translate('toolScreens.savedToolsState')}</SectionTitle>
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
                        title={translate('toolScreens.retry')}
                        small
                        onPress={() => void persistent.retryFailed().catch(report)}
                      />
                      <Button
                        title={translate('toolScreens.acknowledge')}
                        small
                        variant="ghost"
                        onPress={() => persistent.acknowledge()}
                      />
                    </>
                  ) : null}
                  {persistentSnapshot.readiness.phase === 'error' ? (
                    <Button
                      title={translate('toolScreens.retryLoad')}
                      small
                      onPress={() => void persistent.load().catch(report)}
                    />
                  ) : null}
                  {['uncertain', 'conflict'].includes(persistentSnapshot.phase) ? (
                    <Button
                      title={translate('toolScreens.reconcile')}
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
                editor={watchEditor}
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
        </ResponsivePage>
      </View>
      <AgentProfileDialog
        visible={targetSetupSection !== null}
        editor={targetEditor}
        error={targetError}
        info={info}
        busy={targetBusy || agentCollectionsBlocked}
        title={translate('toolScreens.addTarget')}
        subtitle={translate('toolScreens.addTargetHint')}
        submitTitle={
          targetSetupSection === 'compare'
            ? translate('toolScreens.saveAddTarget')
            : translate('toolScreens.saveUseTarget')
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
  root: { flex: 1, flexShrink: 1, minWidth: 0, minHeight: 0 },
  body: { flex: 1, flexShrink: 1, flexDirection: 'row', minHeight: 0 },
  ruled: { borderTopWidth: 1, marginTop: 8 },
  index: { flexGrow: 0, flexShrink: 0, borderEndWidth: 1 },
  detail: { flex: 1, minWidth: 0 },
  wide: { paddingHorizontal: 20 },
  heading: { fontSize: 18, fontWeight: '700' },
  content: { padding: 16, gap: 12, paddingBottom: 48 },
  between: { justifyContent: 'space-between', alignItems: 'center', gap: 8 },
});
