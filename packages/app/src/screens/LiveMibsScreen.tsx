import { sentenceCase } from '../sentence-case';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import type { TextInput } from 'react-native';
import {
  FocusPressable,
  a11yState,
  Button,
  Chip,
  Dialog,
  EmptyState,
  Field,
  Icon,
  Label,
  Mono,
  PageHeader,
  Pill,
  Row,
  SearchField,
  SectionTitle,
  Select,
  StatusPill,
  Text,
  ThemedSwitch,
  useTheme,
  FocusFlatList,
  FocusScrollView,
  readerGroup,
  type StatusTone,
} from '@mibbeacon/ui';
import { editableVarbindValue, inferWireType, MibBeaconError } from '@mibbeacon/core/client';
import type {
  EngineInfo,
  AgentTarget,
  DecodedVarbind,
  LiveMibScanStatus,
  LiveMibSettings,
  LiveMibWorkflowCandidate,
  LiveMibWorkflowRequest,
  LiveMibWorkflowStatus,
  MibNodeDetail,
  MibNodeSummary,
  MibSearchHit,
} from '@mibbeacon/core/client';
import { useEngine, useEngineOwnership } from '../engine-context';
import { useAppStore } from '../store';
import { treeNodeName } from './browse-tree';
import { useResponsiveLayout } from '../responsive-context';
import { AgentCollectionRecovery } from '../components/AgentCollectionRecovery';
import { FileImportFlow } from '../components/FileImportFlow';
import { agentPersistentCollectionsController } from '../agent-persistent-collections';
import {
  beginLiveCellWrite,
  DEFAULT_LIVE_MIB_SETTINGS,
  failLiveCellWrite,
  getBooleanEnumValues,
  inferLiveMibEditor,
  markLiveCellUncertain,
  mergeLiveCellRemote,
  mismatchLiveCellWrite,
  rebaseLiveCellDraft,
  resolveLiveMibSettings,
  succeedLiveCellWrite,
  type LiveMibCellState,
} from '../live-mibs-model';
import {
  attachLiveMibMetadata,
  buildLiveMibDocumentGroups,
  createLiveMibMetadataLoader,
  liveMibInstanceKey,
  mergeLiveMibRows,
  valueText,
  type LiveMibGridRow,
} from '../live-mibs-grid';
import { useFileImportAdapter } from '../file-import-context';
import {
  bitIsSelected,
  mibRangeError,
  mibSizeError,
  sameEditedValue,
  toggleBitHex,
  varbindInputError,
} from '../mib-set-editor';
import { useTranslate } from '../i18n/context';
import { activeLocale } from '../i18n/runtime';
import { refreshAgentProfiles, saveAgentProfile } from '../actions';
import { AgentProfileDialog } from '../components/AgentProfileDialog';
import { FitScrollView } from '../components/FitScrollView';
import {
  useRegisteredActionDispatcher,
  useRegisteredCatalogActions,
} from '../action-registry-react';
import { keyboardAction } from '../keyboard-action-catalog';
import {
  agentDraftFromEditor,
  EMPTY_AGENT_EDITOR,
  type AgentEditorState,
} from '../agent-profile-form';
import { runLatestLiveMibScanRequest } from '../live-mibs-scan-request';
import { loadOwnedLiveMibTreeNode } from '../live-mib-tree-node';

type TreeCache = Record<string, MibNodeSummary[]>;

interface TreeRow {
  node: MibNodeSummary;
  depth: number;
}

/** Below this width a value stacks its cells instead of using table columns. */
const VALUE_TABLE_MIN_WIDTH = 520;
// Below this the panes no longer fit under the target step, and the page scrolls.
const SHORT_PAGE_HEIGHT = 280;
type LiveMibDocumentItem =
  | { kind: 'branch'; id: string; label: string; count: number; depth: number }
  | { kind: 'value'; id: string; depth: number; propertyKey: string; row: LiveMibGridRow };

const CONTROL_VARBINDS_EXAMPLE = '[{"oid":"…","type":"Integer","value":"4"}]';

function flattenTree(cache: TreeCache, expanded: Record<string, boolean>): TreeRow[] {
  const rows: TreeRow[] = [];
  const visit = (parent: string, depth: number) => {
    for (const node of cache[parent] ?? []) {
      rows.push({ node, depth });
      if (expanded[node.oid]) visit(node.oid, depth + 1);
    }
  };
  visit('', 0);
  return rows;
}

function targetForWorkspace(): AgentTarget | null {
  const state = useAppStore.getState();
  if (state.selectedAgentId) return { agentId: state.selectedAgentId };
  if (!state.agent.host.trim()) return null;
  return {
    agent: {
      host: state.agent.host.trim(),
      port: Number(state.agent.port) || 161,
      transport: state.agent.transport,
      version: state.agent.version,
      timeoutMs: Number(state.agent.timeoutMs) || 5_000,
      retries: Number(state.agent.retries) || 1,
      ...(state.agent.version === 'v3'
        ? {
            v3: {
              user: state.agent.v3.user,
              level: state.agent.v3.level,
              authProtocol: state.agent.v3.authProtocol,
              authKey: state.agent.v3.authKey,
              privProtocol: state.agent.v3.privProtocol,
              privKey: state.agent.v3.privKey,
              context: state.agent.v3.context,
            },
          }
        : { community: state.agent.community }),
    },
  };
}

export function LiveMibsScreen({
  info,
  createProfileRequest,
  onCreateProfileRequestHandled,
}: {
  info: EngineInfo | null;
  createProfileRequest: number;
  onCreateProfileRequestHandled: () => void;
}) {
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  const translate = useTranslate();
  const { mode } = useResponsiveLayout();
  const profiles = useAppStore((state) => state.agentProfiles);
  const selectedAgentId = useAppStore((state) => state.selectedAgentId);
  const adHocHost = useAppStore((state) => state.agent.host.trim());
  const requestedScopeOid = useAppStore((state) => state.liveMibScopeOid);
  const importBusy = useAppStore((state) => state.importBusy);
  const [settings, setSettings] = useState<LiveMibSettings>(DEFAULT_LIVE_MIB_SETTINGS);
  const [settingsAgentId, setSettingsAgentId] = useState<string | null | undefined>(undefined);
  const [profileEditor, setProfileEditor] = useState<AgentEditorState>(EMPTY_AGENT_EDITOR);
  const [pageHeight, setPageHeight] = useState<number | null>(null);
  const [profileEditorOpen, setProfileEditorOpen] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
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
  const [treeCache, setTreeCache] = useState<TreeCache>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [scope, setScope] = useState<MibNodeDetail | null>(null);
  const [treeSearch, setTreeSearch] = useState('');
  const treeSearchInput = useRef<TextInput>(null);
  const [treeSearchHits, setTreeSearchHits] = useState<MibSearchHit[]>([]);
  const [treeSearchPhase, setTreeSearchPhase] = useState<
    'idle' | 'debouncing' | 'searching' | 'opening' | 'error'
  >('idle');
  const [treeSearchError, setTreeSearchError] = useState<string | null>(null);
  const [rows, setRows] = useState<Map<string, LiveMibGridRow>>(new Map());
  const [scan, setScan] = useState<LiveMibScanStatus | null>(null);
  const [scanStarting, setScanStarting] = useState(false);
  const [autoRefreshPaused, setAutoRefreshPaused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const handleRef = useRef<string | null>(null);
  const scanRequestSequence = useRef(0);
  const startingRequestRef = useRef<number | null>(null);
  const treeSearchRequestSequence = useRef(0);
  const scanStateRef = useRef<LiveMibScanStatus['state'] | null>(null);
  const visibleOidsRef = useRef<string[]>([]);
  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: { item: LiveMibDocumentItem }[] }) => {
      visibleOidsRef.current = viewableItems
        .flatMap(({ item }) => (item.kind === 'value' ? [item.row.oid] : []))
        .filter(Boolean);
    },
  ).current;

  const openProfileEditor = useCallback(() => {
    setProfileEditor(EMPTY_AGENT_EDITOR);
    setProfileError(null);
    setProfileEditorOpen(true);
  }, []);

  const closeProfileEditor = useCallback(() => {
    if (profileBusy) return;
    setProfileEditorOpen(false);
    setProfileEditor(EMPTY_AGENT_EDITOR);
    setProfileError(null);
  }, [profileBusy]);

  useEffect(() => {
    if (createProfileRequest <= 0) return;
    openProfileEditor();
    onCreateProfileRequestHandled();
  }, [createProfileRequest, onCreateProfileRequestHandled, openProfileEditor]);

  const createProfile = async () => {
    if (!ownsEngine()) return;
    if (profileBusy || agentCollectionsBlocked) return;
    setProfileBusy(true);
    setProfileError(null);
    try {
      const { profile: created } = await saveAgentProfile(
        engine,
        null,
        agentDraftFromEditor(profileEditor),
        ownsEngine,
      );
      if (!ownsEngine()) return;
      await refreshAgentProfiles(engine, ownsEngine);
      if (!ownsEngine()) return;
      useAppStore.getState().selectAgentProfile(created);
      useAppStore
        .getState()
        .pushToast({ tone: 'success', message: translate('liveMibs.profileCreated') });
      setProfileEditorOpen(false);
      setProfileEditor(EMPTY_AGENT_EDITOR);
    } catch (caught) {
      if (!ownsEngine()) return;
      setProfileEditor((current) => ({
        ...current,
        community: '',
        authKey: '',
        privKey: '',
      }));
      const message = caught instanceof Error ? caught.message : String(caught);
      setProfileError(message);
      useAppStore.getState().pushToast({ tone: 'error', message });
    } finally {
      if (ownsEngine()) setProfileBusy(false);
    }
  };

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    void engine.mibs
      .tree()
      .then((root) => {
        if (ownsEngine()) setTreeCache({ '': root });
      })
      .catch(() => undefined);
  }, [engine, ownsEngine]);

  useEffect(() => {
    if (!requestedScopeOid) return;
    let active = true;
    void engine.mibs
      .node(requestedScopeOid)
      .then((detail) => {
        if (active && ownsEngine() && detail) setScope(detail);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [engine, ownsEngine, requestedScopeOid]);

  useEffect(() => {
    const previousHandle = handleRef.current;
    handleRef.current = null;
    scanRequestSequence.current += 1;
    startingRequestRef.current = null;
    setScanStarting(false);
    setAutoRefreshPaused(false);
    if (previousHandle) void engine.liveMibs.scan.cancel(previousHandle).catch(() => undefined);
    setRows(new Map());
    setScan(null);
    setError(null);
    visibleOidsRef.current = [];
  }, [engine, scope?.oid, selectedAgentId]);

  const changeTreeSearch = useCallback((query: string) => {
    treeSearchRequestSequence.current += 1;
    setTreeSearch(query);
    setTreeSearchHits([]);
    setTreeSearchError(null);
    setTreeSearchPhase(query.trim() ? 'debouncing' : 'idle');
  }, []);

  useEffect(() => {
    const query = treeSearch.trim();
    if (!query) return;
    const requestId = treeSearchRequestSequence.current;
    const timer = setTimeout(() => {
      if (treeSearchRequestSequence.current !== requestId) return;
      setTreeSearchPhase('searching');
      void engine.mibs
        .search(query, 60)
        .then((hits) => {
          if (!ownsEngine() || treeSearchRequestSequence.current !== requestId) return;
          setTreeSearchHits(hits);
          setTreeSearchPhase('idle');
        })
        .catch((caught: unknown) => {
          if (!ownsEngine() || treeSearchRequestSequence.current !== requestId) return;
          setTreeSearchError(caught instanceof Error ? caught.message : String(caught));
          setTreeSearchPhase('error');
        });
    }, 250);
    return () => clearTimeout(timer);
  }, [engine, ownsEngine, treeSearch]);

  const openTreeSearchHit = useCallback(
    async (hit: MibSearchHit) => {
      const requestId = treeSearchRequestSequence.current + 1;
      treeSearchRequestSequence.current = requestId;
      setTreeSearchPhase('opening');
      setTreeSearchError(null);
      try {
        const detail = await engine.mibs.node(hit.oid, hit.module);
        if (!ownsEngine() || treeSearchRequestSequence.current !== requestId) return;
        if (!detail) throw new Error(translate('liveMibs.objectGone', { oid: hit.oid }));
        setScope(detail);
        setTreeSearchPhase('idle');
      } catch (caught) {
        if (!ownsEngine() || treeSearchRequestSequence.current !== requestId) return;
        setTreeSearchError(caught instanceof Error ? caught.message : String(caught));
        setTreeSearchPhase('error');
      }
    },
    [engine, ownsEngine, translate],
  );

  useEffect(() => {
    let active = true;
    void Promise.all([
      engine.liveMibs.settings.get(),
      selectedAgentId ? engine.liveMibs.agentOverrides.get(selectedAgentId) : Promise.resolve(null),
    ])
      .then(([globalSettings, overrides]) => {
        if (!active) return;
        setSettings(resolveLiveMibSettings(globalSettings, overrides));
        setSettingsAgentId(selectedAgentId);
      })
      .catch((caught: unknown) => {
        if (!active) return;
        setSettingsAgentId(undefined);
        setError(caught instanceof Error ? caught.message : String(caught));
      });
    return () => {
      active = false;
    };
  }, [engine, selectedAgentId]);

  const metadataLoader = useMemo(
    () =>
      createLiveMibMetadataLoader({
        resolve: (oid) => engine.mibs.resolve(oid),
        node: (oid, module) => engine.mibs.node(oid, module),
      }),
    // A new scope reloads definitions, picking up modules imported meanwhile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [engine, scope],
  );

  const hydrateMetadata = useCallback(
    async (batch: DecodedVarbind[]) => {
      const entries = await metadataLoader(batch.map(({ oid }) => oid));
      if (ownsEngine() && entries.length) {
        setRows((current) => attachLiveMibMetadata(current, entries));
      }
    },
    [metadataLoader, ownsEngine],
  );

  useEffect(
    () =>
      engine.events.subscribe('live-mibs', (event) => {
        if (!ownsEngine()) return;
        if (!handleRef.current || event.handleId !== handleRef.current) return;
        if (event.kind === 'batch') {
          const batch = event.payload as DecodedVarbind[];
          setRows((current) => mergeLiveMibRows(current, batch));
          void hydrateMetadata(batch).catch(() => undefined);
        } else if (
          ['started', 'progress', 'done', 'partial', 'error', 'cancelled'].includes(event.kind)
        ) {
          setScan(event.payload as LiveMibScanStatus);
        }
      }),
    [engine, hydrateMetadata, ownsEngine],
  );

  // Reconcile authoritative terminal state if a reconnect drops a progress or
  // completion event. Row batches remain event-driven.
  useEffect(() => {
    if (!scan || !['started', 'running'].includes(scan.state)) return;
    const timer = setInterval(() => {
      const handleId = handleRef.current;
      if (!handleId) return;
      void engine.liveMibs.scan
        .status(handleId)
        .then((status) => {
          if (
            !ownsEngine() ||
            !status ||
            status.handleId !== handleId ||
            handleRef.current !== handleId
          )
            return;
          setScan(status);
        })
        .catch(() => undefined);
    }, 500);
    return () => clearInterval(timer);
  }, [engine, ownsEngine, scan]);

  useEffect(() => {
    scanStateRef.current = scan?.state ?? null;
  }, [scan?.state]);

  const startScan = useCallback(async () => {
    if (!ownsEngine()) return;
    if (startingRequestRef.current !== null) return;
    if (settingsAgentId !== selectedAgentId) {
      setError(translate('liveMibs.loadingSettings'));
      return;
    }
    const target = targetForWorkspace();
    if (!target) {
      setError(translate('liveMibs.chooseTarget'));
      return;
    }
    if (!scope) {
      setError(translate('liveMibs.chooseScope'));
      return;
    }
    const requestId = scanRequestSequence.current + 1;
    scanRequestSequence.current = requestId;
    startingRequestRef.current = requestId;
    setScanStarting(true);
    const previousHandle = handleRef.current;
    handleRef.current = null;
    setError(null);
    try {
      if (previousHandle) await engine.liveMibs.scan.cancel(previousHandle);
      if (!ownsEngine() || scanRequestSequence.current !== requestId) return;
      await runLatestLiveMibScanRequest<LiveMibScanStatus>({
        requestId,
        isCurrent: (candidate) => ownsEngine() && scanRequestSequence.current === candidate,
        currentHandle: () => handleRef.current,
        start: () =>
          engine.liveMibs.scan.start({
            ...target,
            scopeOid: scope.oid,
            concurrency: settings.scanConcurrency,
            includeReadOnly: settings.showReadOnly,
            maxInstances: settings.maxInstances,
            preferredOids: settings.refreshMode === 'adaptive' ? visibleOidsRef.current : undefined,
          }),
        status: (handleId) => engine.liveMibs.scan.status(handleId),
        cancel: (handleId) => engine.liveMibs.scan.cancel(handleId),
        acceptHandle: (handleId) => {
          if (ownsEngine()) handleRef.current = handleId;
        },
        acceptStatus: (status) => ownsEngine() && setScan(status),
      });
    } catch (cause) {
      if (ownsEngine() && scanRequestSequence.current === requestId)
        setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (ownsEngine() && startingRequestRef.current === requestId) {
        startingRequestRef.current = null;
        setScanStarting(false);
      }
    }
  }, [engine, ownsEngine, scope, selectedAgentId, settings, settingsAgentId, translate]);

  const stopScan = useCallback(async () => {
    if (!ownsEngine()) return;
    scanRequestSequence.current += 1;
    startingRequestRef.current = null;
    setScanStarting(false);
    if (settings.refreshMode !== 'manual') setAutoRefreshPaused(true);
    const handleId = handleRef.current;
    handleRef.current = null;
    setScan(null);
    if (!handleId) return;
    try {
      await engine.liveMibs.scan.cancel(handleId);
    } catch (caught) {
      if (ownsEngine()) setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [engine, ownsEngine, settings.refreshMode]);

  useEffect(() => {
    if (
      !scope ||
      settingsAgentId !== selectedAgentId ||
      settings.refreshMode === 'manual' ||
      autoRefreshPaused
    )
      return;
    void startScan();
    const timer = setInterval(() => {
      if (
        settings.pauseWhenHidden &&
        typeof document !== 'undefined' &&
        document.visibilityState === 'hidden'
      )
        return;
      if (!handleRef.current || !['started', 'running'].includes(scanStateRef.current ?? 'done'))
        void startScan();
    }, settings.refreshIntervalMs);
    return () => clearInterval(timer);
  }, [
    scope,
    settingsAgentId,
    selectedAgentId,
    settings.refreshMode,
    settings.refreshIntervalMs,
    settings.pauseWhenHidden,
    autoRefreshPaused,
    startScan,
  ]);

  useEffect(
    () => () => {
      if (handleRef.current)
        void engine.liveMibs.scan.cancel(handleRef.current).catch(() => undefined);
    },
    [engine],
  );

  const treeRows = useMemo(() => flattenTree(treeCache, expanded), [expanded, treeCache]);
  const dataRows = useMemo(
    () =>
      [...rows.values()].sort((left, right) =>
        left.oid.localeCompare(right.oid, undefined, { numeric: true }),
      ),
    [rows],
  );
  const busy = scan?.state === 'started' || scan?.state === 'running';
  const scanActive = scanStarting || busy;
  const resultsIncomplete =
    !!scan && ['done', 'partial'].includes(scan.state) && scan.count > dataRows.length;
  const reportActionError = useCallback(
    (message: string) => useAppStore.getState().pushToast({ tone: 'error', message }),
    [],
  );
  const dispatchAction = useRegisteredActionDispatcher(reportActionError);
  const liveMibActions = useMemo(
    () => [
      keyboardAction(
        'live-mibs:create-profile',
        translate('liveMibs.createAgent'),
        translate('liveMibs.title'),
        openProfileEditor,
        {
          enabled: agentCollectionsBlocked
            ? { value: false, reason: translate('liveMibs.profilesNotReady') }
            : { value: true },
          glyph: '+',
        },
      ),
      keyboardAction(
        'live-mibs:focus-search',
        translate('liveMibs.focusSearch'),
        translate('liveMibs.title'),
        () => treeSearchInput.current?.focus(),
      ),
      keyboardAction(
        'live-mibs:refresh',
        translate('liveMibs.refreshScope'),
        translate('liveMibs.title'),
        startScan,
        {
          enabled: scanActive
            ? { value: false, reason: translate('liveMibs.scanRunning') }
            : autoRefreshPaused
              ? { value: false, reason: translate('liveMibs.resumeFirst') }
              : scope && settingsAgentId === selectedAgentId
                ? { value: true }
                : { value: false, reason: translate('liveMibs.chooseAgentScope') },
        },
      ),
      keyboardAction(
        'live-mibs:stop-scan',
        translate('liveMibs.stopScan'),
        translate('liveMibs.title'),
        stopScan,
        {
          enabled: scanActive
            ? { value: true }
            : { value: false, reason: translate('liveMibs.noScan') },
        },
      ),
      keyboardAction(
        'live-mibs:resume-auto-refresh',
        translate('liveMibs.resumeRefresh'),
        translate('liveMibs.title'),
        () => setAutoRefreshPaused(false),
        {
          enabled: autoRefreshPaused
            ? { value: true }
            : { value: false, reason: translate('liveMibs.notPaused') },
        },
      ),
    ],
    [
      translate,
      agentCollectionsBlocked,
      autoRefreshPaused,
      openProfileEditor,
      scanActive,
      scope,
      selectedAgentId,
      settingsAgentId,
      startScan,
      stopScan,
    ],
  );
  useRegisteredCatalogActions('liveMibs', liveMibActions);

  const toggleTreeNode = async (node: MibNodeSummary) => {
    if (!ownsEngine()) return;
    let loadChildren = false;
    if (node.hasChildren) {
      const opening = !expanded[node.oid];
      setExpanded((current) => ({ ...current, [node.oid]: opening }));
      loadChildren = opening && !treeCache[node.oid];
    }
    const loaded = await loadOwnedLiveMibTreeNode(engine, node, loadChildren, ownsEngine);
    if (!loaded || !ownsEngine()) return;
    if (loaded.children) setTreeCache((current) => ({ ...current, [node.oid]: loaded.children! }));
    if (loaded.detail) setScope(loaded.detail);
  };

  const scanTone: StatusTone =
    scan?.state === 'error'
      ? 'danger'
      : autoRefreshPaused
        ? 'neutral'
        : resultsIncomplete || busy
          ? 'warning'
          : scan?.state === 'done'
            ? 'success'
            : 'neutral';
  const targetValue = selectedAgentId ?? (adHocHost ? '' : undefined);
  const hasTarget = targetValue !== undefined;
  const ready = hasTarget && Boolean(scope);
  // An open packet console on a rotated phone leaves less than the target step and the panes need.
  const scrolls = mode === 'compact' || (pageHeight !== null && pageHeight < SHORT_PAGE_HEIGHT);
  const treePane = (
    <View
      style={[
        styles.treePane,
        mode === 'medium' ? styles.mediumTreePane : null,
        mode === 'compact' ? styles.compactTreePane : null,
        { borderColor: t.components.divider, backgroundColor: t.surface },
      ]}
    >
      <View style={styles.paneHeader}>
        <StepTitle number={2} title={translate('liveMibs.stepScope')} />
        <Label tone="dim" size={10}>
          {treeSearch.trim()
            ? translate('liveMibs.catalogMatches', { count: treeSearchHits.length })
            : translate('liveMibs.visibleNodes', { count: treeRows.length })}
        </Label>
      </View>
      <View style={styles.treeSearchField}>
        <SearchField
          ref={treeSearchInput}
          label={translate('liveMibs.searchCatalog')}
          value={treeSearch}
          onChangeText={changeTreeSearch}
          placeholder={translate('liveMibs.searchPlaceholder')}
        />
      </View>
      {treeSearch.trim() && treeSearchPhase !== 'idle' ? (
        <View style={styles.treeSearchStatus}>
          {treeSearchPhase === 'debouncing' ||
          treeSearchPhase === 'searching' ||
          treeSearchPhase === 'opening' ? (
            <ActivityIndicator color={t.accent} size="small" />
          ) : null}
          <Label tone={treeSearchPhase === 'error' ? 'error' : 'dim'} size={10}>
            {treeSearchPhase === 'debouncing'
              ? translate('liveMibs.waitingTyping')
              : treeSearchPhase === 'searching'
                ? translate('liveMibs.searching')
                : treeSearchPhase === 'opening'
                  ? translate('liveMibs.openingScope')
                  : (treeSearchError ?? translate('liveMibs.searchFailed'))}
          </Label>
        </View>
      ) : null}
      {treeSearch.trim() ? (
        <FocusScrollView nestedScrollEnabled={scrolls} keyboardShouldPersistTaps="handled">
          {treeSearchHits.map((hit) => (
            <FocusPressable
              key={`${hit.module ?? ''}:${hit.oid}:${hit.matched}`}
              accessibilityRole="button"
              accessibilityLabel={translate('liveMibs.useAsScope', {
                name: hit.name,
                oid: hit.oid,
              })}
              {...a11yState({ selected: scope?.oid === hit.oid })}
              disabled={treeSearchPhase === 'opening'}
              onPress={() => void openTreeSearchHit(hit)}
              style={({ pressed }) => [
                styles.treeSearchResult,
                {
                  borderBottomColor: t.components.divider,
                  borderStartColor:
                    scope?.oid === hit.oid ? t.components.selected.border : 'transparent',
                  backgroundColor:
                    scope?.oid === hit.oid
                      ? t.components.selected.background
                      : pressed
                        ? t.components.hover.background
                        : 'transparent',
                },
              ]}
            >
              <View style={styles.treeSearchResultText}>
                <Text style={{ color: t.text, fontSize: 12, fontWeight: '600' }} numberOfLines={1}>
                  {hit.name}
                </Text>
                <Mono size={9}>{hit.oid}</Mono>
              </View>
              {hit.module ? <Pill text={hit.module} /> : null}
            </FocusPressable>
          ))}
          {treeSearchPhase === 'idle' && treeSearchHits.length === 0 ? (
            <EmptyState title={translate('liveMibs.noMatches')} />
          ) : null}
        </FocusScrollView>
      ) : (
        <FocusFlatList
          data={treeRows}
          nestedScrollEnabled={scrolls}
          keyExtractor={({ node }) => `${node.module ?? ''}:${node.oid}`}
          renderItem={({ item: { node, depth } }) => {
            const selected = scope?.oid === node.oid;
            const color = selected ? t.components.selected.foreground : t.text;
            return (
              <FocusPressable
                accessibilityRole="button"
                {...a11yState({ selected })}
                onPress={() =>
                  void toggleTreeNode(node).catch((caught) => {
                    if (ownsEngine())
                      setError(caught instanceof Error ? caught.message : String(caught));
                  })
                }
                style={({ pressed }) => [
                  styles.treeRow,
                  {
                    paddingStart: 6 + depth * 14,
                    borderStartColor: selected ? t.components.selected.border : 'transparent',
                    backgroundColor: selected
                      ? t.components.selected.background
                      : pressed
                        ? t.components.hover.background
                        : 'transparent',
                  },
                ]}
              >
                <View style={styles.chevron}>
                  {node.hasChildren ? (
                    <Icon
                      name={expanded[node.oid] ? 'chevron-down' : 'chevron-right'}
                      size={14}
                      color={selected ? t.components.selected.icon : t.textDim}
                    />
                  ) : null}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={{ color, fontSize: 13, fontWeight: selected ? '700' : '400' }}
                    numberOfLines={1}
                  >
                    {treeNodeName(node)}
                  </Text>
                  <Mono size={10}>{node.oid}</Mono>
                </View>
              </FocusPressable>
            );
          }}
          ListEmptyComponent={
            <View style={styles.liveMibImportEmpty}>
              <EmptyState
                title={translate('liveMibs.noNodes')}
                hint={translate('liveMibs.importToPopulate')}
              />
              <FileImportFlow busy={importBusy} />
            </View>
          }
        />
      )}
    </View>
  );

  const gridPane = (
    <View
      style={[
        styles.gridPane,
        mode === 'compact' ? styles.compactGridPane : styles.fillGridPane,
        { borderColor: t.components.divider, backgroundColor: t.bg },
      ]}
    >
      <View
        style={[
          styles.gridToolbar,
          mode === 'compact' ? styles.compactGridToolbar : null,
          { borderBottomColor: t.components.divider },
        ]}
      >
        <View style={mode === 'compact' ? null : styles.gridToolbarCopy}>
          <StepTitle number={3} title={translate('liveMibs.stepValues')} />
          <Label tone="dim" size={10}>
            {scope
              ? [
                  scope.name,
                  scope.oid,
                  translate('liveMibs.valueCount', { count: dataRows.length }),
                  translate('liveMibs.scanWorkers', { count: settings.scanConcurrency }),
                ].join(' · ')
              : translate('liveMibs.chooseFromTree')}
          </Label>
        </View>
        <Row style={[styles.wrap, mode === 'compact' ? styles.compactGridActions : null]}>
          <StatusPill
            label={translate(
              `liveMibs.scan_${
                autoRefreshPaused
                  ? 'paused'
                  : resultsIncomplete
                    ? 'incomplete'
                    : (scan?.state ?? 'idle')
              }`,
            )}
            tone={scanTone}
            dot
          />
          <Button
            icon={autoRefreshPaused ? 'play' : scanActive ? 'stop' : 'refresh'}
            variant="ghost"
            title={
              autoRefreshPaused
                ? translate('liveMibs.resume')
                : scanActive
                  ? translate('liveMibs.stop')
                  : translate('liveMibs.refresh')
            }
            small
            disabled={
              !scanActive && (!ready || (!autoRefreshPaused && settingsAgentId !== selectedAgentId))
            }
            onPress={() =>
              void dispatchAction(
                scanActive
                  ? 'live-mibs:stop-scan'
                  : autoRefreshPaused
                    ? 'live-mibs:resume-auto-refresh'
                    : 'live-mibs:refresh',
              )
            }
          />
        </Row>
      </View>
      {error ? (
        <View style={[styles.message, { backgroundColor: t.errorSoft }]}>
          <Label tone="error">{error}</Label>
        </View>
      ) : null}
      {scan?.errors.length ? (
        <View style={[styles.message, { backgroundColor: t.surfaceAlt }]}>
          <Label tone="warn">
            {translate('liveMibs.scanFailed', { count: scan.errors.length })}
          </Label>
        </View>
      ) : null}
      {scan?.truncated ? (
        <View style={[styles.message, { backgroundColor: t.surfaceAlt }]}>
          <Label tone="warn">{translate('snmp.scanTruncated', { count: scan.count })}</Label>
        </View>
      ) : null}
      {resultsIncomplete ? (
        <View style={[styles.message, { backgroundColor: t.surfaceAlt }]}>
          <Label tone="warn">
            {translate('liveMibs.missedValues', { count: scan.count - dataRows.length })}
          </Label>
        </View>
      ) : null}
      {busy && dataRows.length === 0 ? (
        <View style={styles.loading}>
          <ActivityIndicator color={t.accent} />
          <Label tone="dim">
            {translate('liveMibs.scanning', { name: scope?.name ?? translate('liveMibs.scope') })}
          </Label>
        </View>
      ) : null}
      <LiveMibDocumentTree
        rows={dataRows}
        settings={settings}
        target={targetForWorkspace()}
        now={now}
        nestedScrollEnabled={scrolls}
        busy={busy}
        ready={ready}
        onViewableItemsChanged={onViewableItemsChanged}
      />
    </View>
  );

  const targetStep = (
    <View style={[styles.agentStep, { borderBottomColor: t.components.divider }]}>
      <StepTitle number={1} title={translate('liveMibs.stepTarget')} />
      <View style={styles.agentBar}>
        <Select
          hideLabel
          style={styles.agentSelect}
          label={translate('snmp.agent')}
          placeholder={translate('liveMibs.noTarget')}
          disabled={!adHocHost && profiles.length === 0}
          value={targetValue}
          options={[
            ...(adHocHost ? [{ value: '', label: translate('liveMibs.adHoc') }] : []),
            ...profiles.map((profile) => ({ value: profile.id, label: profile.name })),
          ]}
          onChange={(id) =>
            useAppStore
              .getState()
              .selectAgentProfile(profiles.find((profile) => profile.id === id) ?? null)
          }
        />
        <Button
          icon="add"
          title={translate('liveMibs.newProfile')}
          variant={hasTarget ? 'quiet' : 'primary'}
          onPress={() => void dispatchAction('live-mibs:create-profile')}
        />
        {profiles.length === 0 && !adHocHost ? (
          <Label tone="dim" size={12}>
            {translate('liveMibs.noTargetHint')}
          </Label>
        ) : null}
      </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      <PageHeader title={translate('liveMibs.title')} />
      <AgentCollectionRecovery engine={engine} owns={ownsEngine} />
      {/* Three stacked steps are taller than a phone, so the page scrolls through them. The tree
          stays the same on every size: a rotation must not remount the panes and drop drafts. */}
      <FitScrollView
        style={styles.screen}
        contentContainerStyle={scrolls ? styles.compactContent : styles.fillContent}
        scrolls={scrolls}
        onLayout={(event) => setPageHeight(event.nativeEvent.layout.height)}
        keyboardShouldPersistTaps="handled"
      >
        {targetStep}
        <View
          style={
            mode === 'compact'
              ? styles.compactWorkspace
              : scrolls
                ? styles.shortWorkspace
                : styles.workspace
          }
        >
          {treePane}
          {gridPane}
        </View>
      </FitScrollView>
      <AgentProfileDialog
        visible={profileEditorOpen}
        editor={profileEditor}
        error={profileError}
        info={info}
        busy={profileBusy || agentCollectionsBlocked}
        title={translate('liveMibs.createAgent')}
        subtitle={translate('liveMibs.createAgentHint')}
        submitTitle={translate('liveMibs.createSelect')}
        onEditorChange={setProfileEditor}
        onSubmit={() => void createProfile()}
        onClose={closeProfileEditor}
      />
    </View>
  );
}

/** Heading of one step of the page, with its number in a circle. */
function StepTitle({ number, title }: { number: number; title: string }) {
  const t = useTheme();
  const translate = useTranslate();
  return (
    <View
      style={styles.step}
      {...readerGroup()}
      accessibilityRole="header"
      accessibilityLabel={`${translate('liveMibs.stepNumber', { number })}: ${title}`}
    >
      <View style={[styles.stepNumber, { backgroundColor: t.components.badge.background }]}>
        <Text
          maxFontSizeMultiplier={1.3}
          style={{ color: t.components.badge.foreground, fontSize: 12, fontWeight: '700' }}
        >
          {number}
        </Text>
      </View>
      <View style={styles.stepTitle}>
        <SectionTitle>{title}</SectionTitle>
      </View>
    </View>
  );
}

function LiveMibDocumentTree({
  rows,
  settings,
  target,
  now,
  nestedScrollEnabled,
  busy,
  ready,
  onViewableItemsChanged,
}: {
  rows: LiveMibGridRow[];
  settings: LiveMibSettings;
  target: AgentTarget | null;
  now: number;
  nestedScrollEnabled: boolean;
  busy: boolean;
  /** A target and a scope are chosen. */
  ready: boolean;
  onViewableItemsChanged: ({
    viewableItems,
  }: {
    viewableItems: { item: LiveMibDocumentItem }[];
  }) => void;
}) {
  const translate = useTranslate();
  const t = useTheme();
  const [branchOverrides, setBranchOverrides] = useState<Map<string, boolean>>(() => new Map());
  const [cellStates, setCellStates] = useState<Map<string, LiveMibCellState>>(() => new Map());
  const [width, setWidth] = useState(0);
  const wide = width >= VALUE_TABLE_MIN_WIDTH;
  const requestSequences = useRef<Map<string, number>>(new Map());
  const updateCell = useCallback(
    (oid: string, initialValue: string, updater: (current: LiveMibCellState) => LiveMibCellState) =>
      setCellStates((current) => {
        const next = new Map(current);
        const previous = next.get(oid) ?? {
          confirmedValue: initialValue,
          draftValue: initialValue,
          phase: 'fresh',
          requestId: 0,
        };
        next.set(oid, updater(previous));
        return next;
      }),
    [],
  );
  const allocateRequestId = useCallback((oid: string) => {
    const requestId = (requestSequences.current.get(oid) ?? 0) + 1;
    requestSequences.current.set(oid, requestId);
    return requestId;
  }, []);
  const isCollapsed = useCallback(
    (id: string, depth: number, count: number) =>
      branchOverrides.get(id) ?? (depth === 1 && count > settings.documentAutoCollapseThreshold),
    [branchOverrides, settings.documentAutoCollapseThreshold],
  );
  const items = useMemo(() => {
    const result: LiveMibDocumentItem[] = [];
    for (const module of buildLiveMibDocumentGroups(rows)) {
      result.push({
        kind: 'branch',
        id: module.id,
        label: module.name,
        count: module.objects.reduce((count, object) => count + object.rows.length, 0),
        depth: 0,
      });
      if (!isCollapsed(module.id, 0, module.objects.length)) {
        for (const object of module.objects) {
          result.push({
            kind: 'branch',
            id: object.id,
            label: object.name,
            count: object.rows.length,
            depth: 1,
          });
          if (!isCollapsed(object.id, 1, object.rows.length)) {
            for (const row of object.rows)
              result.push({
                kind: 'value',
                id: row.oid,
                depth: 2,
                propertyKey: liveMibInstanceKey(row),
                row,
              });
          }
        }
      }
    }
    return result;
  }, [isCollapsed, rows]);

  const toggle = (item: Extract<LiveMibDocumentItem, { kind: 'branch' }>) =>
    setBranchOverrides((current) => {
      const next = new Map(current);
      const currentValue =
        current.get(item.id) ??
        (item.depth === 1 && item.count > settings.documentAutoCollapseThreshold);
      next.set(item.id, !currentValue);
      return next;
    });

  const table = t.components.table;
  const headings = [
    { key: 'snmp.columnName', style: styles.nameColumn },
    { key: 'snmp.columnValue', style: styles.valueColumn },
    { key: 'snmp.columnType', style: styles.typeColumn },
  ] as const;
  return (
    <View
      style={styles.documentHost}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {wide && rows.length > 0 ? (
        <View
          style={[
            styles.tableHead,
            { backgroundColor: table.headerBackground, borderBottomColor: t.components.divider },
          ]}
        >
          {headings.map((heading) => (
            <Text
              key={heading.key}
              style={[styles.headText, heading.style, { color: table.headerForeground }]}
            >
              {translate(heading.key)}
            </Text>
          ))}
        </View>
      ) : null}
      <FocusFlatList
        data={items}
        nestedScrollEnabled={nestedScrollEnabled}
        keyExtractor={({ id }) => id}
        contentContainerStyle={styles.documentTree}
        onViewableItemsChanged={onViewableItemsChanged}
        extraData={wide}
        renderItem={({ item }) => {
          if (item.kind === 'branch') {
            const branchIsCollapsed = isCollapsed(item.id, item.depth, item.count);
            return (
              <FocusPressable
                accessibilityRole="button"
                {...a11yState({ expanded: !branchIsCollapsed })}
                accessibilityLabel={translate(
                  branchIsCollapsed ? 'liveMibs.expandBranch' : 'liveMibs.collapseBranch',
                  {
                    label: item.label,
                    values: translate('liveMibs.valueCount', { count: item.count }),
                  },
                )}
                onPress={() => toggle(item)}
                style={({ pressed }) => [
                  styles.documentBranch,
                  {
                    paddingStart: 8 + item.depth * 18,
                    borderBottomColor: t.components.divider,
                    backgroundColor: pressed ? t.components.hover.background : t.surface,
                  },
                ]}
              >
                <Icon
                  name={branchIsCollapsed ? 'chevron-right' : 'chevron-down'}
                  size={14}
                  color={t.accent}
                />
                <Text style={{ color: t.text, fontSize: 13, fontWeight: '700' }}>{item.label}</Text>
                <Label tone="dim" size={12}>
                  {item.count}
                </Label>
              </FocusPressable>
            );
          }
          return (
            <LiveMibRow
              row={item.row}
              propertyKey={item.propertyKey}
              wide={wide}
              cell={
                cellStates.get(item.row.oid) ?? {
                  confirmedValue: editableVarbindValue(item.row.value, item.row.metadata).value,
                  draftValue: editableVarbindValue(item.row.value, item.row.metadata).value,
                  phase: 'fresh',
                  requestId: 0,
                }
              }
              updateCell={updateCell}
              allocateRequestId={allocateRequestId}
              settings={settings}
              target={target}
              stale={now - item.row.updatedAt >= settings.staleAfterMs}
            />
          );
        }}
        ListEmptyComponent={
          !busy ? (
            <EmptyState
              icon="live"
              title={
                ready ? translate('liveMibs.noValues') : translate('liveMibs.chooseTargetFirst')
              }
              hint={
                ready ? translate('liveMibs.refreshOrEnable') : translate('liveMibs.valuesAppear')
              }
            />
          ) : null
        }
      />
    </View>
  );
}
function LiveMibRow({
  row,
  propertyKey,
  wide,
  cell,
  updateCell,
  allocateRequestId,
  settings,
  target,
  stale = false,
}: {
  row: LiveMibGridRow;
  propertyKey: string;
  wide: boolean;
  cell: LiveMibCellState;
  updateCell: (
    oid: string,
    initialValue: string,
    updater: (current: LiveMibCellState) => LiveMibCellState,
  ) => void;
  allocateRequestId: (oid: string) => number;
  settings: LiveMibSettings;
  target: AgentTarget | null;
  stale?: boolean;
}) {
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const adapter = useFileImportAdapter();
  const t = useTheme();
  const translate = useTranslate();
  const editable = editableVarbindValue(row.value, row.metadata);
  const confirmed = editable.value;
  const encoding = cell.encoding ?? editable.encoding;
  const wireType = inferWireType(row.metadata?.syntax, row.metadata?.textualConventionChain);
  const confirmedDisplay = valueText(row.value, settings.preferFormattedValues);
  const setCell = useCallback(
    (updater: (current: LiveMibCellState) => LiveMibCellState) =>
      updateCell(row.oid, confirmed, updater),
    [confirmed, row.oid, updateCell],
  );
  const nextRequestId = useCallback(() => allocateRequestId(row.oid), [allocateRequestId, row.oid]);
  const [workflow, setWorkflow] = useState<LiveMibWorkflowStatus | null>(null);
  const [workflowCandidates, setWorkflowCandidates] = useState<LiveMibWorkflowCandidate[]>([]);
  const [workflowSetupOpen, setWorkflowSetupOpen] = useState(false);
  const [workflowAdapter, setWorkflowAdapter] =
    useState<LiveMibWorkflowCandidate['id']>('direct-binary');
  const [blockOid, setBlockOid] = useState(row.oid);
  const [chunkSize, setChunkSize] = useState('512');
  const [controlVarbinds, setControlVarbinds] = useState('[]');
  const [tftpBindAddress, setTftpBindAddress] = useState('0.0.0.0');
  const [tftpPort, setTftpPort] = useState('69');
  const writable = /read-write|read-create|write-only/i.test(row.metadata?.access ?? '');
  const editor = inferLiveMibEditor(row.metadata ?? {});
  const presentedEditor =
    editor === 'boolean' && settings.booleanEditor === 'select' ? 'select' : editor;
  const booleanValues = row.metadata?.enumValues
    ? getBooleanEnumValues(row.metadata.enumValues)
    : null;
  const editorLabel = translate('liveMibs.editInstance', {
    name: row.metadata?.name ?? row.value.name ?? row.oid,
    propertyKey,
  });
  const validationError =
    mibRangeError(row.metadata, cell.draftValue) ??
    mibSizeError(row.metadata, cell.draftValue, encoding) ??
    varbindInputError({
      oid: row.oid,
      type: wireType,
      value: cell.draftValue,
      encoding,
    });

  useEffect(() => {
    let active = true;
    void engine.liveMibs.workflows
      .detect({
        syntax: row.metadata?.syntax,
        textualConventionChain: row.metadata?.textualConventionChain,
        module: row.metadata?.module,
        name: row.metadata?.name ?? row.value.name ?? row.oid,
      })
      .then((candidates) => {
        if (!active || !ownsEngine()) return;
        setWorkflowCandidates(candidates);
        if (candidates[0]) setWorkflowAdapter(candidates[0].id);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [engine, ownsEngine, row.metadata, row.oid, row.value.name]);

  useEffect(() => {
    setCell((current) => mergeLiveCellRemote(current, confirmed, editable.encoding));
  }, [confirmed, editable.encoding, setCell]);

  const submit = useCallback(
    async (draftOverride?: string) => {
      if (!target || !writable || cell.phase === 'updating') return;
      const submittedValue = draftOverride ?? cell.draftValue;
      const submittedError =
        mibRangeError(row.metadata, submittedValue) ??
        mibSizeError(row.metadata, submittedValue, encoding) ??
        varbindInputError({
          oid: row.oid,
          type: wireType,
          value: submittedValue,
          encoding,
        });
      if (submittedError) {
        setCell((current) => ({ ...current, phase: 'dirty', error: submittedError }));
        return;
      }
      const requestId = nextRequestId();
      // After a conflict the draft is applied over what the device holds now.
      const previous = cell.remoteValue ?? cell.confirmedValue;
      setCell((current) => beginLiveCellWrite(rebaseLiveCellDraft(current), requestId));
      try {
        const result = await engine.liveMibs.writeCell({
          ...target,
          varbind: { oid: row.oid, type: wireType, value: submittedValue, encoding },
          verify: settings.verifyWrites,
        });
        const device = editableVarbindValue(result.value, row.metadata).value;
        setCell((current) =>
          result.mismatch
            ? mismatchLiveCellWrite(current, requestId, device, translate('snmp.deviceDiffers'))
            : succeedLiveCellWrite(current, requestId, submittedValue),
        );
      } catch (cause) {
        if (cause instanceof MibBeaconError && cause.code === 'TIMEOUT') {
          setCell((current) => markLiveCellUncertain(current, requestId, cause.message));
          try {
            const [reconciled] = await engine.ops.get({ ...target, oids: [row.oid] });
            if (!reconciled || reconciled.isError) throw new Error(translate('liveMibs.noValue'));
            const device = editableVarbindValue(reconciled, row.metadata).value;
            if (sameEditedValue(device, submittedValue, encoding)) {
              setCell((current) => succeedLiveCellWrite(current, requestId, submittedValue));
            } else if (device === previous) {
              setCell((current) =>
                failLiveCellWrite(current, requestId, translate('snmp.setTimedOutUnchanged')),
              );
            } else {
              setCell((current) =>
                mismatchLiveCellWrite(current, requestId, device, translate('snmp.deviceDiffers')),
              );
            }
          } catch {
            setCell((current) =>
              markLiveCellUncertain(current, requestId, translate('snmp.setTimedOutUnknown')),
            );
          }
          return;
        }
        setCell((current) =>
          failLiveCellWrite(
            current,
            requestId,
            cause instanceof Error ? cause.message : String(cause),
          ),
        );
      }
    },
    [
      cell.confirmedValue,
      cell.draftValue,
      cell.phase,
      cell.remoteValue,
      encoding,
      engine,
      nextRequestId,
      row,
      setCell,
      settings,
      target,
      translate,
      wireType,
      writable,
    ],
  );

  useEffect(() => {
    if (settings.writeMode !== 'change' || cell.phase !== 'dirty') return;
    const timer = setTimeout(() => void submit(), settings.writeDebounceMs);
    return () => clearTimeout(timer);
  }, [cell.draftValue, cell.phase, settings.writeDebounceMs, settings.writeMode, submit]);

  const change = (draftValue: string) =>
    setCell((current) => ({ ...current, draftValue, phase: 'dirty', error: undefined }));
  const requestCommit = (draftOverride?: string) => {
    if (settings.writeMode === 'confirm') {
      setCell((current) => ({ ...current, phase: 'awaiting-confirmation' }));
    } else void submit(draftOverride);
  };

  const uploadBinary = async () => {
    if (!target) return;
    const acquired = await adapter.acquireFiles();
    if (acquired.status !== 'selected' || !acquired.files[0]) return;
    const file = acquired.files[0];
    let stagedId: string | null = null;
    try {
      if (
        row.metadata?.sizeRanges?.length &&
        !row.metadata.sizeRanges.some(
          ({ min, max }) => file.bytes.length >= min && file.bytes.length <= max,
        )
      )
        throw new Error(
          translate('liveMibs.sizeError', {
            ranges: row.metadata.sizeRanges
              .map(({ min, max }) => translate('liveMibs.sizeRange', { min, max }))
              .join(translate('liveMibs.or')),
          }),
        );
      const staged = await engine.liveMibs.uploads.create({
        name: file.name,
        byteLength: file.bytes.length,
        agentId: useAppStore.getState().selectedAgentId ?? undefined,
      });
      stagedId = staged.id;
      for (let offset = 0; offset < file.bytes.length; offset += 64 * 1024) {
        const chunk = file.bytes.slice(offset, offset + 64 * 1024);
        await engine.liveMibs.uploads.append(staged.id, offset, bytesToBase64(chunk));
      }
      await engine.liveMibs.uploads.complete(staged.id);
      let workflowRequest: LiveMibWorkflowRequest;
      if (workflowAdapter === 'direct-binary') {
        workflowRequest = {
          ...target,
          adapterId: workflowAdapter,
          uploadId: staged.id,
          direct: {
            oid: row.oid,
            type: inferWireType(row.metadata?.syntax) === 'Opaque' ? 'Opaque' : 'OctetString',
          },
        };
      } else if (workflowAdapter === 'timed-block-stream') {
        workflowRequest = {
          ...target,
          adapterId: workflowAdapter,
          uploadId: staged.id,
          block: {
            blockOid,
            chunkSize: Number(chunkSize) || 512,
            type: inferWireType(row.metadata?.syntax) === 'Opaque' ? 'Opaque' : 'OctetString',
            eof: 'empty',
          },
        };
      } else {
        const parsed = JSON.parse(controlVarbinds) as LiveMibWorkflowRequest['controlVarbinds'];
        if (!Array.isArray(parsed) || parsed.length === 0)
          throw new Error(translate('liveMibs.ciscoNeedsVarbind'));
        workflowRequest = {
          ...target,
          adapterId: workflowAdapter,
          uploadId: staged.id,
          controlVarbinds: parsed,
          managedTransfer: {
            bindAddress: tftpBindAddress.trim() || '0.0.0.0',
            port: Number(tftpPort) || 69,
          },
        };
      }
      setWorkflowSetupOpen(false);
      const { handleId } = await engine.liveMibs.workflows.start(workflowRequest);
      let status = await engine.liveMibs.workflows.status(handleId);
      while (status && !['done', 'error', 'cancelled'].includes(status.state)) {
        setWorkflow(status);
        await new Promise((resolve) => setTimeout(resolve, 100));
        status = await engine.liveMibs.workflows.status(handleId);
      }
      setWorkflow(status);
      if (status?.state === 'done') setCell((current) => ({ ...current, phase: 'success' }));
      else if (status?.message)
        setCell((current) =>
          failLiveCellWrite(
            current,
            current.requestId,
            status?.message ?? translate('liveMibs.workflowFailed'),
          ),
        );
    } catch (cause) {
      setCell((current) =>
        failLiveCellWrite(
          current,
          current.requestId,
          cause instanceof Error ? cause.message : String(cause),
        ),
      );
    } finally {
      if (stagedId) await engine.liveMibs.uploads.dispose(stagedId).catch(() => undefined);
    }
  };

  const useRemoteValue = () => {
    if (cell.remoteValue === undefined) return;
    setCell((current) => ({
      confirmedValue: current.remoteValue!,
      draftValue: current.remoteValue!,
      phase: 'fresh',
      requestId: current.requestId,
      encoding: current.encoding,
    }));
  };

  const phase = stale && cell.phase === 'fresh' ? 'stale' : cell.phase;
  const phaseTone: StatusTone =
    phase === 'error-reverted' || phase === 'conflict'
      ? 'danger'
      : phase === 'mismatch' || phase === 'uncertain' || phase === 'updating'
        ? 'warning'
        : phase === 'success'
          ? 'success'
          : 'neutral';
  const objectName = row.metadata?.name ?? row.value.name?.split('.')[0] ?? row.oid;
  return (
    <View
      style={[
        styles.documentValue,
        wide ? styles.documentValueWide : null,
        { borderBottomColor: t.components.divider, backgroundColor: t.bg },
      ]}
    >
      <View style={[styles.nameCell, wide ? styles.nameColumn : null]}>
        <Text style={[styles.instance, { color: t.text }]}>{`${objectName}.${propertyKey}`}</Text>
        <Mono size={10}>{row.oid}</Mono>
      </View>
      <View style={[styles.valueEditor, wide ? styles.valueColumn : null]}>
        {!writable ? (
          <View style={[styles.readOnlyValue, { backgroundColor: t.surfaceAlt }]}>
            <Text style={{ color: t.text }}>{confirmedDisplay}</Text>
          </View>
        ) : presentedEditor === 'boolean' && row.metadata?.enumValues ? (
          <Row style={styles.booleanEditor}>
            <ThemedSwitch
              accessibilityLabel={editorLabel}
              value={booleanValues ? cell.draftValue === booleanValues.on : false}
              onValueChange={(enabled) => {
                if (!booleanValues) return;
                const value = enabled ? booleanValues.on : booleanValues.off;
                change(value);
              }}
              disabled={cell.phase === 'updating'}
            />
            <Label>{cell.draftValue}</Label>
          </Row>
        ) : presentedEditor === 'select' && row.metadata?.enumValues ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <Row>
              {Object.entries(row.metadata.enumValues).map(([label, value]) => (
                <Chip
                  key={label}
                  label={`${label} (${value})`}
                  active={cell.draftValue === String(value)}
                  onPress={() => {
                    change(String(value));
                  }}
                />
              ))}
            </Row>
          </ScrollView>
        ) : presentedEditor === 'bits' && row.metadata?.enumValues ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <Row>
              {Object.entries(row.metadata.enumValues).map(([label, position]) => (
                <Chip
                  key={label}
                  label={label}
                  active={bitIsSelected(cell.draftValue, position)}
                  onPress={() => change(toggleBitHex(cell.draftValue, position))}
                />
              ))}
            </Row>
          </ScrollView>
        ) : (
          <Field
            accessibilityLabel={editorLabel}
            label={
              wide
                ? undefined
                : editor === 'number'
                  ? translate('liveMibs.numericValue')
                  : editor === 'ip'
                    ? translate('liveMibs.ipAddress')
                    : editor === 'oid'
                      ? translate('liveMibs.oidValue')
                      : translate('liveMibs.value')
            }
            value={cell.draftValue}
            onChangeText={change}
            placeholder={
              editor === 'ip' ? '192.0.2.1' : editor === 'oid' ? '1.3.6.1.4.1…' : undefined
            }
            onBlur={() => {
              if (settings.writeMode === 'blur' && cell.phase === 'dirty') requestCommit();
            }}
            editable={cell.phase !== 'updating'}
          />
        )}
        <Row style={styles.wrap}>
          {settings.writeMode !== 'change' && cell.phase === 'dirty' ? (
            <Button
              title={
                settings.writeMode === 'confirm'
                  ? translate('liveMibs.apply')
                  : translate('liveMibs.save')
              }
              small
              onPress={requestCommit}
            />
          ) : null}
          {cell.phase === 'conflict' ? (
            <>
              <Button
                title={translate('liveMibs.useDevice')}
                small
                variant="ghost"
                onPress={useRemoteValue}
              />
              <Button
                title={translate('liveMibs.reapplyDraft')}
                small
                onPress={() => {
                  setCell(rebaseLiveCellDraft);
                  requestCommit();
                }}
              />
            </>
          ) : null}
          {editor === 'binary' || workflowCandidates.length > 0 ? (
            <Button
              title={
                workflow
                  ? `${workflow.sentBytes}/${workflow.totalBytes} B`
                  : translate('liveMibs.fileWorkflow')
              }
              small
              variant="text"
              onPress={() => setWorkflowSetupOpen(true)}
            />
          ) : null}
        </Row>
        {cell.error ? (
          <Label tone="error" size={10}>
            {cell.error}
            {cell.phase === 'error-reverted' ? ` ${translate('snmp.previousRestored')}` : ''}
          </Label>
        ) : null}
        {!cell.error && validationError ? (
          <Label tone="error" size={10}>
            {validationError}
          </Label>
        ) : null}
      </View>
      <View style={[styles.typeCell, wide ? styles.typeColumn : null]}>
        <Row style={styles.wrap}>
          <Pill
            text={
              row.metadata?.access
                ? sentenceCase(row.metadata.access)
                : translate('liveMibs.accessUnknown')
            }
            color={writable ? t.ok : t.textDim}
          />
          <StatusPill tone={phaseTone} label={translate(`liveMibs.phase_${phase}`)} />
        </Row>
        <Label tone="dim" size={10}>
          {translate('liveMibs.updatedAt', {
            type: row.metadata?.syntax ?? row.value.typeName ?? '',
            time: new Date(row.updatedAt).toLocaleTimeString(activeLocale()),
          })}
        </Label>
      </View>
      <Dialog
        visible={cell.phase === 'awaiting-confirmation'}
        title={translate('liveMibs.applyTitle', { name: row.metadata?.name ?? row.oid })}
        subtitle={translate('liveMibs.setImmediately')}
        onRequestClose={() => {
          setCell((current) => ({ ...current, phase: 'dirty' }));
        }}
        footer={
          <Row style={styles.dialogActions}>
            <Button
              title={translate('liveMibs.cancel')}
              variant="ghost"
              onPress={() => {
                setCell((current) => ({ ...current, phase: 'dirty' }));
              }}
            />
            <Button title={translate('liveMibs.applySet')} onPress={() => void submit()} />
          </Row>
        }
      >
        <Label tone="dim">{translate('liveMibs.confirmedValue')}</Label>
        <Mono>{cell.confirmedValue}</Mono>
        <Label tone="dim">{translate('liveMibs.newValue')}</Label>
        <Mono>{cell.draftValue}</Mono>
      </Dialog>
      <Dialog
        visible={workflowSetupOpen}
        title={translate('liveMibs.fileWorkflowTitle', { name: row.metadata?.name ?? row.oid })}
        subtitle={translate('liveMibs.stagedPrivately')}
        onRequestClose={() => setWorkflowSetupOpen(false)}
        footer={
          <Row style={styles.dialogActions}>
            <Button
              title={translate('liveMibs.cancel')}
              variant="ghost"
              onPress={() => setWorkflowSetupOpen(false)}
            />
            <Button
              title={translate('liveMibs.chooseFileStart')}
              onPress={() => void uploadBinary()}
            />
          </Row>
        }
      >
        <ScrollView style={styles.workflowDialog}>
          <Label tone="dim">{translate('liveMibs.adapter')}</Label>
          <Row style={styles.wrap}>
            {workflowCandidates.map((candidate) => (
              <Chip
                key={candidate.id}
                label={candidate.name}
                active={workflowAdapter === candidate.id}
                onPress={() => setWorkflowAdapter(candidate.id)}
              />
            ))}
          </Row>
          {workflowAdapter === 'timed-block-stream' ? (
            <>
              <Field
                label={translate('liveMibs.blockOid')}
                value={blockOid}
                onChangeText={setBlockOid}
              />
              <Field
                label={translate('liveMibs.chunkBytes')}
                value={chunkSize}
                onChangeText={setChunkSize}
              />
              <Label tone="warn" size={10}>
                {translate('liveMibs.vendorMapping')}
              </Label>
            </>
          ) : null}
          {workflowAdapter === 'cisco-transfer-control' ? (
            <>
              <Field
                label={translate('liveMibs.tftpBind')}
                value={tftpBindAddress}
                onChangeText={setTftpBindAddress}
              />
              <Field
                label={translate('liveMibs.tftpPort')}
                value={tftpPort}
                onChangeText={setTftpPort}
              />
              <Field
                label={translate('liveMibs.controlVarbinds')}
                value={controlVarbinds}
                onChangeText={setControlVarbinds}
                placeholder={CONTROL_VARBINDS_EXAMPLE}
              />
              <Label tone="warn" size={10}>
                {translate('liveMibs.ciscoRowHint')}
              </Label>
            </>
          ) : null}
        </ScrollView>
      </Dialog>
    </View>
  );
}

function bytesToBase64(bytes: Uint8Array): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let result = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes[index]!;
    const b = bytes[index + 1];
    const c = bytes[index + 2];
    const value = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
    result += alphabet[(value >> 18) & 63];
    result += alphabet[(value >> 12) & 63];
    result += b === undefined ? '=' : alphabet[(value >> 6) & 63];
    result += c === undefined ? '=' : alphabet[value & 63];
  }
  return result;
}

const styles = StyleSheet.create({
  screen: { flex: 1, flexShrink: 1, minHeight: 0 },
  agentStep: { gap: 8, paddingHorizontal: 16, paddingVertical: 8, borderBottomWidth: 1 },
  agentBar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  // Native text in a row keeps its full width unless its parent can shrink.
  stepTitle: { flexShrink: 1, minWidth: 0 },
  stepNumber: {
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactContent: { flexGrow: 1 },
  // The explicit shrink matters on native: Yoga keeps the size a view had before it became
  // `flex: 1`, and that alone does not shrink there. The bottom would be cut off, out of reach.
  fillContent: { flex: 1, flexShrink: 1, minHeight: 0 },
  agentSelect: { flexGrow: 1, flexBasis: 200, maxWidth: 360 },
  workspace: { flex: 1, flexShrink: 1, minHeight: 0, flexDirection: 'row', gap: 8, padding: 8 },
  // The page scrolls to the panes. The height is explicit: native ignores a flex basis inside a
  // scroll view, and the lists would grow to all their rows.
  shortWorkspace: { height: 260, flexShrink: 0, flexDirection: 'row', gap: 8, padding: 8 },
  compactWorkspace: { gap: 8, padding: 8 },
  treePane: { width: 300, minHeight: 160, borderWidth: 1, borderRadius: 10, padding: 8, gap: 8 },
  mediumTreePane: { width: 240 },
  compactTreePane: { width: '100%', height: 260, minHeight: 0, flexShrink: 0 },
  paneHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 4,
  },
  liveMibImportEmpty: { gap: 10, padding: 12 },
  treeRow: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingEnd: 6,
    borderStartWidth: 3,
  },
  chevron: { width: 16, alignItems: 'center' },
  treeSearchField: { flexGrow: 0, flexShrink: 0 },
  treeSearchStatus: { minHeight: 24, flexDirection: 'row', alignItems: 'center', gap: 7 },
  treeSearchResult: {
    minHeight: 46,
    borderBottomWidth: 1,
    borderStartWidth: 3,
    paddingHorizontal: 8,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  treeSearchResultText: { flex: 1, minWidth: 0, gap: 2 },
  gridPane: {
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 10,
    overflow: 'hidden',
  },
  // Fits a phone in landscape, where the page does not scroll.
  fillGridPane: { flex: 1, flexShrink: 1, minHeight: 160 },
  compactGridPane: { height: 420, flexShrink: 0 },
  gridToolbar: {
    minHeight: 58,
    padding: 10,
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  documentHost: { flex: 1, flexShrink: 1, minHeight: 0 },
  documentTree: { paddingBottom: 8 },
  tableHead: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  headText: { fontSize: 13, fontWeight: '600' },
  nameColumn: { flex: 1.1, minWidth: 0 },
  valueColumn: { flex: 1.4, minWidth: 0 },
  typeColumn: { flex: 1, minWidth: 0 },
  documentBranch: {
    minHeight: 36,
    paddingEnd: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: 1,
  },
  instance: { fontSize: 13, fontWeight: '600' },
  documentValue: { borderBottomWidth: 1, paddingHorizontal: 8, paddingVertical: 6, gap: 6 },
  documentValueWide: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  nameCell: { gap: 2 },
  typeCell: { gap: 3 },
  loading: { alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 },
  message: { margin: 8, padding: 8, borderRadius: 8 },
  workflowDialog: { maxHeight: 420 },
  valueEditor: { minWidth: 0, gap: 6 },
  readOnlyValue: { minHeight: 40, borderRadius: 7, padding: 10, justifyContent: 'center' },
  booleanEditor: { minHeight: 42 },
  gridToolbarCopy: { flex: 1, minWidth: 0 },
  // On a phone the title keeps the full width; the state and the action go below it.
  compactGridToolbar: { flexDirection: 'column', alignItems: 'stretch' },
  compactGridActions: { justifyContent: 'space-between' },
  wrap: { flexWrap: 'wrap' },
  dialogActions: { flex: 1, justifyContent: 'flex-end' },
});
