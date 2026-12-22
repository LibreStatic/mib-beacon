import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { TextInput } from 'react-native';
import {
  Button,
  Chip,
  Dialog,
  EmptyState,
  Field,
  Label,
  Mono,
  Pill,
  Row,
  SectionTitle,
  Text,
  ThemedSwitch,
  useTheme,
} from '@mibbeacon/ui';
import {
  editableVarbindValue,
  inferWireType,
  MibBeaconError,
  validateVarbindInput,
} from '@mibbeacon/core/client';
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
import { useResponsiveLayout } from '../responsive-context';
import { WorkspaceHeader } from '../components/WorkspaceHeader';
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
} from '../mib-set-editor';
import { useTranslate } from '../i18n/context';
import { refreshAgentProfiles, saveAgentProfile } from '../actions';
import { AgentProfileDialog } from '../components/AgentProfileDialog';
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

type LiveMibDocumentItem =
  | { kind: 'branch'; id: string; label: string; count: number; depth: number }
  | { kind: 'close'; id: string; depth: number }
  | { kind: 'value'; id: string; depth: number; propertyKey: string; row: LiveMibGridRow };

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
        .pushToast({ tone: 'success', message: 'Profile created and selected' });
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
        if (!detail) throw new Error(`MIB object is no longer available: ${hit.oid}`);
        setScope(detail);
        setTreeSearchPhase('idle');
      } catch (caught) {
        if (!ownsEngine() || treeSearchRequestSequence.current !== requestId) return;
        setTreeSearchError(caught instanceof Error ? caught.message : String(caught));
        setTreeSearchPhase('error');
      }
    },
    [engine, ownsEngine],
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
      setError('Loading settings for the selected agent.');
      return;
    }
    const target = targetForWorkspace();
    if (!target) {
      setError('Choose a saved agent or enter an ad-hoc target in Query first.');
      return;
    }
    if (!scope) {
      setError('Choose a MIB subtree, scalar, table, entry, or column first.');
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
  }, [engine, ownsEngine, scope, selectedAgentId, settings, settingsAgentId]);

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
        'Create Live MIB agent',
        'Live MIBs',
        openProfileEditor,
        {
          enabled: agentCollectionsBlocked
            ? { value: false, reason: 'Agent profile storage is not ready for changes.' }
            : { value: true },
          glyph: '+',
        },
      ),
      keyboardAction('live-mibs:focus-search', 'Focus Live MIB catalog search', 'Live MIBs', () =>
        treeSearchInput.current?.focus(),
      ),
      keyboardAction('live-mibs:refresh', 'Refresh Live MIB scope', 'Live MIBs', startScan, {
        enabled: scanActive
          ? { value: false, reason: 'A Live MIB scan is already running.' }
          : autoRefreshPaused
            ? { value: false, reason: 'Resume automatic refresh before starting a new scan.' }
            : scope && settingsAgentId === selectedAgentId
              ? { value: true }
              : { value: false, reason: 'Choose a saved agent and MIB scope first.' },
      }),
      keyboardAction('live-mibs:stop-scan', 'Stop Live MIB scan', 'Live MIBs', stopScan, {
        enabled: scanActive
          ? { value: true }
          : { value: false, reason: 'No Live MIB scan is running.' },
      }),
      keyboardAction(
        'live-mibs:resume-auto-refresh',
        'Resume Live MIB automatic refresh',
        'Live MIBs',
        () => setAutoRefreshPaused(false),
        {
          enabled: autoRefreshPaused
            ? { value: true }
            : { value: false, reason: 'Automatic refresh is not paused.' },
        },
      ),
    ],
    [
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

  const treePane = (
    <View
      style={[
        styles.treePane,
        mode === 'compact' ? styles.compactTreePane : null,
        { borderColor: t.border, backgroundColor: t.surface },
      ]}
    >
      <View style={styles.paneHeader}>
        <SectionTitle>MIB scope</SectionTitle>
        <Label tone="dim" size={10}>
          {treeSearch.trim()
            ? `${treeSearchHits.length} catalog ${treeSearchHits.length === 1 ? 'match' : 'matches'}`
            : `${treeRows.length} visible nodes`}
        </Label>
      </View>
      <View style={styles.treeSearchField}>
        <Field
          ref={treeSearchInput}
          label="Search MIB catalog"
          value={treeSearch}
          onChangeText={changeTreeSearch}
          placeholder="Name, OID, or description…"
        />
      </View>
      {treeSearch.trim() ? (
        <View style={styles.treeSearchStatus}>
          {treeSearchPhase === 'debouncing' ||
          treeSearchPhase === 'searching' ||
          treeSearchPhase === 'opening' ? (
            <ActivityIndicator color={t.accent} size="small" />
          ) : null}
          {treeSearchPhase !== 'idle' ? (
            <Label tone={treeSearchPhase === 'error' ? 'error' : 'dim'} size={10}>
              {treeSearchPhase === 'debouncing'
                ? 'Waiting for you to finish typing…'
                : treeSearchPhase === 'searching'
                  ? 'Searching loaded MIB names, OIDs, and descriptions…'
                  : treeSearchPhase === 'opening'
                    ? 'Opening selected MIB scope…'
                    : (treeSearchError ?? 'Search failed.')}
            </Label>
          ) : null}
        </View>
      ) : null}
      {treeSearch.trim() ? (
        <ScrollView nestedScrollEnabled={mode === 'compact'} keyboardShouldPersistTaps="handled">
          {treeSearchHits.map((hit) => (
            <Pressable
              key={`${hit.module ?? ''}:${hit.oid}:${hit.matched}`}
              accessibilityRole="button"
              accessibilityLabel={`Use ${hit.name} at ${hit.oid} as the Live MIB scope`}
              accessibilityState={{ selected: scope?.oid === hit.oid }}
              disabled={treeSearchPhase === 'opening'}
              onPress={() => void openTreeSearchHit(hit)}
              style={({ pressed }) => [
                styles.treeSearchResult,
                {
                  borderBottomColor: t.border,
                  backgroundColor:
                    scope?.oid === hit.oid ? t.accentSoft : pressed ? t.surfaceAlt : 'transparent',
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
            </Pressable>
          ))}
          {treeSearchPhase === 'idle' && treeSearchHits.length === 0 ? (
            <EmptyState title="No catalog matches" />
          ) : null}
        </ScrollView>
      ) : (
        <FlatList
          data={treeRows}
          nestedScrollEnabled={mode === 'compact'}
          keyExtractor={({ node }) => `${node.module ?? ''}:${node.oid}`}
          renderItem={({ item: { node, depth } }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: scope?.oid === node.oid }}
              onPress={() =>
                void toggleTreeNode(node).catch((caught) => {
                  if (ownsEngine())
                    setError(caught instanceof Error ? caught.message : String(caught));
                })
              }
              style={({ pressed }) => [
                styles.treeRow,
                {
                  paddingLeft: 10 + depth * 14,
                  backgroundColor:
                    scope?.oid === node.oid ? t.accentSoft : pressed ? t.surfaceAlt : 'transparent',
                },
              ]}
            >
              <Text style={{ color: node.hasChildren ? t.accent : t.textDim, width: 16 }}>
                {node.hasChildren ? (expanded[node.oid] ? '⌄' : '›') : '·'}
              </Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: t.text, fontSize: 12 }} numberOfLines={1}>
                  {node.name}
                </Text>
                <Mono size={9}>{node.oid}</Mono>
              </View>
            </Pressable>
          )}
          ListEmptyComponent={
            <View style={styles.liveMibImportEmpty}>
              <EmptyState
                title="No MIB nodes"
                hint="Import MIBs here to populate Live MIB nodes."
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
        mode === 'compact' ? styles.compactGridPane : null,
        { borderColor: t.border, backgroundColor: t.bg },
      ]}
    >
      <View style={[styles.gridToolbar, { borderBottomColor: t.border }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <SectionTitle>{scope ? scope.name : 'Live values'}</SectionTitle>
          <Label tone="dim" size={10}>
            {scope
              ? `${scope.oid} · ${dataRows.length} values · ${settings.scanConcurrency} scan ${settings.scanConcurrency === 1 ? 'worker' : 'workers'}`
              : 'Choose a scope from the tree'}
          </Label>
        </View>
        <Row style={styles.wrap}>
          <Pill
            text={(autoRefreshPaused
              ? 'paused'
              : resultsIncomplete
                ? 'incomplete'
                : (scan?.state ?? 'idle')
            ).toUpperCase()}
            color={
              scan?.state === 'error'
                ? t.error
                : autoRefreshPaused
                  ? t.textDim
                  : resultsIncomplete
                    ? t.warn
                    : scan?.state === 'done'
                      ? t.ok
                      : busy
                        ? t.warn
                        : t.textDim
            }
          />
          <Button
            title={autoRefreshPaused ? 'Resume' : scanActive ? 'Stop' : 'Refresh'}
            small
            disabled={!scanActive && !autoRefreshPaused && settingsAgentId !== selectedAgentId}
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
            {scan.errors.length} scan task{scan.errors.length === 1 ? '' : 's'} failed. Successful
            values remain available.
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
            The connection missed {scan.count - dataRows.length} streamed value
            {scan.count - dataRows.length === 1 ? '' : 's'}. Refresh this scope to reconcile it.
          </Label>
        </View>
      ) : null}
      {busy && dataRows.length === 0 ? (
        <View style={styles.loading}>
          <ActivityIndicator color={t.accent} />
          <Label tone="dim">Scanning {scope?.name ?? 'scope'}…</Label>
        </View>
      ) : null}
      <LiveMibDocumentTree
        rows={dataRows}
        settings={settings}
        target={targetForWorkspace()}
        now={now}
        nestedScrollEnabled={mode === 'compact'}
        busy={busy}
        hasScope={!!scope}
        onViewableItemsChanged={onViewableItemsChanged}
      />
    </View>
  );

  return (
    <View style={styles.screen}>
      <WorkspaceHeader
        title="Live MIBs"
        subtitle="TREE-SCOPED · STREAMING · TYPE-AWARE · TRANSACTIONAL"
        actions={
          <Pill
            text={
              profiles.find(({ id }) => id === selectedAgentId)?.name ??
              (adHocHost ? 'AD HOC' : 'NO TARGET')
            }
            color={selectedAgentId || adHocHost ? t.ok : t.textDim}
          />
        }
      />
      <AgentCollectionRecovery engine={engine} owns={ownsEngine} />
      <View style={[styles.agentBar, { borderBottomColor: t.border }]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.agentStrip}
          contentContainerStyle={styles.agentStripContent}
        >
          {adHocHost ? (
            <Chip
              label="Ad hoc"
              active={!selectedAgentId}
              onPress={() => useAppStore.getState().selectAgentProfile(null)}
            />
          ) : null}
          {profiles.length === 0 && !adHocHost ? (
            <Label tone="dim" size={11}>
              No target configured. Create a saved agent here to start scanning.
            </Label>
          ) : null}
          {profiles.map((profile) => (
            <Chip
              key={profile.id}
              label={profile.name}
              active={selectedAgentId === profile.id}
              onPress={() => useAppStore.getState().selectAgentProfile(profile)}
            />
          ))}
        </ScrollView>
        <Button
          title="New profile"
          small
          variant="ghost"
          onPress={() => void dispatchAction('live-mibs:create-profile')}
        />
      </View>
      <View style={[styles.workspace, mode === 'compact' ? styles.compactWorkspace : null]}>
        {treePane}
        {gridPane}
      </View>
      <AgentProfileDialog
        visible={profileEditorOpen}
        editor={profileEditor}
        error={profileError}
        info={info}
        busy={profileBusy || agentCollectionsBlocked}
        title="Create Live MIB agent"
        subtitle="Save the target once, then switch agents from the Live MIB bar."
        submitTitle="Create and select"
        onEditorChange={setProfileEditor}
        onSubmit={() => void createProfile()}
        onClose={closeProfileEditor}
      />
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
  hasScope,
  onViewableItemsChanged,
}: {
  rows: LiveMibGridRow[];
  settings: LiveMibSettings;
  target: AgentTarget | null;
  now: number;
  nestedScrollEnabled: boolean;
  busy: boolean;
  hasScope: boolean;
  onViewableItemsChanged: ({
    viewableItems,
  }: {
    viewableItems: { item: LiveMibDocumentItem }[];
  }) => void;
}) {
  const t = useTheme();
  const [branchOverrides, setBranchOverrides] = useState<Map<string, boolean>>(() => new Map());
  const [cellStates, setCellStates] = useState<Map<string, LiveMibCellState>>(() => new Map());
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
          result.push({ kind: 'close', id: `${object.id}:close`, depth: 1 });
        }
      }
      result.push({ kind: 'close', id: `${module.id}:close`, depth: 0 });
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

  return (
    <FlatList
      data={items}
      nestedScrollEnabled={nestedScrollEnabled}
      keyExtractor={({ id }) => id}
      contentContainerStyle={styles.documentTree}
      onViewableItemsChanged={onViewableItemsChanged}
      renderItem={({ item }) => {
        if (item.kind === 'branch') {
          const branchIsCollapsed = isCollapsed(item.id, item.depth, item.count);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: !branchIsCollapsed }}
              accessibilityLabel={`${branchIsCollapsed ? 'Expand' : 'Collapse'} ${item.label}, ${item.count} values`}
              onPress={() => toggle(item)}
              style={({ pressed }) => [
                styles.documentBranch,
                {
                  marginLeft: item.depth * 18,
                  backgroundColor: pressed ? t.surfaceAlt : undefined,
                },
              ]}
            >
              <Text style={{ color: t.accent }}>{branchIsCollapsed ? '›' : '⌄'}</Text>
              <Text style={[styles.documentSyntax, { color: t.accent }]}>
                &quot;{item.label}&quot;
              </Text>
              <Text style={{ color: t.text }}>:{' {'}</Text>
              <Label tone="dim" size={9}>
                {item.count}
              </Label>
            </Pressable>
          );
        }
        if (item.kind === 'close')
          return (
            <Text
              style={[styles.documentSyntax, { marginLeft: item.depth * 18, color: t.textDim }]}
            >
              {'}'}
            </Text>
          );
        return (
          <LiveMibRow
            row={item.row}
            propertyKey={item.propertyKey}
            depth={item.depth}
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
            title={hasScope ? 'No values loaded' : 'Choose a MIB scope'}
            hint={
              hasScope
                ? 'Refresh the scope or enable read-only objects in Settings.'
                : 'The selected subtree becomes a live, editable document tree.'
            }
          />
        ) : null
      }
    />
  );
}

function LiveMibRow({
  row,
  propertyKey,
  depth,
  cell,
  updateCell,
  allocateRequestId,
  settings,
  target,
  stale = false,
}: {
  row: LiveMibGridRow;
  propertyKey: string;
  depth: number;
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
  const editorLabel = `Edit ${row.metadata?.name ?? row.value.name ?? row.oid} instance ${propertyKey}`;
  const validationError =
    mibRangeError(row.metadata, cell.draftValue) ??
    mibSizeError(row.metadata, cell.draftValue, encoding) ??
    validateVarbindInput({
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
        validateVarbindInput({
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
      setCell((current) => beginLiveCellWrite(current, requestId));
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
            if (!reconciled || reconciled.isError) throw new Error('no value');
            const device = editableVarbindValue(reconciled, row.metadata).value;
            if (sameEditedValue(device, submittedValue, encoding)) {
              setCell((current) => succeedLiveCellWrite(current, requestId, submittedValue));
            } else if (device === cell.confirmedValue) {
              setCell((current) =>
                failLiveCellWrite(current, requestId, translate('snmp.setTimedOutUnchanged')),
              );
            } else {
              setCell((current) =>
                mismatchLiveCellWrite(
                  current,
                  requestId,
                  device,
                  translate('snmp.deviceDiffers'),
                ),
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
          `File must satisfy the MIB size ${row.metadata.sizeRanges
            .map(({ min, max }) => `${min}..${max} bytes`)
            .join(' or ')}.`,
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
          throw new Error('Cisco transfer control requires at least one control varbind.');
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
          failLiveCellWrite(current, current.requestId, status?.message ?? 'File workflow failed'),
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

  return (
    <View
      style={[
        styles.documentValue,
        { marginLeft: depth * 18, borderBottomColor: t.border, backgroundColor: t.surface },
      ]}
    >
      <View style={styles.documentValueHeader}>
        <Row style={styles.wrap}>
          <Text style={[styles.documentSyntax, { color: t.accent }]}>
            &quot;{propertyKey}&quot;
          </Text>
          <Text style={{ color: t.text }}>:</Text>
          <Pill
            text={(row.metadata?.access ?? 'unknown').toUpperCase()}
            color={writable ? t.ok : t.textDim}
          />
          <Pill
            text={(stale && cell.phase === 'fresh' ? 'stale' : cell.phase)
              .replace('-', ' ')
              .toUpperCase()}
            color={
              cell.phase === 'error-reverted' || cell.phase === 'conflict'
                ? t.error
                : cell.phase === 'mismatch' || cell.phase === 'uncertain'
                  ? t.warn
                : cell.phase === 'success'
                  ? t.ok
                  : cell.phase === 'updating'
                    ? t.warn
                    : t.textDim
            }
          />
        </Row>
        <Mono size={9}>{row.oid}</Mono>
        <Label tone="dim" size={9}>
          {row.metadata?.syntax ?? row.value.typeName} · updated{' '}
          {new Date(row.updatedAt).toLocaleTimeString()}
        </Label>
      </View>
      <View style={styles.valueEditor}>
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
              editor === 'number'
                ? 'Numeric value'
                : editor === 'ip'
                  ? 'IP address'
                  : editor === 'oid'
                    ? 'Object identifier'
                    : 'Value'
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
              title={settings.writeMode === 'confirm' ? 'Apply' : 'Save'}
              small
              onPress={requestCommit}
            />
          ) : null}
          {cell.phase === 'conflict' ? (
            <>
              <Button title="Use device" small variant="ghost" onPress={useRemoteValue} />
              <Button title="Reapply draft" small onPress={() => requestCommit()} />
            </>
          ) : null}
          {editor === 'binary' || workflowCandidates.length > 0 ? (
            <Button
              title={workflow ? `${workflow.sentBytes}/${workflow.totalBytes} B` : 'File workflow'}
              small
              variant="ghost"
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
      <Dialog
        visible={cell.phase === 'awaiting-confirmation'}
        title={`Apply ${row.metadata?.name ?? row.oid}?`}
        subtitle="The device will receive an SNMP Set immediately after confirmation."
        onRequestClose={() => {
          setCell((current) => ({ ...current, phase: 'dirty' }));
        }}
        footer={
          <Row style={styles.dialogActions}>
            <Button
              title="Cancel"
              variant="ghost"
              onPress={() => {
                setCell((current) => ({ ...current, phase: 'dirty' }));
              }}
            />
            <Button title="Apply Set" onPress={() => void submit()} />
          </Row>
        }
      >
        <Label tone="dim">Confirmed value</Label>
        <Mono>{cell.confirmedValue}</Mono>
        <Label tone="dim">New value</Label>
        <Mono>{cell.draftValue}</Mono>
      </Dialog>
      <Dialog
        visible={workflowSetupOpen}
        title={`File workflow · ${row.metadata?.name ?? row.oid}`}
        subtitle="The file is staged privately, size-checked, and disposed after success or failure."
        onRequestClose={() => setWorkflowSetupOpen(false)}
        footer={
          <Row style={styles.dialogActions}>
            <Button title="Cancel" variant="ghost" onPress={() => setWorkflowSetupOpen(false)} />
            <Button title="Choose file & start" onPress={() => void uploadBinary()} />
          </Row>
        }
      >
        <ScrollView style={styles.workflowDialog}>
          <Label tone="dim">Adapter</Label>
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
              <Field label="Block OID" value={blockOid} onChangeText={setBlockOid} />
              <Field label="Chunk bytes" value={chunkSize} onChangeText={setChunkSize} />
              <Label tone="warn" size={10}>
                Vendor credential/start/finish sequences require an explicit adapter mapping.
              </Label>
            </>
          ) : null}
          {workflowAdapter === 'cisco-transfer-control' ? (
            <>
              <Field
                label="TFTP bind address"
                value={tftpBindAddress}
                onChangeText={setTftpBindAddress}
              />
              <Field label="TFTP port" value={tftpPort} onChangeText={setTftpPort} />
              <Field
                label="Control varbinds JSON"
                value={controlVarbinds}
                onChangeText={setControlVarbinds}
                placeholder='[{"oid":"…","type":"Integer","value":"4"}]'
              />
              <Label tone="warn" size={10}>
                Use the loaded Cisco MIB row index and include protocol, server address, file name,
                and RowStatus control objects. Managed transfers must be enabled in Settings.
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
  screen: { flex: 1, minHeight: 0 },
  agentBar: {
    width: '100%',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderBottomWidth: 1,
    paddingRight: 12,
  },
  agentStrip: { flex: 1, flexBasis: 0, minWidth: 0 },
  agentStripContent: {
    paddingLeft: 12,
    paddingVertical: 7,
    gap: 6,
    alignItems: 'center',
  },
  workspace: { flex: 1, minHeight: 0, flexDirection: 'row', gap: 8, padding: 8 },
  compactWorkspace: { flexDirection: 'column' },
  treePane: { width: 300, minHeight: 180, borderWidth: 1, borderRadius: 10, padding: 8, gap: 8 },
  compactTreePane: { width: '100%', height: 180, minHeight: 0, flexShrink: 0 },
  paneHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  liveMibImportEmpty: { gap: 10, padding: 12 },
  treeRow: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 6 },
  treeSearchField: { flexGrow: 0, flexShrink: 0 },
  treeSearchStatus: { minHeight: 24, flexDirection: 'row', alignItems: 'center', gap: 7 },
  treeSearchResult: {
    minHeight: 46,
    borderBottomWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  treeSearchResultText: { flex: 1, minWidth: 0, gap: 2 },
  gridPane: {
    flex: 1,
    minWidth: 0,
    minHeight: 240,
    borderWidth: 1,
    borderRadius: 10,
    overflow: 'hidden',
  },
  compactGridPane: { flex: 1, minHeight: 0 },
  gridToolbar: {
    minHeight: 58,
    padding: 10,
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  documentTree: { padding: 8, gap: 2 },
  documentBranch: {
    minHeight: 32,
    paddingHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 5,
  },
  documentSyntax: { fontFamily: 'monospace', fontSize: 11, fontWeight: '700' },
  documentValue: { borderBottomWidth: 1, padding: 8, gap: 7 },
  documentValueHeader: { gap: 3 },
  loading: { alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 },
  message: { margin: 8, padding: 8, borderRadius: 8 },
  workflowDialog: { maxHeight: 420 },
  valueEditor: { minWidth: 0, gap: 6 },
  readOnlyValue: { minHeight: 40, borderRadius: 7, padding: 10, justifyContent: 'center' },
  booleanEditor: { minHeight: 42 },
  wrap: { flexWrap: 'wrap' },
  dialogActions: { flex: 1, justifyContent: 'flex-end' },
});
