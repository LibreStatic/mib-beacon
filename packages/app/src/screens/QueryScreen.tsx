import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { View, ScrollView, Share, StyleSheet } from 'react-native';
import {
  FocusPressable,
  a11yState,
  Button,
  Card,
  Chip,
  Dialog,
  EmptyState,
  Field,
  Icon,
  IconButton,
  Label,
  Mono,
  PageHeader,
  Pill,
  Row,
  SearchField,
  Section,
  SectionTitle,
  SegmentedControl,
  Select,
  Skeleton,
  Text,
  useTheme,
  rovingProps,
  FocusFlatList,
  FocusScrollView,
} from '@mibbeacon/ui';
import { editableVarbindValue, inferWireType } from '@mibbeacon/core/client';
import { varbindInputError } from '../mib-set-editor';
import type {
  DecodedVarbind,
  EngineInfo,
  SnmpVersion,
  MibNodeDetail,
} from '@mibbeacon/core/client';
import { useEngine, useEngineOwnership } from '../engine-context';
import { useAppStore, type AgentForm, type QueryOperation } from '../store';
import { canUseBrowserEventTarget, queryShortcut } from '../browser-shortcuts';
import {
  useActionPlatform,
  useActionRegistry,
  useRegisteredCatalogActions,
} from '../action-registry-react';
import { keyboardAction, type CatalogKeyboardActionId } from '../keyboard-action-catalog';
import { DetailField, QueryResultsTable } from '../components/query/QueryResultsTable';
import { SelectField } from '../components/query/SelectField';
import { useTranslate, type Translate } from '../i18n/context';
import { ChoiceField, protocolOptions } from '../components/query/ChoiceField';
import { AUTH_PROTOCOLS, PRIV_PROTOCOLS, SECURITY_LEVELS } from '../snmp-protocols';
import {
  filterResults,
  resultRowKey,
  resultValueText,
  wireTypeOfVarbind,
} from '../query-result-view';
import { dispatchRegisteredAction } from '../action-dispatch';
import { QUERY_OPERATION_SLUGS, queryShortcutActionId } from '../query-actions';
import { queryResultTabAccessibilityLabel, queryResultTabPresentation } from '../query-tabs';
import {
  runGet,
  runGetBulk,
  runGetNext,
  runSet,
  runWalk,
  resolveOidHint,
  prepareSetReview,
  openTableView,
  runTableView,
  stopWalk,
  openQuerySnapshot,
  buildAgentTarget,
  refreshAgentGroups,
  refreshAgentProfiles,
  saveAgentProfile,
} from '../actions';
import { AgentProfileDialog } from '../components/AgentProfileDialog';
import { FitScrollView } from '../components/FitScrollView';
import { VarbindEditor } from '../components/VarbindEditor';
import { OidLookupPanel } from '../components/OidLookupPanel';
import { ContainerAwareSplitWorkspace } from '../components/SplitWorkspace';
import { createGraphPollSeries, ToolsCollectionRecoveryRequiredError } from '../graph-poll-series';
import { shareText } from '../share-text';
import { useResponsiveLayout } from '../responsive-context';
import { EMBEDDED_QUERY_SPLIT_MINIMUMS } from '../responsive-layout';
import { serializeQueryResults, type ResultExportFormat } from '../result-export';
import { canOpenResultTable, copyResultText, resolveResultNode } from '../query-result-actions';
import {
  buildTableRows,
  encodeTableIndex,
  TABLE_ROW_HEIGHT,
  tableViewportHeight,
} from '../table-view';
import {
  queryArtifactCollectionsController,
  queryArtifactStatusText,
} from '../query-artifact-collections';
import { agentPersistentCollectionsController } from '../agent-persistent-collections';
import {
  agentDraftFromEditor,
  EMPTY_AGENT_EDITOR,
  type AgentEditorState,
} from '../agent-profile-form';
import { translateNow } from '../i18n/runtime';

const VERSIONS: SnmpVersion[] = ['v1', 'v2c', 'v3'];
const LEVELS = SECURITY_LEVELS;
/** Below this height the results pane scrolls as a whole. */
const SHORT_RESULTS_PANE = 360;
/** Below this height setup and results cannot both stay on screen, so the page scrolls. */
const SHORT_WORKSPACE = 540;
const AUTHS = AUTH_PROTOCOLS;
const PRIVS = PRIV_PROTOCOLS;
const OPERATIONS: { key: QueryOperation; label: string }[] = [
  { key: 'get', label: 'Get' },
  { key: 'getNext', label: 'Get Next' },
  { key: 'getBulk', label: 'Get Bulk' },
  { key: 'walk', label: 'Walk' },
  { key: 'set', label: 'Set' },
];

type PendingProfileAction = { kind: 'bookmark' } | { kind: 'graph'; value: DecodedVarbind };

function editorFromAgentForm(agent: AgentForm): AgentEditorState {
  return {
    ...EMPTY_AGENT_EDITOR,
    name: agent.host ? `${agent.host} SNMP` : translateNow('queryUi.snmpTarget'),
    host: agent.host,
    port: agent.port,
    transport: agent.transport,
    version: agent.version,
    timeoutMs: agent.timeoutMs,
    retries: agent.retries,
    getBulkNonRepeaters: agent.getBulkNonRepeaters,
    getBulkMaxRepetitions: agent.getBulkMaxRepetitions,
    community: agent.community,
    user: agent.v3.user,
    level: agent.v3.level,
    authProtocol: agent.v3.authProtocol,
    authKey: agent.v3.authKey,
    privProtocol: agent.v3.privProtocol,
    privKey: agent.v3.privKey,
    context: agent.v3.context,
    contextEngineId: agent.v3.contextEngineId,
  };
}

export function QueryScreen({
  info,
  embedded = false,
}: {
  info: EngineInfo | null;
  embedded?: boolean;
}) {
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  const { supportsSplitView, mode: layoutMode } = useResponsiveLayout();
  // Narrower toolbars drop the export icons to stay on one line.
  const exportIcon = layoutMode === 'expanded' ? ('export' as const) : undefined;
  const oid = useAppStore((s) => s.oid);
  const oidName = useAppStore((s) => s.oidName);
  const results = useAppStore((s) => s.results);
  const running = useAppStore((s) => s.running);
  const stats = useAppStore((s) => s.stats);
  const error = useAppStore((s) => s.queryError);
  const operation = useAppStore((s) => s.queryOperation);
  const queryPane = useAppStore((s) => s.queryPane);
  const setDraft = useAppStore((s) => s.setDraft);
  const setStaging = useAppStore((s) => s.setStaging);
  const setPreviousValues = useAppStore((s) => s.setPreviousValues);
  const review = useAppStore((s) => s.setReview);
  const queryTabs = useAppStore((s) => s.queryTabs);
  const activeQueryTabId = useAppStore((s) => s.activeQueryTabId);
  const selectedNode = useAppStore((s) => s.selected);
  const agentOperationStatuses = useAppStore((s) => s.agentOperationStatuses);
  const operationPduLog = useAppStore((s) => s.operationPduLog);
  const rawPduOpen = useAppStore((s) => s.rawPduOpen);
  const tableView = useAppStore((s) => s.tableView);
  const setValidationError = (setStaging.length > 0 ? setStaging : [setDraft])
    .map(varbindInputError)
    .find(Boolean);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [bookmarkName, setBookmarkName] = useState('');
  const [snapshotName, setSnapshotName] = useState('');
  const [pendingProfileAction, setPendingProfileAction] = useState<PendingProfileAction | null>(
    null,
  );
  const [profileRequestId, setProfileRequestId] = useState(0);
  const [sending, setSending] = useState(false);
  const translate = useTranslate();
  const [resultsHeight, setResultsHeight] = useState(0);
  const [areaHeight, setAreaHeight] = useState(0);
  const profiles = useAppStore((s) => s.agentProfiles);
  const groups = useAppStore((s) => s.agentGroups);
  const agent = useAppStore((s) => s.agent);
  const selectedAgentId = useAppStore((s) => s.selectedAgentId);
  const selectedGroupId = useAppStore((s) => s.selectedAgentGroupId);
  const groupMode = useAppStore((s) => s.queryGroupMode);
  const resultsGap = useAppStore((s) => s.resultsGap);
  // With no target yet, the fields that are missing have to be on screen.
  const [agentOpen, setAgentOpen] = useState(
    () => !useAppStore.getState().selectedAgentId && !useAppStore.getState().agent.host,
  );
  // A run proves the target is complete; the form then makes room for the results.
  useEffect(() => {
    if (running) setAgentOpen(false);
  }, [running]);
  const [savedOpen, setSavedOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const deferredSearch = useDeferredValue(search);
  const visibleResults = useMemo(
    () => filterResults(results, deferredSearch),
    [results, deferredSearch],
  );
  const foundIndex = useMemo(
    () =>
      selectedKey === null
        ? -1
        : visibleResults.findIndex((row, index) => resultRowKey(row, index) === selectedKey),
    [visibleResults, selectedKey],
  );
  // The first row is selected by default so the row actions are always reachable.
  const selectedIndex = Math.max(0, foundIndex);
  const selectedRow = visibleResults[selectedIndex] ?? null;
  const effectiveKey = selectedRow ? resultRowKey(selectedRow, selectedIndex) : null;
  const artifactController = useMemo(
    () => queryArtifactCollectionsController(engine, ownsEngine),
    [engine, ownsEngine],
  );
  const artifacts = useSyncExternalStore(
    (listener) => artifactController.subscribe(listener),
    () => artifactController.snapshot(),
    () => artifactController.snapshot(),
  );
  const artifactBlocked = ['error-reverted', 'uncertain', 'conflict'].includes(artifacts.phase);
  const artifactNeedsReconcile = ['uncertain', 'conflict'].includes(artifacts.phase);
  const artifactBusy = artifacts.phase === 'queued' || artifacts.phase === 'updating';
  const actionRegistry = useActionRegistry();
  const actionPlatform = useActionPlatform();
  const dispatchQueryAction = useCallback(
    (actionId: string) =>
      dispatchRegisteredAction(actionRegistry, actionId, actionPlatform, (message) =>
        useAppStore.getState().setQueryError(message),
      ),
    [actionPlatform, actionRegistry],
  );
  // The review dialog lives in the setup pane, and Android cannot show it from a hidden pane.
  useEffect(() => {
    if (review) useAppStore.getState().setQueryPane('setup');
  }, [review]);

  const submitSet = async () => {
    setSending(true);
    try {
      useAppStore.getState().setQueryPane('results');
      await runSet(engine, ownsEngine);
    } finally {
      if (ownsEngine()) setSending(false);
    }
  };

  const requestProfileThen = (action: PendingProfileAction) => {
    // Its dialog lives in the setup pane, and Android cannot show it from a hidden pane.
    useAppStore.getState().setQueryPane('setup');
    setPendingProfileAction(action);
    setProfileRequestId((current) => current + 1);
  };

  const saveBookmark = async () => {
    const state = useAppStore.getState();
    if (!state.selectedAgentId || !bookmarkName.trim()) return;
    // A bookmark cannot hold a value, so a Set could not be repeated faithfully.
    if (state.queryOperation === 'set') return;
    try {
      await artifactController.createBookmark(
        {
          name: bookmarkName,
          agentId: state.selectedAgentId,
          oid: state.oid,
          operation: state.queryOperation,
        },
        ownsEngine,
      );
      if (ownsEngine()) setBookmarkName('');
    } catch (caught) {
      if (ownsEngine())
        useAppStore
          .getState()
          .setQueryError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  const resumePendingProfileAction = () => {
    const pending = pendingProfileAction;
    setPendingProfileAction(null);
    if (!pending) return;
    if (pending.kind === 'bookmark') void saveBookmark();
    else void graphVarbind(engine, pending.value, ownsEngine);
  };

  useEffect(() => {
    if (!ownsEngine()) return;
    artifactController.activate(ownsEngine);
    if (!ownsEngine()) return;
    void artifactController.load().catch((caught) => {
      if (ownsEngine())
        useAppStore
          .getState()
          .setQueryError(caught instanceof Error ? caught.message : String(caught));
    });
  }, [artifactController, ownsEngine]);

  const onOid = (value: string) => {
    const s = useAppStore.getState();
    s.setOid(value);
    s.setOidName(null);
    if (operation === 'set') s.updateSetDraft({ oid: value });
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => void resolveOidHint(engine, value, ownsEngine), 250);
  };

  useEffect(() => {
    if (typeof window === 'undefined' || !canUseBrowserEventTarget(window)) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as { tagName?: string; isContentEditable?: boolean } | null;
      const editableTarget =
        target?.isContentEditable ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName ?? '');
      const shortcut = queryShortcut({
        key: event.key,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        editableTarget,
      });
      if (!shortcut) return;
      event.preventDefault();
      void dispatchQueryAction(queryShortcutActionId(shortcut));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dispatchQueryAction]);

  useEffect(() => {
    if (!tableView?.pollMs) return;
    const timer = setInterval(() => {
      if (!useAppStore.getState().running) void runTableView(engine, ownsEngine);
    }, tableView.pollMs);
    return () => clearInterval(timer);
  }, [engine, ownsEngine, tableView?.pollMs]);

  const resolvedName = oidName ? (
    <Label tone="dim" size={12}>
      {translate('queryUi.resolvedAs')} <Text style={{ color: t.accent }}>{oidName}</Text>
    </Label>
  ) : null;

  const runButton =
    operation === 'walk' && running ? (
      <Button
        icon="stop"
        title={translate('queryUi.stopWalk')}
        variant="danger"
        onPress={() => void dispatchQueryAction('query:stop')}
      />
    ) : (
      <Button
        testID="query-run"
        icon="play"
        title={
          operation === 'set'
            ? translate('queryUi.reviewSet')
            : translate('queryUi.runOperation', {
                operation: OPERATIONS.find((x) => x.key === operation)?.label ?? '',
              })
        }
        onPress={() =>
          void (operation === 'set'
            ? prepareSetReview(engine, ownsEngine)
            : dispatchQueryAction('query:run-current'))
        }
        disabled={!!running || (operation === 'set' && !!setValidationError)}
      />
    );

  const operationCard = (
    <View style={styles.operationBlock}>
      {supportsSplitView ? null : <SectionTitle>{translate('snmp.operation')}</SectionTitle>}
      <SegmentedControl
        stretch
        label={translate('snmp.operation')}
        value={operation}
        options={OPERATIONS.map((item) => ({ value: item.key, label: item.label }))}
        onChange={(key) => void dispatchQueryAction(`query:prepare-${QUERY_OPERATION_SLUGS[key]}`)}
      />
      <View style={styles.oidRow}>
        {supportsSplitView ? (
          <Text style={[styles.inlineLabel, { color: t.text }]}>OID</Text>
        ) : null}
        <View style={styles.oidField}>
          <Field
            label={supportsSplitView ? undefined : 'OID'}
            accessibilityLabel="OID"
            value={oid}
            onChangeText={onOid}
            placeholder="1.3.6.1.2.1.1.1.0"
          />
        </View>
        {supportsSplitView && resolvedName ? (
          <View style={styles.resolved}>{resolvedName}</View>
        ) : null}
        {supportsSplitView ? runButton : null}
      </View>
      {/* Phones show the name on its own line; Run stays fixed below the scrolling form. */}
      {supportsSplitView ? null : resolvedName}
      {operation === 'set' ? (
        <View style={styles.stack}>
          <VarbindEditor
            value={setDraft}
            metadata={
              selectedNode?.oid && setDraft.oid.startsWith(selectedNode.oid) ? selectedNode : null
            }
            onChange={(patch) => {
              useAppStore.getState().updateSetDraft(patch);
              if (patch.oid !== undefined) onOid(patch.oid);
            }}
          />
          <Button
            title={translate('queryUi.addVarbind')}
            small
            variant="ghost"
            disabled={Boolean(varbindInputError(setDraft))}
            onPress={() => useAppStore.getState().addSetDraftToStaging()}
          />
          {setStaging.map((varbind, index) => (
            <VarbindEditor
              key={`${index}-${varbind.oid}`}
              compact
              value={varbind}
              metadata={
                selectedNode?.oid && varbind.oid.startsWith(selectedNode.oid) ? selectedNode : null
              }
              onChange={(patch) => useAppStore.getState().updateStagedVarbind(index, patch)}
              onRemove={() => useAppStore.getState().removeStagedVarbind(index)}
            />
          ))}
          {setStaging.length > 0 ? (
            <Label tone="dim" size={11}>
              {translate('queryUi.stagedNote', { count: setStaging.length })}
            </Label>
          ) : null}
        </View>
      ) : null}
      {selectedNode && ['table', 'entry', 'column'].includes(selectedNode.kind) ? (
        <Button
          title={translate('queryUi.openInTable', { name: selectedNode.name })}
          small
          variant="ghost"
          onPress={() => {
            void openTableView(engine, selectedNode, ownsEngine).catch((caught) => {
              if (ownsEngine()) {
                useAppStore
                  .getState()
                  .setQueryError(caught instanceof Error ? caught.message : String(caught));
              }
            });
          }}
        />
      ) : null}
      <Dialog
        visible={operation === 'set' && review}
        onRequestClose={() => useAppStore.getState().setSetReview(false)}
        title={translate('queryUi.confirmSet')}
        subtitle={translate('queryUi.reviewWrites')}
        headerAccessory={<Pill text={translate('queryUi.write')} color={t.warn} />}
        maxWidth={560}
        footer={
          <>
            <Button
              title={translate('queryUi.cancel')}
              small
              variant="ghost"
              disabled={sending}
              onPress={() => useAppStore.getState().setSetReview(false)}
            />
            <Button
              title={translate('queryUi.sendSet')}
              small
              loading={sending}
              loadingTitle={translate('queryUi.sending')}
              onPress={() => void submitSet()}
            />
          </>
        }
      >
        {(setStaging.length > 0 ? setStaging : [setDraft]).map((varbind, index) => (
          <View key={`${index}-${varbind.oid}`} style={styles.stack}>
            <Mono size={12}>{varbind.oid}</Mono>
            <Text style={{ color: t.text, fontSize: 13 }}>
              {setPreviousValues[index]
                ? `${setPreviousValues[index]!.formattedValue ?? setPreviousValues[index]!.value} → `
                : translate('queryUi.currentUnavailable')}
              {varbind.value || '∅'} ({varbind.type}
              {varbind.encoding === 'hex' ? ` · ${translate('snmp.hexBytes')}` : ''})
            </Text>
          </View>
        ))}
        <Label tone="dim" size={11}>
          {translate('queryUi.setWarning')}
        </Label>
      </Dialog>
    </View>
  );

  const exportResults = async (format: ResultExportFormat) => {
    const text = serializeQueryResults(results, format);
    if (typeof document !== 'undefined') {
      const url = URL.createObjectURL(
        new Blob([text], { type: format === 'csv' ? 'text/csv' : 'application/json' }),
      );
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `mibbeacon-results${resultsGap ? '-partial' : ''}.${format}`;
      anchor.click();
      URL.revokeObjectURL(url);
    } else {
      await Share.share({
        message: text,
        title: translate('queryUi.resultsTitle', { format: format.toUpperCase() }),
      });
    }
  };

  const artifactsCard = (
    <Section
      framed
      title={translate('queryUi.savedWork')}
      description={translate('queryUi.savedWorkHint')}
    >
      <View role="status" accessibilityLiveRegion="polite">
        <Label
          tone={artifacts.phase === 'confirmed' || artifacts.phase === 'success' ? 'dim' : 'warn'}
        >
          {queryArtifactStatusText(artifacts)}
        </Label>
      </View>
      {artifacts.readiness.phase === 'error' ? (
        <Button
          title={translate('queryUi.retrySaved')}
          small
          variant="ghost"
          onPress={() => void artifactController.load().catch(() => undefined)}
        />
      ) : null}
      {artifacts.phase === 'error-reverted' ? (
        <Row style={styles.wrap}>
          <Button
            title={translate('queryUi.retryRejected')}
            small
            variant="ghost"
            onPress={() => void artifactController.retryFailed().catch(() => undefined)}
          />
          <Button
            title={translate('queryUi.dismiss')}
            small
            variant="ghost"
            onPress={() => artifactController.acknowledge()}
          />
        </Row>
      ) : null}
      {artifactNeedsReconcile ? (
        <Row style={styles.wrap}>
          <Button
            title={translate('queryUi.reconcileSaved')}
            small
            variant="ghost"
            onPress={() => void artifactController.reconcile().catch(() => undefined)}
          />
          {artifacts.phase === 'conflict' ? (
            <Button
              title={translate('queryUi.acceptEngine')}
              small
              variant="ghost"
              onPress={() => artifactController.acknowledge()}
            />
          ) : null}
        </Row>
      ) : null}
      <Row>
        <Field
          label={translate('queryUi.bookmarkName')}
          value={bookmarkName}
          onChangeText={setBookmarkName}
        />
        <Button
          title={translate('queryUi.saveBookmark')}
          small
          variant="ghost"
          disabled={!bookmarkName.trim() || operation === 'set' || artifactBlocked || artifactBusy}
          loading={artifacts.phase === 'updating' && artifacts.active === 'bookmark:create'}
          loadingTitle={translate('queryUi.saving')}
          onPress={() => {
            if (!useAppStore.getState().selectedAgentId) {
              requestProfileThen({ kind: 'bookmark' });
              return;
            }
            void saveBookmark();
          }}
        />
      </Row>
      <Row style={styles.wrap}>
        {artifacts.bookmarks.map((bookmark) => (
          <View key={bookmark.id} style={styles.savedItem}>
            <Button
              title={translate('queryUi.runBookmark', { name: bookmark.name })}
              small
              variant="ghost"
              onPress={() => {
                const profile = useAppStore
                  .getState()
                  .agentProfiles.find((item) => item.id === bookmark.agentId);
                if (!profile) return;
                const state = useAppStore.getState();
                state.selectAgentProfile(profile);
                state.setOid(bookmark.oid);
                state.setQueryOperation(bookmark.operation);
                if (bookmark.operation === 'get') void runGet(engine, ownsEngine);
                else if (bookmark.operation === 'getNext') void runGetNext(engine, ownsEngine);
                else if (bookmark.operation === 'getBulk') void runGetBulk(engine, ownsEngine);
                else if (bookmark.operation === 'walk') void runWalk(engine, ownsEngine);
                else {
                  // Legacy Set bookmarks have no value: ask for one instead of
                  // offering whatever the editor happened to hold.
                  state.updateSetDraft({ oid: bookmark.oid, value: '', encoding: 'text' });
                  state.setQueryPane('setup');
                }
              }}
            />
            <Button
              title={translate('queryUi.deleteNamed', { name: bookmark.name })}
              small
              variant="ghost"
              disabled={artifactBlocked || artifactBusy}
              onPress={() =>
                void artifactController.deleteBookmark(bookmark.id, ownsEngine).catch((caught) => {
                  if (ownsEngine())
                    useAppStore
                      .getState()
                      .setQueryError(caught instanceof Error ? caught.message : String(caught));
                })
              }
            />
          </View>
        ))}
      </Row>
      {operation === 'set' ? (
        <Label tone="dim" size={11}>
          {translate('snmp.setBookmarkUnsupported')}
        </Label>
      ) : null}
      {resultsGap ? (
        <Label tone="warn" size={11}>
          {translate('snmp.snapshotBlocked')}
        </Label>
      ) : null}
      <Row>
        <Field
          label={translate('queryUi.snapshotName')}
          value={snapshotName}
          onChangeText={setSnapshotName}
        />
        <Button
          title={translate('queryUi.saveSnapshot')}
          small
          variant="ghost"
          disabled={
            !snapshotName.trim() ||
            results.length === 0 ||
            resultsGap !== null ||
            artifactBlocked ||
            artifactBusy
          }
          loading={artifacts.phase === 'updating' && artifacts.active === 'snapshot:create'}
          loadingTitle={translate('queryUi.saving')}
          onPress={() => {
            const state = useAppStore.getState();
            const agentName = state.selectedAgentId
              ? (state.agentProfiles.find((item) => item.id === state.selectedAgentId)?.name ??
                translate('queryUi.agent'))
              : state.agent.host || translate('queryUi.adHoc');
            void artifactController
              .createSnapshot(
                {
                  name: snapshotName,
                  agentName,
                  baseOid: state.oid,
                  results: state.results,
                },
                ownsEngine,
              )
              .then(() => {
                if (!ownsEngine()) return;
                setSnapshotName('');
              })
              .catch((caught) => {
                if (ownsEngine())
                  useAppStore
                    .getState()
                    .setQueryError(caught instanceof Error ? caught.message : String(caught));
              });
          }}
        />
      </Row>
      <Row style={styles.wrap}>
        {artifacts.snapshots.map((snapshot) => (
          <View key={snapshot.id} style={styles.savedItem}>
            <Button
              title={translate('queryUi.openSnapshot', {
                name: snapshot.name,
                results: snapshot.resultCount,
              })}
              small
              variant="ghost"
              onPress={() =>
                void openQuerySnapshot(engine, snapshot.id, ownsEngine).catch(() => undefined)
              }
            />
            <Button
              title={translate('queryUi.deleteNamed', { name: snapshot.name })}
              small
              variant="ghost"
              disabled={artifactBlocked || artifactBusy}
              onPress={() =>
                void artifactController.deleteSnapshot(snapshot.id, ownsEngine).catch((caught) => {
                  if (ownsEngine())
                    useAppStore
                      .getState()
                      .setQueryError(caught instanceof Error ? caught.message : String(caught));
                })
              }
            />
          </View>
        ))}
      </Row>
    </Section>
  );

  const resultsHeader = (
    <>
      {queryTabs.length > 0 ? (
        <ScrollView
          horizontal
          style={styles.resultTabs}
          accessibilityRole="tablist"
          accessibilityLabel={translate('queryUi.results')}
          contentContainerStyle={styles.resultTabList}
        >
          {queryTabs.map((tab) => {
            const presentation = queryResultTabPresentation(tab, activeQueryTabId);
            const tint = t.components.selected;
            return (
              <View
                key={tab.id}
                style={[
                  styles.resultTab,
                  {
                    backgroundColor: presentation.selected ? tint.background : t.surface,
                    borderColor: presentation.selected ? tint.border : t.components.divider,
                  },
                ]}
              >
                <FocusPressable
                  accessibilityRole="button"
                  accessibilityLabel={presentation.pinLabel}
                  {...a11yState({ selected: presentation.pinned })}
                  focusColor={presentation.selected ? tint.focusInner : t.focus}
                  onPress={() => useAppStore.getState().toggleQueryResultTabPin(tab.id)}
                  style={({ pressed }) => [
                    styles.resultTabAction,
                    pressed ? { backgroundColor: t.components.hover.background } : null,
                  ]}
                >
                  <Icon
                    name="star"
                    size={15}
                    strokeWidth={presentation.pinned ? 3 : 1.5}
                    color={presentation.selected ? tint.icon : t.textDim}
                  />
                </FocusPressable>
                <FocusPressable
                  accessibilityRole="tab"
                  {...rovingProps(presentation.selected)}
                  accessibilityLabel={queryResultTabAccessibilityLabel(tab)}
                  {...a11yState({ selected: presentation.selected }, 'tab')}
                  onPress={() => useAppStore.getState().selectQueryResultTab(tab.id)}
                  style={styles.resultTabSelect}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.resultTabTitle,
                      {
                        color: presentation.selected ? tint.foreground : t.text,
                        fontWeight: presentation.selected ? '700' : '500',
                      },
                    ]}
                  >
                    {tab.title}
                  </Text>
                </FocusPressable>
                <FocusPressable
                  accessibilityRole="button"
                  accessibilityLabel={presentation.closeLabel}
                  {...a11yState({ disabled: presentation.closeDisabled })}
                  disabled={presentation.closeDisabled}
                  focusColor={presentation.selected ? tint.focusInner : t.focus}
                  onPress={() => useAppStore.getState().closeQueryResultTab(tab.id)}
                  style={({ pressed }) => [
                    styles.resultTabAction,
                    pressed ? { backgroundColor: t.components.hover.background } : null,
                  ]}
                >
                  <Icon
                    name="close"
                    size={15}
                    color={
                      presentation.closeDisabled
                        ? t.components.disabled.foreground
                        : presentation.selected
                          ? tint.icon
                          : t.textDim
                    }
                  />
                </FocusPressable>
              </View>
            );
          })}
        </ScrollView>
      ) : null}
      <View style={styles.resultsHead}>
        <View style={styles.resultsTitle}>
          <SectionTitle>{translate('queryUi.results')}</SectionTitle>
          <Text style={{ color: t.textDim, fontSize: 12 }}>
            {translate('snmp.resultSummary', {
              count: stats.count,
              seconds: (stats.ms / 1000).toFixed(1),
            })}
            {running ? ` · ${translate('snmp.running')}` : ''}
          </Text>
        </View>
        {results.length > 0 && !tableView ? (
          <View style={styles.resultsSearch}>
            <SearchField
              label={translate('snmp.searchResults')}
              placeholder={translate('snmp.searchResults')}
              value={search}
              onChangeText={setSearch}
            />
          </View>
        ) : null}
        <Row style={styles.wrap}>
          {results.length > 0 ? (
            <>
              <Button
                icon={exportIcon}
                title="CSV"
                small
                variant="ghost"
                onPress={() => void exportResults('csv')}
              />
              <Button
                icon={exportIcon}
                title="JSON"
                small
                variant="ghost"
                onPress={() => void exportResults('json')}
              />
            </>
          ) : null}
          {operationPduLog.length > 0 ? (
            <Button
              title={
                rawPduOpen
                  ? translate('queryUi.hidePduLog')
                  : translate('queryUi.pduLog', { total: operationPduLog.length })
              }
              small
              variant="ghost"
              onPress={() => useAppStore.getState().setRawPduOpen(!rawPduOpen)}
            />
          ) : null}
        </Row>
      </View>
      {resultsGap ? (
        <View
          accessibilityLiveRegion="polite"
          style={[styles.gap, { backgroundColor: t.surfaceAlt }]}
        >
          <Label tone="warn">
            {translate(
              resultsGap === 'limit'
                ? 'snmp.gapLimit'
                : resultsGap === 'cancelled'
                  ? 'snmp.gapCancelled'
                  : 'snmp.gapError',
              { shown: results.length },
            )}
          </Label>
        </View>
      ) : null}
      {Object.keys(agentOperationStatuses).length > 0 ? (
        <Row style={styles.wrap}>
          {Object.entries(agentOperationStatuses).map(([agentId, status]) => {
            const profile = useAppStore
              .getState()
              .agentProfiles.find((item) => item.id === agentId);
            const color =
              status.state === 'done' ? t.ok : status.state === 'error' ? t.error : t.warn;
            return (
              <Pill
                key={agentId}
                text={`${profile?.name ?? agentId}: ${agentStateLabel(translate, status.state)}${status.count === undefined ? '' : ` (${status.count})`}${status.message ? ` · ${status.message}` : ''}`}
                color={color}
              />
            );
          })}
        </Row>
      ) : null}
      {rawPduOpen && operationPduLog.length > 0 ? (
        <View style={[styles.pduLog, { borderColor: t.border, backgroundColor: t.surfaceAlt }]}>
          <Label tone="dim" size={11}>
            {translate('queryUi.pduLogHeader')}
          </Label>
          <FocusScrollView horizontal style={styles.pduLogScroll}>
            <Mono size={10}>{JSON.stringify(operationPduLog, null, 2)}</Mono>
          </FocusScrollView>
        </View>
      ) : null}
      {error ? (
        <View style={styles.error}>
          <Label tone="error">{error}</Label>
        </View>
      ) : null}
      {results.length === 0 && !error && !tableView ? (
        running ? (
          <View
            style={styles.resultSkeleton}
            accessibilityLabel={translate('queryUi.waitingResults')}
          >
            {[0, 1, 2, 3].map((row) => (
              <View key={row} style={styles.resultSkeletonRow}>
                <Skeleton width="55%" height={12} />
                <Skeleton width="30%" height={12} />
              </View>
            ))}
          </View>
        ) : (
          <EmptyState
            title={translate('queryUi.noResults')}
            hint={translate('queryUi.noResultsHint')}
          />
        )
      ) : null}
    </>
  );

  const loadNode = (row: DecodedVarbind) => resolveResultNode(engine.mibs, row.oid);
  const failQuery = (caught: unknown) => {
    if (ownsEngine())
      useAppStore
        .getState()
        .setQueryError(caught instanceof Error ? caught.message : String(caught));
  };
  const rowActions: ResultRowActions = {
    getAgain: (row) => {
      const state = useAppStore.getState();
      state.setOid(row.oid);
      state.setQueryOperation('get');
      void runGet(engine, ownsEngine);
    },
    set: (row) => {
      void loadNode(row)
        .then((node) => {
          if (!ownsEngine()) return;
          const state = useAppStore.getState();
          // Only an object definition has an access clause. An unknown OID resolves to
          // the closest ancestor node, which says nothing about whether it is writable.
          const isObject = node?.kind === 'scalar' || node?.kind === 'column';
          if (node && isObject && !/write|create/i.test(node.access ?? '')) {
            state.setQueryError(translate('queryUi.notWritable', { name: node.name }));
            return;
          }
          state.setOid(row.oid);
          state.setQueryOperation('set');
          state.updateSetDraft({
            oid: row.oid,
            type:
              wireTypeOfVarbind(row) ?? inferWireType(node?.syntax, node?.textualConventionChain),
            ...editableVarbindValue(row, node),
          });
          state.setQueryPane('setup');
        })
        .catch(failQuery);
    },
    inspect: (row) => {
      void loadNode(row)
        .then((node) => {
          if (!ownsEngine()) return;
          if (!node) {
            useAppStore
              .getState()
              .setQueryError(translate('queryUi.noDefinition', { oid: row.oid }));
            return;
          }
          const state = useAppStore.getState();
          state.setSelected(node);
          state.setTab('browse');
        })
        .catch(failQuery);
    },
    openTable: (node) => {
      void openTableView(engine, node, ownsEngine).catch(failQuery);
    },
    graph: (value) => {
      if (!(value.agentId ?? useAppStore.getState().selectedAgentId)) {
        requestProfileThen({ kind: 'graph', value });
        return;
      }
      void graphVarbind(engine, value, ownsEngine);
    },
    copy: (row) => {
      const text = `${row.name ?? row.oid}\t${row.formattedValue ?? row.value}\t${row.typeName}`;
      return typeof document !== 'undefined'
        ? copyResultText(text)
        : Share.share({ message: text, title: translate('queryUi.resultRowTitle') });
    },
  };

  const onSetupPane = (toggle: () => void) => () => {
    useAppStore.getState().setQueryPane('setup');
    toggle();
  };
  // The registry re-renders its subscribers on every registration, so the command list
  // must keep its identity between renders; the handlers are read through a ref.
  const commandRunners = useRef<Record<string, () => void>>({});
  commandRunners.current = {
    'query:export-csv': () => void exportResults('csv'),
    'query:export-json': () => void exportResults('json'),
    'query:copy-row': () => void (selectedRow && rowActions.copy(selectedRow)),
    'query:get-row': () => selectedRow && rowActions.getAgain(selectedRow),
    'query:set-row': () => selectedRow && rowActions.set(selectedRow),
    'query:inspect-row': () => selectedRow && rowActions.inspect(selectedRow),
    'query:graph-row': () => selectedRow && rowActions.graph(selectedRow),
    'query:edit-target': onSetupPane(() => setAgentOpen((open) => !open)),
    'query:toggle-saved-work': onSetupPane(() => setSavedOpen((open) => !open)),
  };
  const hasRow = Boolean(selectedRow);
  const hasResults = results.length > 0;
  const numericRow = Boolean(selectedRow && isNumericVarbind(selectedRow));
  const commands = useMemo(() => {
    const command = (id: CatalogKeyboardActionId, title: string, available = true) =>
      keyboardAction(id, title, 'Query', () => commandRunners.current[id]?.(), {
        enabled: available
          ? { value: true }
          : { value: false, reason: translate('snmp.noRowSelected') },
      });
    return [
      command('query:export-csv', translate('snmp.exportCsv'), hasResults),
      command('query:export-json', translate('snmp.exportJson'), hasResults),
      command('query:copy-row', translate('snmp.copyRow'), hasRow),
      command('query:get-row', translate('snmp.getAgain'), hasRow),
      command('query:set-row', translate('snmp.setRow'), hasRow),
      command('query:inspect-row', translate('snmp.inspectRow'), hasRow),
      command('query:graph-row', translate('snmp.graphRow'), numericRow),
      command('query:edit-target', translate('snmp.editTarget')),
      command('query:toggle-saved-work', translate('snmp.savedWork')),
    ];
  }, [translate, hasRow, hasResults, numericRow]);
  useRegisteredCatalogActions('query', commands);

  const resultContent = tableView ? (
    <TableViewResult />
  ) : results.length === 0 ? null : (
    <QueryResultsTable
      rows={visibleResults}
      selectedKey={effectiveKey}
      onSelect={setSelectedKey}
      renderDetail={(side, wide) =>
        selectedRow ? (
          <ResultDetail row={selectedRow} side={side} showSummary={!wide} actions={rowActions} />
        ) : null
      }
    />
  );

  const selectedProfile = profiles.find((profile) => profile.id === selectedAgentId);
  const selectedGroup = groups.find((group) => group.id === selectedGroupId);
  const targetLabel = groupMode
    ? (selectedGroup?.name ?? translate('snmp.noGroup'))
    : selectedProfile
      ? `${selectedProfile.name} (${selectedProfile.host})`
      : agent.host
        ? `${translate('snmp.adHoc')} (${agent.host}:${agent.port})`
        : translate('snmp.noAgent');
  const version = selectedProfile?.version ?? agent.version;
  const targetHost = selectedProfile
    ? `${selectedProfile.host}:${selectedProfile.port}`
    : agent.host
      ? `${agent.host}:${agent.port}`
      : '';
  const targetKey = groupMode
    ? `group:${selectedGroupId}`
    : selectedAgentId
      ? `agent:${selectedAgentId}`
      : '';
  const selectTarget = (key: string) => {
    const state = useAppStore.getState();
    if (key === 'new-group') {
      state.setQueryGroupMode(true);
      setAgentOpen(true);
      return;
    }
    if (key.startsWith('group:')) {
      state.setQueryGroupMode(true);
      state.selectAgentGroup(key.slice('group:'.length));
      return;
    }
    state.setQueryGroupMode(false);
    const profile = state.agentProfiles.find((item) => `agent:${item.id}` === key);
    state.selectAgentProfile(profile ?? null);
    if (!profile && !state.agent.host) setAgentOpen(true);
  };
  const targetBar = (
    <View style={styles.targetBar}>
      <View style={styles.targetAgent}>
        {supportsSplitView ? (
          <Text style={[styles.inlineLabel, { color: t.text }]}>{translate('snmp.agent')}</Text>
        ) : null}
        <Select
          hideLabel
          style={styles.targetSelect}
          label={translate('snmp.agent')}
          placeholder={targetLabel}
          value={targetKey}
          options={[
            // The collapsed control carries the address, so the form can stay closed.
            { value: '', label: targetKey === '' ? targetLabel : translate('snmp.adHoc') },
            ...profiles.map((profile) => ({
              value: `agent:${profile.id}`,
              label: targetKey === `agent:${profile.id}` ? targetLabel : profile.name,
            })),
            ...groups.map((group) => ({
              value: `group:${group.id}`,
              label: `${group.name} (${group.agentIds.length})`,
            })),
            { value: 'new-group', label: translate('snmp.newGroup') },
          ]}
          onChange={selectTarget}
        />
      </View>
      {groupMode ? null : (
        <View style={styles.targetVersion}>
          {supportsSplitView ? (
            <Text style={[styles.inlineLabel, { color: t.text }]}>SNMP</Text>
          ) : null}
          <Select
            hideLabel
            style={styles.versionSelect}
            label={translate('snmp.version')}
            value={version}
            options={VERSIONS.map((item) => ({ value: item, label: item }))}
            onChange={(next) => {
              useAppStore.getState().setAgent({ version: next });
              if (next === 'v3') setAgentOpen(true);
            }}
          />
        </View>
      )}
      <Button
        icon={agentOpen ? 'check' : 'edit'}
        title={agentOpen ? translate('snmp.done') : translate('snmp.edit')}
        small
        variant="text"
        onPress={() => setAgentOpen((open) => !open)}
      />
      <Button
        icon="history"
        title={translate('snmp.savedWork')}
        small
        variant="text"
        onPress={() => setSavedOpen((open) => !open)}
      />
    </View>
  );

  const summaryTransport = selectedProfile?.transport ?? agent.transport;
  // Phones summarize the target; its form opens in place. The operation sheet shows one or the
  // other, so a configured community stays out of sight until someone asks to edit it.
  const phoneTargetSummary = (
    <View style={styles.phoneTarget}>
      <View style={[styles.targetHeading, embedded && agentOpen ? styles.targetHeadingOpen : null]}>
        <SectionTitle>{translate('queryUi.target')}</SectionTitle>
        {embedded && agentOpen && (groupMode || selectedProfile || agent.host) ? (
          <Button
            icon="check"
            title={translate('snmp.done')}
            small
            variant="text"
            onPress={() => setAgentOpen(false)}
          />
        ) : null}
      </View>
      {embedded && agentOpen ? null : (
        <Card style={styles.targetCard}>
          <View style={styles.targetSummary}>
            <Icon name="agents" size={20} color={t.accent} />
            <View style={styles.targetCopy}>
              <Text style={[styles.targetName, { color: t.text }]} numberOfLines={2}>
                {groupMode
                  ? (selectedGroup?.name ?? translate('snmp.noGroup'))
                  : (selectedProfile?.name ??
                    (agent.host ? translate('snmp.adHoc') : translate('snmp.noAgent')))}
              </Text>
              {groupMode ? (
                selectedGroup ? (
                  <Label tone="dim" size={12}>
                    {translate('queryUi.groupMembers', { count: selectedGroup.agentIds.length })}
                  </Label>
                ) : null
              ) : targetHost ? (
                <Mono size={13}>{targetHost}</Mono>
              ) : null}
            </View>
            <Button
              icon={agentOpen ? 'check' : 'edit'}
              title={agentOpen ? translate('snmp.done') : translate('snmp.edit')}
              accessibilityLabel={agentOpen ? undefined : translate('queryUi.editTarget')}
              variant="text"
              onPress={() => setAgentOpen((open) => !open)}
            />
          </View>
          {groupMode ? null : (
            <Label tone="dim" size={12}>
              {[
                `SNMP ${version}`,
                summaryTransport.toUpperCase(),
                translate('queryUi.singleAgent'),
              ].join(' · ')}
            </Label>
          )}
          {/* A community is a credential, so only the editor shows it. */}
          {!groupMode && !selectedProfile && agent.host && version === 'v3' ? (
            <Label tone="dim" size={12}>
              {`${translate('queryUi.user')}: ${agent.v3.user}`}
            </Label>
          ) : null}
        </Card>
      )}
    </View>
  );
  const phoneTargetActions = (
    <View style={styles.targetActions}>
      <View style={styles.targetAction}>
        <Button
          icon="save"
          title={translate('queryUi.saveProfileShort')}
          small
          variant="quiet"
          onPress={() => setProfileRequestId((current) => current + 1)}
        />
      </View>
      <View style={styles.targetAction}>
        <Button
          icon="history"
          title={translate('snmp.savedWork')}
          small
          variant="quiet"
          onPress={() => setSavedOpen((open) => !open)}
        />
      </View>
    </View>
  );

  const setup = (
    <>
      {supportsSplitView ? targetBar : phoneTargetSummary}
      {/* One instance on every size, mounted while hidden: a rotation must not drop its drafts. */}
      <View style={agentOpen && !supportsSplitView ? styles.phoneTargetForm : null}>
        <AgentCard
          info={info}
          hidden={!agentOpen}
          bare={!supportsSplitView}
          profileRequestId={profileRequestId}
          onProfileCreated={resumePendingProfileAction}
        />
      </View>
      {supportsSplitView ? operationCard : phoneTargetActions}
      {savedOpen ? artifactsCard : null}
      {supportsSplitView ? null : operationCard}
    </>
  );
  // Always in reach on phones, however long the form gets.
  const phoneRunBar = (
    <View
      style={[
        styles.runBar,
        embedded ? styles.runBarEmbedded : null,
        { borderTopColor: t.components.divider },
      ]}
    >
      <View style={styles.runBarAction}>{runButton}</View>
      {embedded && (results.length || error || running || tableView) ? (
        <Button
          title={translate('queryUi.viewResults', { count: results.length })}
          variant="quiet"
          onPress={() => void dispatchQueryAction('query:show-results')}
        />
      ) : null}
    </View>
  );
  const resultsBody = (
    <>
      <View style={[styles.resultsToolbar, { borderTopColor: t.components.divider }]}>
        {resultsHeader}
      </View>
      {resultContent}
    </>
  );
  // A short pane (phone landscape, square foldable) cannot hold the toolbar, the table
  // and the row actions at once, so it scrolls instead of squeezing the table away. The
  // tree stays the same either way: a keyboard that resizes the pane must not remount it.
  const shortPane = !embedded && resultsHeight > 0 && resultsHeight < SHORT_RESULTS_PANE;
  const resultsPane = (
    <View
      style={embedded ? styles.consoleResults : styles.resultsPane}
      onLayout={(event) => setResultsHeight(event.nativeEvent.layout.height)}
    >
      <FitScrollView
        contentContainerStyle={shortPane ? styles.shortResults : styles.fillContent}
        scrolls={shortPane}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
      >
        {resultsBody}
      </FitScrollView>
    </View>
  );

  const embeddedWorkspace = embedded ? (
    <ContainerAwareSplitWorkspace
      workspace="operationConsole"
      accessibilityLabel={translate('queryUi.resizeConsole')}
      {...EMBEDDED_QUERY_SPLIT_MINIMUMS}
      splitEnabled={supportsSplitView}
      stackOnFallback={supportsSplitView}
      inactivePane={supportsSplitView ? undefined : queryPane === 'setup' ? 'primary' : 'secondary'}
      primary={
        <View style={styles.fill}>
          <ScrollView
            style={styles.consoleConfig}
            contentContainerStyle={
              supportsSplitView ? styles.consoleConfigContent : styles.sheetContent
            }
            keyboardShouldPersistTaps="handled"
          >
            {setup}
          </ScrollView>
          {supportsSplitView ? null : phoneRunBar}
        </View>
      }
      secondary={
        supportsSplitView ? (
          resultsPane
        ) : (
          <View style={styles.fill}>
            <View style={styles.sheetBack}>
              <Button
                icon="chevron-left"
                title={translate('queryUi.backToControls')}
                variant="text"
                onPress={() => void dispatchQueryAction('query:show-setup')}
              />
            </View>
            {resultsPane}
          </View>
        )
      }
    />
  ) : null;
  const compactPaneSwitcher =
    !supportsSplitView && !embedded ? (
      <View
        accessibilityRole="tablist"
        accessibilityLabel={translate('queryUi.consoleView')}
        style={[styles.compactPaneSwitcher, { borderColor: t.border, backgroundColor: t.surface }]}
      >
        {(
          [
            {
              pane: 'setup',
              title: translate('queryUi.setup'),
              detail: translate('queryUi.setupDetail'),
            },
            {
              pane: 'results',
              title: translate('queryUi.results'),
              detail: running
                ? translate('queryUi.runningShort')
                : error
                  ? translate('queryUi.needsAttention')
                  : translate('queryUi.resultCount', { count: results.length }),
            },
          ] as const
        ).map((item) => {
          const selected = queryPane === item.pane;
          const attention = item.pane === 'results' && Boolean(error);
          return (
            <FocusPressable
              focusColor={selected ? t.components.primaryButton.focusInner : undefined}
              key={item.pane}
              accessibilityRole="tab"
              {...rovingProps(selected)}
              accessibilityLabel={translate('queryUi.showPane', { pane: item.title.toLowerCase() })}
              {...a11yState({ selected }, 'tab')}
              onPress={() => void dispatchQueryAction(`query:show-${item.pane}`)}
              style={({ pressed }) => [
                styles.compactPaneTab,
                {
                  backgroundColor: selected
                    ? t.components.primaryButton.background
                    : pressed
                      ? t.components.hover.background
                      : 'transparent',
                  borderColor: 'transparent',
                },
              ]}
            >
              <Text
                style={[
                  styles.compactPaneTitle,
                  { color: selected ? t.components.primaryButton.foreground : t.text },
                ]}
              >
                {item.title}
              </Text>
              <Text
                style={[
                  styles.compactPaneDetail,
                  {
                    color: selected
                      ? t.components.primaryButton.foreground
                      : attention
                        ? t.error
                        : t.textDim,
                  },
                ]}
              >
                {item.detail}
              </Text>
            </FocusPressable>
          );
        })}
      </View>
    ) : null;

  if (embedded) {
    return (
      <View style={[styles.fill, { backgroundColor: supportsSplitView ? t.bg : 'transparent' }]}>
        {embeddedWorkspace}
      </View>
    );
  }

  // One column on every size: setup on top, results below. Phones show one at a time.
  const short = supportsSplitView && areaHeight > 0 && areaHeight < SHORT_WORKSPACE;
  return (
    <View style={styles.workspace}>
      <PageHeader
        title={translate('queryUi.query')}
        actions={
          running ? <Pill text={translate('queryUi.operationRunning')} color={t.ok} /> : undefined
        }
      />
      {compactPaneSwitcher}
      <View
        style={styles.area}
        onLayout={(event) => setAreaHeight(event.nativeEvent.layout.height)}
      >
        <FitScrollView
          contentContainerStyle={short ? null : styles.fillContent}
          scrolls={short}
          keyboardShouldPersistTaps="handled"
        >
          <ScrollView
            style={
              supportsSplitView
                ? short
                  ? styles.shortSetup
                  : styles.stackedSetup
                : queryPane === 'setup'
                  ? styles.configuration
                  : styles.hidden
            }
            contentContainerStyle={styles.configurationContent}
            keyboardShouldPersistTaps="handled"
          >
            {setup}
          </ScrollView>
          <View
            style={
              !supportsSplitView && queryPane !== 'results'
                ? styles.hidden
                : short
                  ? styles.shortWorkspaceResults
                  : styles.fillContent
            }
          >
            {resultsPane}
          </View>
        </FitScrollView>
        {!supportsSplitView && queryPane === 'setup' ? phoneRunBar : null}
      </View>
    </View>
  );
}

function AgentCard({
  info,
  bare = false,
  hidden = false,
  profileRequestId,
  onProfileCreated,
}: {
  info: EngineInfo | null;
  /** Fields only: the page already has the heading and the save action. */
  bare?: boolean;
  /** Hides the fields only: Android gives a modal inside a hidden parent no size. */
  hidden?: boolean;
  profileRequestId: number;
  onProfileCreated: () => void;
}) {
  const translate = useTranslate();
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const agent = useAppStore((s) => s.agent);
  const profiles = useAppStore((s) => s.agentProfiles);
  const selectedAgentId = useAppStore((s) => s.selectedAgentId);
  const groups = useAppStore((s) => s.agentGroups);
  const selectedGroupId = useAppStore((s) => s.selectedAgentGroupId);
  const groupMode = useAppStore((s) => s.queryGroupMode);
  const setAgent = useAppStore.getState().setAgent;
  const setV3 = useAppStore.getState().setV3;
  const [profileEditor, setProfileEditor] = useState<AgentEditorState | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const handledProfileRequestId = useRef(0);
  const [groupName, setGroupName] = useState('');
  const [groupMembers, setGroupMembers] = useState<string[]>([]);
  const [groupBusy, setGroupBusy] = useState(false);
  const collections = useMemo(
    () => agentPersistentCollectionsController(engine, ownsEngine),
    [engine, ownsEngine],
  );
  const desOff = info != null && !info.ciphers.des;
  const openProfileEditor = () => {
    setProfileEditor(editorFromAgentForm(agent));
    setProfileError(null);
  };
  const closeProfileEditor = () => {
    if (profileBusy) return;
    setProfileEditor(null);
    setProfileError(null);
  };
  useEffect(() => {
    if (!profileRequestId || handledProfileRequestId.current === profileRequestId) return;
    handledProfileRequestId.current = profileRequestId;
    setProfileEditor(editorFromAgentForm(useAppStore.getState().agent));
    setProfileError(null);
  }, [profileRequestId]);
  const createProfileHere = async () => {
    if (!profileEditor || profileBusy || !ownsEngine()) return;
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
        .pushToast({ tone: 'success', message: translate('queryUi.profileSelected') });
      setProfileEditor(null);
      onProfileCreated();
    } catch (caught) {
      if (ownsEngine()) setProfileError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      if (ownsEngine()) setProfileBusy(false);
    }
  };
  const createGroupHere = async () => {
    if (!groupName.trim() || !groupMembers.length || groupBusy || !ownsEngine()) return;
    setGroupBusy(true);
    try {
      await collections.createGroup({ name: groupName.trim(), agentIds: groupMembers }, ownsEngine);
      if (!ownsEngine()) return;
      await refreshAgentGroups(engine, ownsEngine);
      if (!ownsEngine()) return;
      const created = useAppStore
        .getState()
        .agentGroups.find(
          (group) =>
            group.name === groupName.trim() &&
            groupMembers.every((member) => group.agentIds.includes(member)),
        );
      if (created) useAppStore.getState().selectAgentGroup(created.id);
      setGroupName('');
      setGroupMembers([]);
      useAppStore
        .getState()
        .pushToast({ tone: 'success', message: translate('queryUi.groupSelected') });
    } catch (caught) {
      if (ownsEngine())
        useAppStore
          .getState()
          .setQueryError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      if (ownsEngine()) setGroupBusy(false);
    }
  };
  return (
    <>
      <Card style={[bare ? styles.bareCard : styles.card, hidden ? styles.hidden : null]}>
        {bare ? null : (
          <>
            <View style={styles.targetHead}>
              <SectionTitle>{translate('queryUi.agent')}</SectionTitle>
              <Button
                title={translate('queryUi.saveAsProfile')}
                small
                variant="ghost"
                onPress={openProfileEditor}
              />
            </View>
            <Label tone="dim" size={11}>
              {translate('queryUi.quickPick')}
            </Label>
          </>
        )}
        <ChoiceField
          label={translate('queryUi.targetMode')}
          value={groupMode ? 'group' : 'single'}
          options={[
            { value: 'single', label: translate('queryUi.singleAgent') },
            { value: 'group', label: translate('queryUi.agentGroup') },
          ]}
          onChange={(mode) => useAppStore.getState().setQueryGroupMode(mode === 'group')}
        />
        {groupMode ? (
          <>
            {groups.length ? (
              <SelectField
                label={translate('queryUi.group')}
                value={
                  groups.find((group) => group.id === selectedGroupId)?.name ??
                  translate('queryUi.chooseGroup')
                }
                selectedKey={selectedGroupId ?? ''}
                options={groups.map((group) => ({
                  key: group.id,
                  label: `${group.name} (${group.agentIds.length})`,
                }))}
                onSelect={(id) => useAppStore.getState().selectAgentGroup(id)}
              />
            ) : null}
            {groups.length === 0 ? (
              <View style={styles.stack}>
                <Label tone="dim">{translate('queryUi.noGroups')}</Label>
                <Button
                  title={translate('queryUi.createProfileHere')}
                  small
                  variant="ghost"
                  onPress={openProfileEditor}
                />
              </View>
            ) : null}
            <View style={styles.stack}>
              <Field
                label={translate('queryUi.newGroupName')}
                value={groupName}
                onChangeText={setGroupName}
              />
              <Label tone="dim" size={11}>
                {translate('queryUi.selectForGroup')}
              </Label>
              <Row style={styles.wrap}>
                {profiles.map((profile) => (
                  <Chip
                    key={`group-${profile.id}`}
                    label={profile.name}
                    active={groupMembers.includes(profile.id)}
                    onPress={() =>
                      setGroupMembers((current) =>
                        current.includes(profile.id)
                          ? current.filter((id) => id !== profile.id)
                          : [...current, profile.id],
                      )
                    }
                  />
                ))}
              </Row>
              <Button
                title={translate('queryUi.createSelectGroup')}
                small
                variant="ghost"
                loading={groupBusy}
                disabled={!groupName.trim() || !groupMembers.length || groupBusy}
                onPress={() => void createGroupHere()}
              />
            </View>
          </>
        ) : (
          <>
            <SelectField
              label={translate('queryUi.agent')}
              value={
                profiles.find((profile) => profile.id === selectedAgentId)?.name ??
                translate('queryUi.adHoc')
              }
              selectedKey={selectedAgentId ?? ''}
              options={[
                { key: '', label: translate('queryUi.adHoc') },
                ...profiles.map((profile) => ({ key: profile.id, label: profile.name })),
              ]}
              onSelect={(id) =>
                useAppStore
                  .getState()
                  .selectAgentProfile(profiles.find((profile) => profile.id === id) ?? null)
              }
            />
            {selectedAgentId ? (
              <Label tone="dim" size={11}>
                {translate('queryUi.savedCredentials')}
              </Label>
            ) : null}
            <Row>
              <Field
                label={translate('queryUi.host')}
                placeholder="10.0.2.2"
                value={agent.host}
                onChangeText={(host) => setAgent({ host })}
              />
              <View style={{ width: 88 }}>
                <Field
                  label={translate('queryUi.port')}
                  value={agent.port}
                  onChangeText={(port) => setAgent({ port })}
                  keyboardType="number-pad"
                />
              </View>
            </Row>
            <Row style={styles.wrap}>
              <ChoiceField
                label={translate('queryUi.snmpVersion')}
                value={agent.version}
                options={VERSIONS.map((version) => ({ value: version, label: version }))}
                onChange={(version) => setAgent({ version })}
              />
              <ChoiceField
                label={translate('queryUi.transport')}
                value={agent.transport}
                options={protocolOptions(['udp4', 'udp6'] as const)}
                onChange={(transport) => setAgent({ transport })}
              />
            </Row>
            {agent.version !== 'v3' ? (
              <Field
                label={translate('queryUi.community')}
                value={agent.community}
                onChangeText={(community) => setAgent({ community })}
              />
            ) : (
              <View style={styles.stack}>
                <Field
                  label={translate('queryUi.user')}
                  value={agent.v3.user}
                  onChangeText={(user) => setV3({ user })}
                />
                <ChoiceField
                  label={translate('queryUi.securityLevel')}
                  value={agent.v3.level}
                  options={LEVELS.map((level) => ({ value: level, label: level }))}
                  onChange={(level) => setV3({ level })}
                />
                {agent.v3.level !== 'noAuthNoPriv' ? (
                  <>
                    <ChoiceField
                      label={translate('queryUi.authProtocol')}
                      value={agent.v3.authProtocol}
                      options={protocolOptions(AUTHS)}
                      onChange={(authProtocol) => setV3({ authProtocol })}
                    />
                    <Field
                      label={translate('queryUi.authKey')}
                      value={agent.v3.authKey}
                      onChangeText={(authKey) => setV3({ authKey })}
                      secureTextEntry
                    />
                  </>
                ) : null}
                {agent.v3.level === 'authPriv' ? (
                  <>
                    <ChoiceField
                      label={translate('queryUi.privProtocol')}
                      value={agent.v3.privProtocol}
                      options={protocolOptions(PRIVS).map((option) =>
                        option.value === 'des' && desOff
                          ? {
                              ...option,
                              label: translate('queryUi.desUnavailable'),
                              disabled: true,
                            }
                          : option,
                      )}
                      onChange={(privProtocol) => setV3({ privProtocol })}
                    />
                    <Field
                      label={translate('queryUi.privKey')}
                      value={agent.v3.privKey}
                      onChangeText={(privKey) => setV3({ privKey })}
                      secureTextEntry
                    />
                  </>
                ) : null}
              </View>
            )}
          </>
        )}
      </Card>
      <AgentProfileDialog
        visible={profileEditor !== null}
        editor={profileEditor ?? EMPTY_AGENT_EDITOR}
        error={profileError}
        info={info}
        busy={profileBusy}
        title={translate('queryUi.createProfileHere')}
        subtitle={translate('queryUi.saveProfileContinue')}
        submitTitle={translate('queryUi.saveSelectProfile')}
        onEditorChange={setProfileEditor}
        onSubmit={() => void createProfileHere()}
        onClose={closeProfileEditor}
      />
    </>
  );
}

function agentStateLabel(translate: Translate, state: string): string {
  if (state === 'running') return translate('queryUi.agentRunning');
  if (state === 'done') return translate('queryUi.agentDone');
  return state === 'error' ? translate('queryUi.agentError') : state;
}

function TableViewResult() {
  const translate = useTranslate();
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  const view = useAppStore((state) => state.tableView);
  const results = useAppStore((state) => state.results);
  const running = useAppStore((state) => state.running);
  const queryError = useAppStore((state) => state.queryError);
  const groupMode = useAppStore((state) => state.queryGroupMode);
  const [newIndexValues, setNewIndexValues] = useState<string[]>([]);
  const [rowMessage, setRowMessage] = useState<string | null>(null);
  const previousCells = useRef(new Map<string, string>());
  const [changedCells, setChangedCells] = useState<Set<string>>(new Set());
  useEffect(() => {
    const next = new Map(results.map((item) => [item.oid, String(item.rawValue ?? item.value)]));
    const changed = new Set<string>();
    if (previousCells.current.size > 0) {
      for (const [oid, value] of next) {
        if (previousCells.current.has(oid) && previousCells.current.get(oid) !== value)
          changed.add(oid);
      }
    }
    previousCells.current = next;
    setChangedCells(changed);
    if (changed.size === 0) return;
    const timer = setTimeout(() => setChangedCells(new Set()), 1_200);
    return () => clearTimeout(timer);
  }, [results]);
  if (!view) return null;
  const columns = view.columns.filter((column) => view.selectedColumnOids.includes(column.oid));
  const rows = buildTableRows(results, columns, view.indexes);
  const phase = view.fetch?.phase;
  const loading = phase === 'starting' || (phase === 'started' && Boolean(running));
  const fetchStatus = loading
    ? ('queryUi.tableLoading' as const)
    : phase === 'cancelled'
      ? ('queryUi.tableCancelled' as const)
      : phase === 'uncertain'
        ? ('queryUi.tableUncertain' as const)
        : phase === 'failed' || (phase === 'started' && queryError)
          ? ('queryUi.tableFailed' as const)
          : phase === 'started' && rows.length === 0
            ? ('queryUi.tableEmpty' as const)
            : null;
  const cancelFetch = () => {
    if (loading) void stopWalk(engine, ownsEngine);
  };
  const rowStatusColumn = view.columns.find((column) =>
    /rowstatus|entrystatus/i.test(`${column.name} ${column.syntax ?? ''}`),
  );
  const editCell = (cell: DecodedVarbind, column: (typeof columns)[number]) => {
    const state = useAppStore.getState();
    state.setOid(cell.oid);
    state.setQueryOperation('set');
    state.updateSetDraft({
      oid: cell.oid,
      type: wireTypeOfVarbind(cell) ?? inferWireType(column.syntax, column.textualConventionChain),
      ...editableVarbindValue(cell, column),
    });
    state.setQueryPane('setup');
    cancelFetch();
    state.setTableView(null);
  };
  const exportTable = () => {
    const header = [translate('queryUi.index'), ...columns.map(({ name }) => name)].join(',');
    const body = rows.map((row) =>
      [
        row.indexes.map(({ formatted }) => formatted).join(' / ') || row.key,
        ...columns.map(({ oid }) =>
          String(row.cells[oid]?.formattedValue ?? row.cells[oid]?.value ?? ''),
        ),
      ]
        .map((value) => `"${value.replace(/"/g, '""')}"`)
        .join(','),
    );
    void shareText([header, ...body].join('\n'), `${view.name}.csv`).catch((cause) =>
      useAppStore.getState().pushToast({
        tone: 'error',
        message: cause instanceof Error ? cause.message : String(cause),
      }),
    );
  };
  const gridWidth = 170 * (1 + columns.length + (rowStatusColumn && !groupMode ? 1 : 0));
  const renderGridRow = ({ item: row }: { item: (typeof rows)[number] }) => (
    <Row style={[styles.tableRow, { borderBottomColor: t.border, width: gridWidth }]}>
      <View style={styles.tableCell}>
        <Mono size={11}>
          {row.indexes.map(({ formatted }) => formatted).join(' / ') || row.key}
        </Mono>
      </View>
      {columns.map((column) => {
        const cell = row.cells[column.oid];
        return (
          <View
            key={column.oid}
            style={[
              styles.tableCell,
              cell && changedCells.has(cell.oid) ? { backgroundColor: t.accentSoft } : null,
            ]}
          >
            <Text style={{ color: t.text }}>
              {cell ? String(cell.formattedValue ?? cell.value) : '—'}
            </Text>
            {cell ? (
              <Row>
                {/write|create/i.test(column.access ?? '') ? (
                  <Button
                    title="Set"
                    small
                    variant="ghost"
                    onPress={() => editCell(cell, column)}
                  />
                ) : null}
                {isNumericVarbind(cell) &&
                (cell.agentId || useAppStore.getState().selectedAgentId) ? (
                  <Button
                    title={translate('queryUi.graph')}
                    small
                    variant="ghost"
                    onPress={() => void graphVarbind(engine, cell, ownsEngine)}
                  />
                ) : null}
              </Row>
            ) : null}
          </View>
        );
      })}
      {rowStatusColumn && !groupMode ? (
        <View style={styles.tableCell}>
          <Button
            title={translate('queryUi.deleteRow')}
            small
            variant="danger"
            onPress={() => {
              const state = useAppStore.getState();
              const target = buildAgentTarget(state.agent, state.selectedAgentId);
              void engine.ops
                .deleteTableRow({
                  ...target,
                  rowStatusOid: `${rowStatusColumn.oid}.${row.key.split('|').at(-1)}`,
                })
                .then(() => runTableView(engine, ownsEngine))
                .catch((caught) => {
                  if (ownsEngine()) {
                    useAppStore
                      .getState()
                      .setQueryError(caught instanceof Error ? caught.message : String(caught));
                  }
                });
            }}
          />
        </View>
      ) : null}
    </Row>
  );
  return (
    <View style={[styles.tableView, { borderColor: t.border }]}>
      <View style={styles.headingRow}>
        <View>
          <SectionTitle>{translate('queryUi.tableView', { name: view.name })}</SectionTitle>
          <Label tone="dim" size={11}>
            {translate('queryUi.tableSize', { rows: rows.length, columns: columns.length })}
          </Label>
        </View>
        <Row style={styles.wrap}>
          <Button
            title={translate('queryUi.refresh')}
            small
            variant="ghost"
            onPress={() => void runTableView(engine, ownsEngine)}
            disabled={Boolean(running)}
          />
          <Button
            title={view.rotate ? translate('queryUi.grid') : translate('queryUi.rotate')}
            small
            variant="ghost"
            onPress={() => useAppStore.getState().setTableViewRotate(!view.rotate)}
          />
          <Button title="CSV" small variant="ghost" onPress={exportTable} />
          <IconButton
            icon="close"
            label={translate('queryUi.close')}
            onPress={() => {
              cancelFetch();
              useAppStore.getState().setTableView(null);
            }}
          />
        </Row>
      </View>
      <Row style={styles.wrap}>
        <ChoiceField
          label={translate('queryUi.poll')}
          value={view.pollMs}
          options={[0, 2_000, 5_000, 15_000].map((pollMs) => ({
            value: pollMs,
            label: pollMs
              ? translate('queryUi.seconds', { seconds: pollMs / 1000 })
              : translate('queryUi.off'),
          }))}
          onChange={(pollMs) => useAppStore.getState().setTableViewPollMs(pollMs)}
        />
      </Row>
      {fetchStatus ? (
        <View accessibilityLiveRegion="polite">
          <Row style={styles.wrap}>
            <Label tone={phase === 'uncertain' ? 'warn' : 'dim'} size={11}>
              {translate(fetchStatus)}
            </Label>
            {loading ? (
              <Button
                title={translate('queryUi.cancel')}
                small
                variant="ghost"
                onPress={cancelFetch}
              />
            ) : null}
          </Row>
        </View>
      ) : null}
      {rowStatusColumn && !groupMode ? (
        <View style={[styles.rowWizard, { borderColor: t.border }]}>
          <Label tone="dim" size={11}>
            {translate('queryUi.createRowHeading', { name: rowStatusColumn.name })}
          </Label>
          <Row style={styles.wrap}>
            {view.indexes.map((descriptor, index) => (
              <Field
                key={descriptor.name}
                label={`${descriptor.name} (${descriptor.syntax})`}
                value={newIndexValues[index] ?? ''}
                onChangeText={(value) =>
                  setNewIndexValues((current) => {
                    const next = [...current];
                    next[index] = value;
                    return next;
                  })
                }
              />
            ))}
          </Row>
          <Button
            title={translate('queryUi.createRow')}
            small
            onPress={() => {
              try {
                const suffix = encodeTableIndex(newIndexValues, view.indexes);
                const state = useAppStore.getState();
                const target = buildAgentTarget(state.agent, state.selectedAgentId);
                const requiredColumns = state.setStaging.map((varbind) => ({
                  ...varbind,
                  oid:
                    varbind.oid.startsWith(`${view.entryOid}.`) &&
                    !varbind.oid.endsWith(`.${suffix}`)
                      ? `${varbind.oid}.${suffix}`
                      : varbind.oid,
                }));
                void engine.ops
                  .createTableRow({
                    ...target,
                    rowStatusOid: `${rowStatusColumn.oid}.${suffix}`,
                    requiredColumns,
                  })
                  .then(async (result) => {
                    setRowMessage(translate('queryUi.rowCreated', { mode: result.mode }));
                    await runTableView(engine, ownsEngine);
                  })
                  .catch((error: unknown) =>
                    setRowMessage(error instanceof Error ? error.message : String(error)),
                  );
              } catch (error) {
                setRowMessage(error instanceof Error ? error.message : String(error));
              }
            }}
          />
          {rowMessage ? <Label tone="dim">{rowMessage}</Label> : null}
        </View>
      ) : null}
      <Row style={styles.wrap}>
        {view.columns.map((column) => (
          <Chip
            key={column.oid}
            label={column.name}
            active={view.selectedColumnOids.includes(column.oid)}
            onPress={() => {
              const selected = view.selectedColumnOids.includes(column.oid)
                ? view.selectedColumnOids.filter((oid) => oid !== column.oid)
                : [...view.selectedColumnOids, column.oid];
              useAppStore.getState().setTableViewColumns(selected.length ? selected : [column.oid]);
            }}
          />
        ))}
      </Row>
      <FocusScrollView horizontal>
        <View>
          {!view.rotate ? (
            <>
              <Row style={[styles.tableRow, { borderBottomColor: t.border, width: gridWidth }]}>
                <Text style={[styles.tableHeaderCell, { color: t.textDim }]}>
                  {translate('queryUi.index')}
                </Text>
                {columns.map((column) => (
                  <Text key={column.oid} style={[styles.tableHeaderCell, { color: t.textDim }]}>
                    {column.name}
                  </Text>
                ))}
                {rowStatusColumn && !groupMode ? (
                  <Text style={[styles.tableHeaderCell, { color: t.textDim }]}>
                    {translate('queryUi.rowActions')}
                  </Text>
                ) : null}
              </Row>
              <FocusFlatList
                style={{ width: gridWidth, height: tableViewportHeight(rows.length) }}
                data={rows}
                keyExtractor={(row) => row.key}
                renderItem={renderGridRow}
                getItemLayout={(_, index) => ({
                  length: TABLE_ROW_HEIGHT,
                  offset: TABLE_ROW_HEIGHT * index,
                  index,
                })}
                initialNumToRender={12}
                maxToRenderPerBatch={20}
                windowSize={7}
                nestedScrollEnabled
                removeClippedSubviews
              />
            </>
          ) : (
            columns.map((column) => (
              <Row key={column.oid} style={[styles.tableRow, { borderBottomColor: t.border }]}>
                <Text style={[styles.tableHeaderCell, { color: t.textDim }]}>{column.name}</Text>
                {rows.map((row) => (
                  <View key={row.key} style={styles.tableCell}>
                    <Label tone="dim" size={10}>
                      {row.indexes.map(({ formatted }) => formatted).join(' / ') || row.key}
                    </Label>
                    <Text style={{ color: t.text }}>
                      {String(
                        row.cells[column.oid]?.formattedValue ??
                          row.cells[column.oid]?.value ??
                          '—',
                      )}
                    </Text>
                  </View>
                ))}
              </Row>
            ))
          )}
        </View>
      </FocusScrollView>
    </View>
  );
}

interface ResultRowActions {
  getAgain: (row: DecodedVarbind) => void;
  set: (row: DecodedVarbind) => void;
  inspect: (row: DecodedVarbind) => void;
  openTable: (node: MibNodeDetail) => void;
  graph: (row: DecodedVarbind) => void;
  copy: (row: DecodedVarbind) => Promise<unknown>;
}

function ResultDetail({
  row,
  side,
  showSummary,
  actions,
}: {
  row: DecodedVarbind;
  side: boolean;
  showSummary: boolean;
  actions: ResultRowActions;
}) {
  const engine = useEngine();
  const translate = useTranslate();
  const [node, setNode] = useState<MibNodeDetail | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    setNode(null);
    setCopied(false);
    void resolveResultNode(engine.mibs, row.oid)
      .then((next) => {
        if (active) setNode(next);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [engine, row.oid]);

  const name = row.name ?? row.oid;
  return (
    <>
      {side ? (
        <>
          <DetailField label={translate('snmp.columnName')} value={name} />
          <DetailField label="OID" value={row.oid} />
          <DetailField label={translate('snmp.columnType')} value={row.typeName} />
          <DetailField label={translate('snmp.columnValue')} value={resultValueText(row)} />
          {node?.description ? (
            <DetailField
              label={translate('snmp.description')}
              value={node.description.replace(/\s+/g, ' ')}
            />
          ) : null}
        </>
      ) : showSummary ? (
        <Mono size={11}>{`${name} = ${resultValueText(row)}  (${row.oid})`}</Mono>
      ) : null}
      {row.agentName ? <Pill text={row.agentName} /> : null}
      <Row style={styles.wrap}>
        <Button
          title={translate('snmp.getAgain')}
          small
          variant={side ? 'primary' : 'ghost'}
          onPress={() => actions.getAgain(row)}
        />
        <Button
          title={translate('snmp.setShort')}
          small
          variant="ghost"
          onPress={() => actions.set(row)}
        />
        <Button
          title={translate('snmp.inspect')}
          small
          variant="ghost"
          onPress={() => actions.inspect(row)}
        />
        {canOpenResultTable(node) ? (
          <Button
            title={translate('snmp.openTable')}
            small
            variant="ghost"
            onPress={() => actions.openTable(node!)}
          />
        ) : null}
        {isNumericVarbind(row) ? (
          <Button
            title={translate('snmp.graph')}
            small
            variant="ghost"
            onPress={() => actions.graph(row)}
          />
        ) : null}
        <Button
          title={copied ? translate('snmp.copied') : translate('snmp.copy')}
          small
          variant="ghost"
          onPress={() =>
            void actions
              .copy(row)
              .then(() => setCopied(true))
              .catch((copyError: unknown) =>
                useAppStore
                  .getState()
                  .setQueryError(
                    copyError instanceof Error ? copyError.message : String(copyError),
                  ),
              )
          }
        />
      </Row>
      {!row.name ? <OidLookupPanel oid={row.oid} compact /> : null}
    </>
  );
}

function isNumericVarbind(value: DecodedVarbind): boolean {
  return (
    /Integer|Counter|Gauge|TimeTicks|Unsigned|Float|Double/i.test(value.typeName) &&
    Number.isFinite(Number(value.rawValue ?? value.value))
  );
}

async function graphVarbind(
  engine: ReturnType<typeof useEngine>,
  value: DecodedVarbind,
  ownsEngine: ReturnType<typeof useEngineOwnership>,
): Promise<void> {
  const state = useAppStore.getState();
  const agentId = value.agentId ?? state.selectedAgentId;
  if (!agentId) {
    state.setQueryError(translateNow('queryUi.graphNeedsAgent'));
    return;
  }
  try {
    await createGraphPollSeries(
      engine,
      {
        name: value.name ?? value.oid,
        agentId,
        oid: value.oid,
        intervalMs: 5_000,
        mode: /Counter/i.test(value.typeName) ? 'rate-per-sec' : 'raw',
        counterBits: /64/.test(value.typeName) ? 64 : 32,
      },
      ownsEngine,
    );
    if (!ownsEngine()) return;
    state.setTab('tools');
  } catch (error) {
    if (ownsEngine()) {
      state.setQueryError(error instanceof Error ? error.message : String(error));
      if (error instanceof ToolsCollectionRecoveryRequiredError) state.setTab('tools');
    }
  }
}

const styles = StyleSheet.create({
  hidden: { display: 'none' },
  targetBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 10,
    rowGap: 8,
    marginBottom: 8,
  },
  targetAgent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexGrow: 1,
    flexBasis: 200,
    maxWidth: 520,
    // Narrow panes move the buttons to the next line before they hide the agent name.
    minWidth: 200,
  },
  targetSelect: { flex: 1 },
  targetVersion: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  versionSelect: { width: 100 },
  inlineLabel: { fontSize: 13, fontWeight: '700', minWidth: 32 },
  resolved: { flexShrink: 1, alignSelf: 'center' },
  operationBlock: { gap: 8 },
  phoneTarget: { gap: 8, marginBottom: 8 },
  phoneTargetForm: { marginBottom: 8 },
  targetHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  // Room for Done, so that the fields do not move when it appears while typing the host.
  targetHeadingOpen: { minHeight: 44 },
  targetCard: { gap: 6 },
  targetSummary: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  targetCopy: { flex: 1, minWidth: 0, gap: 2 },
  targetName: { fontSize: 15, fontWeight: '700' },
  targetActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  targetAction: { flexGrow: 1, flexBasis: 150 },
  bareCard: { borderWidth: 0, padding: 0, backgroundColor: 'transparent' },
  runBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  runBarEmbedded: { paddingHorizontal: 0, paddingBottom: 0 },
  runBarAction: { flex: 1 },
  // The joined segments overlap by a pixel, which the scroll view would clip.
  sheetContent: { paddingBottom: 16, paddingEnd: 1 },
  sheetBack: { alignItems: 'flex-start' },
  oidRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 8,
    rowGap: 4,
  },
  // A row, because Yoga stretches a growing column with a growing child to all the height offered
  // when it is measured. The line took the height of the whole row and pushed Run off the form.
  oidField: { flexDirection: 'row', flexGrow: 1, flexBasis: 220, minWidth: 0 },
  area: { flex: 1, flexShrink: 1, minHeight: 0 },
  fill: { flex: 1, flexShrink: 1, minHeight: 0 },
  // The explicit shrink matters on native: Yoga keeps the size a view had before it became
  // `flex: 1`, and that alone does not shrink there. The bottom would be cut off, out of reach.
  fillContent: { flex: 1, flexShrink: 1, minHeight: 0 },
  stackedSetup: { flexGrow: 0, flexShrink: 1, maxHeight: '60%' },
  shortSetup: { flexGrow: 0 },
  shortWorkspaceResults: { height: SHORT_RESULTS_PANE + 80 },
  resultsTitle: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  resultsSearch: { flexGrow: 1, flexBasis: 160, maxWidth: 420, minWidth: 0 },
  gap: { borderRadius: 8, padding: 8 },
  consoleConfig: { flex: 1, flexShrink: 1 },
  consoleConfigContent: { padding: 10, paddingBottom: 18 },
  consoleResults: { flex: 1, flexShrink: 1, minWidth: 0, minHeight: 0 },
  compactPaneSwitcher: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 10,
    padding: 3,
    marginHorizontal: 10,
    marginTop: 10,
    gap: 3,
  },
  compactPaneTab: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 8,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  compactPaneTitle: { fontSize: 13, fontWeight: '800' },
  compactPaneDetail: { fontSize: 10, fontWeight: '600', marginTop: 2 },
  workspace: { flex: 1, flexShrink: 1, minWidth: 0, minHeight: 0 },
  configuration: { flex: 1, flexShrink: 1 },
  configurationContent: { paddingHorizontal: 16, paddingVertical: 8 },
  resultsPane: { flex: 1, flexShrink: 1, minWidth: 0, minHeight: 0 },
  shortResults: { flex: 1, minHeight: SHORT_RESULTS_PANE + 200 },
  resultsToolbar: { flexShrink: 0, paddingHorizontal: 12, paddingTop: 6, borderTopWidth: 1 },
  resultSkeleton: { paddingHorizontal: 16, paddingVertical: 12, gap: 12 },
  resultSkeletonRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  list: { flex: 1 },
  content: { padding: 12 },
  card: { marginBottom: 12 },
  wrap: { flexWrap: 'wrap' },
  stack: { gap: 8 },
  targetHead: {
    flexWrap: 'wrap',
    gap: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  resultsHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  resultTabs: { flexGrow: 0, marginBottom: 6 },
  resultTabList: { flexDirection: 'row', gap: 6 },
  resultTab: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 6 },
  resultTabSelect: {
    maxWidth: 260,
    minHeight: 34,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  resultTabTitle: { fontSize: 12 },
  resultTabAction: { minWidth: 34, minHeight: 34, alignItems: 'center', justifyContent: 'center' },
  error: { marginBottom: 8 },
  savedItem: { flexDirection: 'row', alignItems: 'center' },
  pduLog: {
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    overflow: 'hidden',
    borderWidth: 1,
    borderRadius: 8,
    padding: 8,
    maxHeight: 260,
    marginBottom: 8,
  },
  pduLogScroll: { width: '100%', maxWidth: '100%' },
  tableView: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 10, margin: 10 },
  headingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  tableRow: { alignItems: 'stretch', borderBottomWidth: StyleSheet.hairlineWidth, minHeight: 48 },
  tableHeaderCell: { width: 170, padding: 8, fontSize: 11, fontWeight: '800' },
  tableCell: { width: 170, padding: 8, justifyContent: 'center', gap: 4 },
  rowWizard: { borderWidth: 1, borderRadius: 8, padding: 8, gap: 8 },
});
