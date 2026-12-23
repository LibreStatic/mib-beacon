import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  View,
  Pressable,
  FlatList,
  Modal,
  Platform,
  Share,
  ScrollView,
  StyleSheet,
  type TextInput,
  type TextStyle,
} from 'react-native';
import {
  a11yState,
  Button,
  Card,
  EmptyState,
  Icon,
  IconButton,
  isRtlLayout,
  KindGlyph,
  Mono,
  PageHeader,
  Pill,
  SearchField,
  SectionTitle,
  StatusPill,
  Text,
  useTheme,
  useModalAnimation,
} from '@mibbeacon/ui';
import { normalizeNumericOid } from '@mibbeacon/core/client';
import type { EngineInfo, MibNodeSummary, MibSearchHit } from '@mibbeacon/core/client';
import { useEngine, useEngineOwnership } from '../engine-context';
import { useAppStore } from '../store';
import {
  loadChildren,
  selectNode,
  runSearch,
  openSearchHit,
  walkFromNode,
  getFromNode,
  clearModuleFocus,
  setFromNode,
  trapFromNode,
  prepareNodeOperation,
  openLiveMibScope,
  refreshModules,
} from '../actions';
import { OidLookupPanel } from '../components/OidLookupPanel';
import { ContainerAwareSplitWorkspace } from '../components/SplitWorkspace';
import { BrowseSplitWorkspace } from '../components/BrowseSplitWorkspace';
import { useResponsiveLayout } from '../responsive-context';
import { BROWSE_NAVIGATOR_SPLIT_MINIMUMS } from '../responsive-layout';
import {
  MibCatalogPane,
  MibImportModal,
  MibModuleSelect,
  MibModuleStrip,
} from '../components/MibCatalogControls';
import { copyResultText } from '../query-result-actions';
import { VerticalDockWorkspace } from '../components/VerticalDockWorkspace';
import { QueryScreen } from './QueryScreen';
import { nodeMetadataRows } from '../node-metadata';
import { highlightSegments } from '../search-highlights';
import { canUseBrowserEventTarget, isSearchFocusShortcut } from '../browser-shortcuts';
import { translateNow } from '../i18n/runtime';
import { replaceRouteForTab } from '../routes';
import { flattenVisibleTree, getTreeDisclosureIcon, shortOid } from './browse-tree';
import {
  useRegisteredActionDispatcher,
  useRegisteredCatalogActions,
} from '../action-registry-react';
import { keyboardAction } from '../keyboard-action-catalog';
import { useTranslate } from '../i18n/context';

export function BrowseScreen({
  info = null,
  unified = false,
  focusSearchRequest = 0,
}: {
  info?: EngineInfo | null;
  unified?: boolean;
  focusSearchRequest?: number;
}) {
  const translate = useTranslate();
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const fadeAnimation = useModalAnimation('fade');
  const slideAnimation = useModalAnimation('slide');
  const t = useTheme();
  const { mode, supportsSplitView, height } = useResponsiveLayout();
  const cache = useAppStore((s) => s.childrenCache);
  const expanded = useAppStore((s) => s.expanded);
  const selected = useAppStore((s) => s.selected);
  const search = useAppStore((s) => s.search);
  const hits = useAppStore((s) => s.hits);
  const searchPhase = useAppStore((s) => s.searchPhase);
  const searchError = useAppStore((s) => s.searchError);
  const moduleFocus = useAppStore((s) => s.moduleFocus);
  const consoleOpen = useAppStore((s) => s.browserConsoleOpen);
  const running = useAppStore((s) => s.running);
  const searchInput = useRef<TextInput>(null);
  const [tabletDrawerOpen, setTabletDrawerOpen] = useState(false);
  const [catalogDrawerOpen, setCatalogDrawerOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [contextNode, setContextNode] = useState<{ oid: string; name: string } | null>(null);

  const reportActionError = useCallback((message: string) => {
    useAppStore.getState().pushToast({ tone: 'error', message });
  }, []);
  const dispatchAction = useRegisteredActionDispatcher(reportActionError);
  const refreshTree = useCallback(async () => {
    setRefreshing(true);
    try {
      useAppStore.getState().clearChildrenCache();
      await Promise.all([refreshModules(engine, ownsEngine), loadChildren(engine, '', ownsEngine)]);
    } finally {
      setRefreshing(false);
    }
  }, [engine, ownsEngine]);
  const browseActions = useMemo(
    () => [
      keyboardAction(
        'browse:clear-module-focus',
        translate('queryUi.showAllModules'),
        'Browse',
        () => clearModuleFocus(engine, ownsEngine),
        {
          enabled: moduleFocus
            ? { value: true }
            : { value: false, reason: translate('queryUi.allShown') },
        },
      ),
      keyboardAction('browse:refresh', translate('queryUi.refreshCatalog'), 'Browse', refreshTree, {
        enabled: refreshing
          ? { value: false, reason: translate('queryUi.catalogRefreshing') }
          : { value: true },
      }),
      keyboardAction(
        'browse:open-selected-live',
        translate('queryUi.openInLive'),
        'Browse',
        () => {
          if (selected) openLiveMibScope(selected.oid);
        },
        {
          enabled: selected
            ? { value: true }
            : { value: false, reason: translate('queryUi.selectObjectFirst') },
        },
      ),
      keyboardAction(
        'browse:show-console',
        translate('queryUi.showConsole'),
        'Browse',
        () => useAppStore.getState().setBrowserConsoleOpen(true),
        {
          enabled: !unified
            ? { value: false, reason: translate('queryUi.consoleUnavailable') }
            : consoleOpen
              ? { value: false, reason: translate('queryUi.consoleAlreadyOpen') }
              : { value: true },
        },
      ),
      keyboardAction(
        'browse:hide-console',
        translate('queryUi.hideConsole'),
        'Browse',
        () => useAppStore.getState().setBrowserConsoleOpen(false),
        {
          enabled: consoleOpen
            ? { value: true }
            : { value: false, reason: translate('queryUi.consoleAlreadyClosed') },
        },
      ),
    ],
    [
      consoleOpen,
      engine,
      moduleFocus,
      ownsEngine,
      refreshTree,
      refreshing,
      selected,
      unified,
      translate,
    ],
  );
  useRegisteredCatalogActions('browse', browseActions);

  const rows = useMemo(() => flattenVisibleTree(cache, expanded), [cache, expanded]);

  const onSearch = (q: string) => {
    const state = useAppStore.getState();
    state.setSearch(q);
    state.setHits([]);
    state.setSearchError(null);
    state.setSearchPhase(q.trim() ? 'debouncing' : 'idle');
  };

  useEffect(() => {
    if (!search.trim()) return;
    const timer = setTimeout(() => void runSearch(engine, search, ownsEngine), 250);
    return () => clearTimeout(timer);
  }, [engine, ownsEngine, search]);

  useEffect(() => {
    if (typeof window === 'undefined' || !canUseBrowserEventTarget(window)) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isSearchFocusShortcut(event)) return;
      event.preventDefault();
      searchInput.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (focusSearchRequest > 0) searchInput.current?.focus();
  }, [focusSearchRequest]);

  useEffect(() => setTabletDrawerOpen(false), [selected?.oid]);

  const toggle = (node: MibNodeSummary) => {
    const open = !expanded[node.oid];
    useAppStore.getState().setExpanded(node.oid, open);
    if (open) void loadChildren(engine, node.oid, ownsEngine).catch(() => undefined);
  };

  const pickHit = (oid: string) => void openSearchHit(engine, oid, ownsEngine);
  const contextProps = (node: { oid: string; name: string }) => ({
    onLongPress: () => setContextNode(node),
    delayLongPress: 420,
    ...(Platform.OS === 'web'
      ? {
          onContextMenu: (event: { preventDefault(): void }) => {
            event.preventDefault();
            setContextNode(node);
          },
        }
      : {}),
  });
  const treeKeyboardProps = (node: MibNodeSummary, isExpanded: boolean) =>
    Platform.OS === 'web'
      ? {
          onKeyDown: (event: { key: string; preventDefault(): void }) => {
            // The expand arrow points toward the children: left in a right-to-left layout.
            const forward = isRtlLayout() ? 'ArrowLeft' : 'ArrowRight';
            const back = isRtlLayout() ? 'ArrowRight' : 'ArrowLeft';
            if (event.key === forward && node.hasChildren && !isExpanded) toggle(node);
            else if (event.key === back && node.hasChildren && isExpanded) toggle(node);
            else if (event.key === 'Enter')
              void selectNode(engine, node.oid, ownsEngine).catch(() => undefined);
            else return;
            event.preventDefault();
          },
        }
      : {};
  const isShort = height < SHORT_HEIGHT;
  // A short landscape window cannot hold side by side panes: show the list, then the detail.
  const stacked = !supportsSplitView || isShort;
  const rowHeight = Platform.OS === 'web' && mode === 'expanded' ? 34 : 44;
  const treeRef = useRef<FlatList<(typeof rows)[number]>>(null);
  const searching = Boolean(search.trim());
  const selectedIndex = rows.findIndex((row) => row.node.oid === selected?.oid);

  // Bring a node picked from search (or elsewhere) into view once its branch is loaded.
  useEffect(() => {
    if (searching || selectedIndex < 0) return;
    treeRef.current?.scrollToIndex?.({ index: selectedIndex, viewPosition: 0.4, animated: false });
    // Only a new selection or a newly shown tree moves the list, never expanding a branch above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.oid, searching, selectedIndex < 0]);

  const navigator = (
    <View style={styles.navigator}>
      {moduleFocus ? (
        <View style={[styles.focusBanner, { borderBottomColor: t.components.divider }]}>
          <View style={styles.focusMain}>
            <Text style={[styles.focusTitle, { color: t.text }]}>{moduleFocus.module.name}</Text>
            <Text style={{ color: t.textDim, fontSize: 12 }}>
              {translate('queryUi.moduleStats', {
                definitions: moduleFocus.module.objectCount,
                imports: moduleFocus.dependencies.length,
              })}
            </Text>
          </View>
          <View style={styles.dependencyWrap}>
            {moduleFocus.dependencies.map((dep) => (
              <StatusPill
                key={dep.name}
                tone={dep.loaded ? 'neutral' : 'warning'}
                icon={dep.loaded ? undefined : 'warning'}
                label={dep.name}
              />
            ))}
          </View>
          <Button
            title={translate('queryUi.allMibs')}
            small
            variant="ghost"
            onPress={() => void dispatchAction('browse:clear-module-focus')}
          />
        </View>
      ) : null}
      {unified && stacked ? (
        <View style={styles.moduleSelect}>
          <MibModuleSelect />
        </View>
      ) : null}
      <View style={styles.searchWrap}>
        <View style={styles.searchFieldRow}>
          <SearchField
            ref={searchInput}
            label={translate('queryUi.searchPlaceholder')}
            placeholder={translate('queryUi.searchPlaceholder')}
            value={search}
            onChangeText={onSearch}
            style={styles.searchField}
          />
          {searchPhase === 'debouncing' ||
          searchPhase === 'searching' ||
          searchPhase === 'opening' ? (
            <ActivityIndicator color={t.accent} size="small" />
          ) : null}
        </View>
        {searchPhase !== 'idle' ? (
          <Text
            style={[styles.searchStatus, { color: searchPhase === 'error' ? t.error : t.textDim }]}
          >
            {searchPhase === 'debouncing'
              ? translate('queryUi.searchWaiting')
              : searchPhase === 'searching'
                ? translate('queryUi.searching')
                : searchPhase === 'opening'
                  ? translate('queryUi.revealing')
                  : (searchError ?? translate('queryUi.searchFailed'))}
          </Text>
        ) : null}
      </View>

      {searching ? (
        <FlatList
          data={hits}
          keyExtractor={(h) => h.oid + h.matched}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            searchPhase !== 'idle' ? null : normalizeNumericOid(search) ? (
              <View style={styles.lookupEmpty}>
                <EmptyState
                  icon="search"
                  title={translate('queryUi.oidNotInCatalog')}
                  hint={translate('queryUi.externalLookupHint')}
                />
                <OidLookupPanel oid={search} />
              </View>
            ) : (
              <EmptyState icon="search" title={translate('queryUi.noMatches')} />
            )
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => pickHit(item.oid)}
              {...contextProps(item)}
              disabled={searchPhase === 'opening'}
              accessibilityRole="button"
              accessibilityLabel={translate('queryUi.openItemAt', {
                name: item.name,
                oid: item.oid,
              })}
              style={[styles.row, { borderBottomColor: t.components.divider }]}
            >
              <KindGlyph kind={item.kind} />
              <View style={styles.rowText}>
                <Text style={{ color: t.text, fontWeight: '600' }}>
                  <HighlightedValue hit={item} field="name" value={item.name} />
                </Text>
                <Mono dim size={12}>
                  <HighlightedValue hit={item} field="oid" value={item.oid} />
                </Mono>
              </View>
              {item.module ? <Pill text={item.module} /> : null}
            </Pressable>
          )}
        />
      ) : (
        <FlatList
          ref={treeRef}
          data={rows}
          refreshing={refreshing}
          onRefresh={() => void dispatchAction('browse:refresh')}
          keyExtractor={(r) => r.node.oid}
          style={styles.tree}
          getItemLayout={(_data, index) => ({
            length: rowHeight,
            offset: rowHeight * index,
            index,
          })}
          initialNumToRender={40}
          ListEmptyComponent={
            moduleFocus ? (
              <EmptyState
                icon="tree"
                title={translate('queryUi.noAssignments')}
                hint={translate('queryUi.noAssignmentsHint')}
              />
            ) : null
          }
          renderItem={({ item }) => {
            const { node, depth } = item;
            const isSel = selected?.oid === node.oid;
            const role = 'role' in node ? node.role : undefined;
            const isExpanded = Boolean(expanded[node.oid]);
            const disclosure = getTreeDisclosureIcon(node.hasChildren, isExpanded);
            const textColor = isSel
              ? t.components.selected.foreground
              : role === 'parent'
                ? t.textDim
                : t.text;
            const mutedColor = isSel ? t.components.selected.mutedForeground : t.textDim;
            return (
              <View
                style={[
                  styles.treeRow,
                  {
                    height: rowHeight,
                    backgroundColor: isSel ? t.components.selected.background : 'transparent',
                    borderStartColor: isSel ? t.components.selected.border : 'transparent',
                  },
                ]}
              >
                {Array.from({ length: depth }, (_, level) => (
                  <View
                    key={level}
                    style={[styles.guide, { borderStartColor: t.components.divider }]}
                  />
                ))}
                <Pressable
                  onPress={() =>
                    node.hasChildren
                      ? toggle(node)
                      : void selectNode(engine, node.oid, ownsEngine).catch(() => undefined)
                  }
                  accessibilityRole="button"
                  accessibilityLabel={
                    node.hasChildren
                      ? `${isExpanded ? translate('queryUi.collapse') : translate('queryUi.expand')} ${node.name}`
                      : translate('queryUi.selectNode', { name: node.name })
                  }
                  {...a11yState(node.hasChildren ? { expanded: isExpanded } : undefined)}
                  style={styles.branchTrigger}
                >
                  <View style={styles.chevron}>
                    {disclosure ? <Icon name={disclosure} size={16} color={mutedColor} /> : null}
                  </View>
                  <KindGlyph kind={node.kind} />
                </Pressable>
                <Pressable
                  onPress={() =>
                    void selectNode(engine, node.oid, ownsEngine).catch(() => undefined)
                  }
                  {...contextProps(node)}
                  {...treeKeyboardProps(node, isExpanded)}
                  accessibilityRole="button"
                  accessibilityLabel={translate('queryUi.viewDetailsFor', { name: node.name })}
                  {...a11yState({ selected: isSel })}
                  style={styles.nodeTrigger}
                >
                  <Text
                    style={[styles.treeName, { color: textColor }, isSel ? styles.strong : null]}
                    numberOfLines={1}
                  >
                    {node.name}
                  </Text>
                  <Text style={[styles.treeOid, { color: mutedColor }]} numberOfLines={1}>
                    {shortOid(node.oid)}
                  </Text>
                  {role === 'module' || role === 'dependency' ? (
                    <StatusPill
                      tone={role === 'module' ? 'info' : 'warning'}
                      label={role === 'module' ? translate('queryUi.thisMib') : role}
                    />
                  ) : null}
                  <Text style={[styles.count, { color: mutedColor }]}>
                    {node.hasChildren ? node.childCount : ''}
                  </Text>
                </Pressable>
              </View>
            );
          }}
        />
      )}
      <Modal
        visible={Boolean(contextNode)}
        transparent
        animationType={fadeAnimation}
        onRequestClose={() => setContextNode(null)}
      >
        <View style={styles.contextBackdrop}>
          <Card style={styles.contextCard}>
            <SectionTitle>{contextNode?.name ?? translate('queryUi.mibObject')}</SectionTitle>
            <Mono numberOfLines={1}>{contextNode?.oid}</Mono>
            <Button
              title={translate('queryUi.viewDetails')}
              onPress={() => {
                if (contextNode)
                  void selectNode(engine, contextNode.oid, ownsEngine).catch(() => undefined);
                setContextNode(null);
              }}
            />
            <Button
              title={translate('queryUi.walkSubtree')}
              variant="ghost"
              icon="play"
              onPress={() => {
                if (contextNode) void walkFromNode(engine, contextNode.oid, ownsEngine);
                setContextNode(null);
              }}
            />
            <Button
              title={translate('queryUi.copyOid')}
              variant="ghost"
              icon="copy"
              onPress={() => {
                if (contextNode) void copyOid(contextNode.oid);
                setContextNode(null);
              }}
            />
            <Button
              title={translate('queryUi.cancel')}
              variant="text"
              onPress={() => setContextNode(null)}
            />
          </Card>
        </View>
      </Modal>
    </View>
  );

  const openLiveData = () => {
    if (selected) {
      void dispatchAction('browse:open-selected-live');
      return;
    }
    useAppStore.getState().setTab('liveMibs');
    replaceRouteForTab('liveMibs');
  };
  const browseHeader = (
    <PageHeader
      title={translateNow('shellUi.nav.browse')}
      back={
        stacked && selected
          ? {
              label: translate('queryUi.backToTree'),
              onPress: () => useAppStore.getState().setSelected(null),
            }
          : undefined
      }
      actions={
        <View style={styles.headerActions}>
          {stacked ? (
            <Button
              title={translate('queryUi.liveData')}
              icon="live"
              small
              variant="ghost"
              onPress={openLiveData}
            />
          ) : null}
          {unified && stacked ? (
            <Button
              title={translate('queryUi.importMib')}
              icon="import"
              small
              variant="ghost"
              onPress={() => useAppStore.getState().setBrowserImportOpen(true)}
            />
          ) : null}
        </View>
      }
    />
  );

  if (stacked) {
    return (
      <View style={styles.container}>
        {browseHeader}
        {selected ? <DetailPanel unified={unified} stacked /> : navigator}
        {selected ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={translate('queryUi.openControls')}
            onPress={() => {
              const state = useAppStore.getState();
              state.setOid(selected.oid);
              state.setOidName(selected.name);
              state.setBrowserConsoleOpen(true);
            }}
            style={[
              styles.operationFab,
              { backgroundColor: t.components.primaryButton.background },
            ]}
          >
            <Icon name="play" color={t.components.primaryButton.foreground} />
            <Text
              style={[styles.operationFabText, { color: t.components.primaryButton.foreground }]}
            >
              {translate('queryUi.runShort')}
            </Text>
          </Pressable>
        ) : null}
        <Modal
          visible={Boolean(selected && consoleOpen)}
          transparent
          animationType={slideAnimation}
          onRequestClose={() => useAppStore.getState().setBrowserConsoleOpen(false)}
        >
          <View style={styles.phoneSheetBackdrop}>
            <View style={[styles.phoneSheet, { backgroundColor: t.bg, borderColor: t.border }]}>
              <View style={[styles.consoleHead, { borderBottomColor: t.components.divider }]}>
                <Text style={[styles.consoleTitle, { color: t.text }]}>
                  {translate('queryUi.operationControls')}
                </Text>
                <Button
                  title={translate('queryUi.close')}
                  small
                  variant="ghost"
                  onPress={() => void dispatchAction('browse:hide-console')}
                />
              </View>
              <QueryScreen info={info} embedded />
            </View>
          </View>
        </Modal>
        {unified ? <MibImportModal /> : null}
      </View>
    );
  }

  const inspector = selected ? <DetailPanel unified={unified} /> : <BrowseInspectorEmpty />;
  const browserSplit = (
    <ContainerAwareSplitWorkspace
      workspace="browse"
      {...BROWSE_NAVIGATOR_SPLIT_MINIMUMS}
      inactivePane={selected ? 'secondary' : 'primary'}
      inactiveSecondaryHeader={
        selected ? (
          <View style={[styles.tabletDrawerBar, { borderBottomColor: t.components.divider }]}>
            <Button
              title={translate('queryUi.openTreeDrawer')}
              icon="tree"
              small
              variant="ghost"
              onPress={() => {
                setCatalogDrawerOpen(false);
                setTabletDrawerOpen(true);
              }}
            />
          </View>
        ) : undefined
      }
      primaryDrawer={
        selected
          ? {
              open: tabletDrawerOpen,
              onClose: () => setTabletDrawerOpen(false),
              accessibilityLabel: translate('queryUi.treeDrawer'),
              closeLabel: translate('queryUi.closeTreeDrawer'),
            }
          : undefined
      }
      primary={navigator}
      secondary={inspector}
    />
  );
  const openCatalogDrawer = () => {
    setTabletDrawerOpen(false);
    setCatalogDrawerOpen(true);
  };
  const browserMain = unified ? (
    <BrowseSplitWorkspace
      expanded={mode === 'expanded'}
      selected={Boolean(selected)}
      moduleStrip={
        <MibModuleStrip
          catalogLabel={translate('queryUi.openCatalogDrawer')}
          onOpenCatalog={openCatalogDrawer}
        />
      }
      catalog={<MibCatalogPane />}
      navigator={navigator}
      inspector={inspector}
      treeDrawer={{
        open: tabletDrawerOpen,
        onOpen: () => {
          setCatalogDrawerOpen(false);
          setTabletDrawerOpen(true);
        },
        onClose: () => setTabletDrawerOpen(false),
        accessibilityLabel: translate('queryUi.treeDrawer'),
        openLabel: translate('queryUi.openTreeDrawer'),
        closeLabel: translate('queryUi.closeTreeDrawer'),
      }}
      catalogDrawer={{
        open: catalogDrawerOpen,
        onOpen: openCatalogDrawer,
        onClose: () => setCatalogDrawerOpen(false),
        accessibilityLabel: translate('queryUi.catalogDrawer'),
        openLabel: translate('queryUi.openCatalogDrawer'),
        closeLabel: translate('queryUi.closeCatalogDrawer'),
      }}
    />
  ) : (
    browserSplit
  );
  const console =
    unified && consoleOpen ? (
      <View style={[styles.operationConsole, { backgroundColor: t.bg }]}>
        <View style={[styles.consoleHead, { borderBottomColor: t.components.divider }]}>
          <View style={styles.consoleTitleRow}>
            <Text style={[styles.consoleTitle, { color: t.text }]}>
              {translate('queryUi.console')}
            </Text>
            {running ? (
              <StatusPill tone="success" dot label={translate('queryUi.running')} />
            ) : null}
          </View>
          <Button
            title={translate('queryUi.hideConsoleShort')}
            small
            variant="ghost"
            onPress={() => void dispatchAction('browse:hide-console')}
          />
        </View>
        <QueryScreen info={info} embedded />
      </View>
    ) : undefined;

  return (
    <View style={styles.container}>
      {browseHeader}
      <VerticalDockWorkspace storageId="mib-navigation" main={browserMain} dock={console} />
      {unified ? <MibImportModal /> : null}
    </View>
  );
}

function BrowseInspectorEmpty() {
  const translate = useTranslate();
  return (
    <View style={styles.inspectorEmpty}>
      <EmptyState
        icon="browse"
        title={translate('queryUi.selectMibObject')}
        hint={translate('queryUi.selectMibObjectHint')}
      />
    </View>
  );
}

async function copyOid(oid: string): Promise<void> {
  const { pushToast } = useAppStore.getState();
  try {
    if (Platform.OS === 'web') {
      await copyResultText(oid);
      pushToast({ tone: 'success', message: translateNow('queryUi.oidCopied', { oid }) });
    } else await Share.share({ message: oid });
  } catch {
    pushToast({ tone: 'error', message: translateNow('queryUi.oidCopyFailed', { oid }) });
  }
}

function DetailPanel({
  unified = false,
  stacked = false,
}: {
  unified?: boolean;
  stacked?: boolean;
}) {
  const translate = useTranslate();
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  const selected = useAppStore((s) => s.selected)!;
  const writable =
    selected.access === 'read-write' ||
    selected.access === 'read-create' ||
    selected.access === 'write-only';
  const gettable =
    (selected.kind === 'scalar' || selected.kind === 'column') &&
    selected.access !== 'not-accessible';

  return (
    <View style={[styles.inspector, { backgroundColor: t.bg }]}>
      <ScrollView
        contentContainerStyle={[styles.inspectorContent, stacked ? styles.stackedContent : null]}
      >
        <View style={styles.detailHead}>
          <Text accessibilityRole="header" style={[styles.detailName, { color: t.text }]}>
            {selected.name}
          </Text>
          {stacked ? null : (
            <IconButton
              icon="close"
              label={translate('queryUi.close')}
              onPress={() => useAppStore.getState().setSelected(null)}
            />
          )}
        </View>
        <View style={styles.detailPills}>
          <StatusPill tone="info" label={selected.kind} />
          {selected.module ? <StatusPill tone="neutral" label={selected.module} /> : null}
          <StatusPill
            tone={writable ? 'warning' : 'neutral'}
            label={writable ? translate('queryUi.writable') : translate('queryUi.readOnly')}
          />
        </View>
        <View style={styles.oidRow}>
          <View style={styles.oidText}>
            <Mono size={13}>{selected.oid}</Mono>
          </View>
          <IconButton
            icon="copy"
            label={translate('queryUi.copyOid')}
            onPress={() => void copyOid(selected.oid)}
          />
        </View>
        <View style={styles.detailActions}>
          {gettable ? (
            <Button
              title="Get"
              small
              onPress={() =>
                unified
                  ? void prepareNodeOperation(engine, selected, 'get', {}, ownsEngine)
                  : getFromNode(engine, selected, ownsEngine)
              }
            />
          ) : null}
          <Button
            title={translate('queryUi.walkHere')}
            small
            variant={gettable ? 'ghost' : 'primary'}
            onPress={() =>
              unified
                ? void prepareNodeOperation(engine, selected, 'walk', {}, ownsEngine)
                : walkFromNode(engine, selected.oid, ownsEngine)
            }
          />
          {unified ? (
            <Button
              title="Get Next"
              small
              variant="ghost"
              onPress={() => void prepareNodeOperation(engine, selected, 'getNext', {}, ownsEngine)}
            />
          ) : null}
          {writable ? (
            <Button
              title={translate('queryUi.setValue')}
              small
              variant="ghost"
              onPress={() =>
                unified
                  ? void prepareNodeOperation(
                      engine,
                      selected,
                      'set',
                      { execute: false },
                      ownsEngine,
                    )
                  : setFromNode(selected)
              }
            />
          ) : null}
          {selected.kind === 'notification' ? (
            <Button
              title={translate('queryUi.sendThisTrap')}
              icon="send"
              small
              variant="ghost"
              onPress={() => void trapFromNode(engine, selected, ownsEngine)}
            />
          ) : null}
        </View>
        {nodeMetadataRows(selected).map(({ label, value }) => (
          <KV key={label} k={label} v={value} />
        ))}
        {selected.description ? (
          <Text style={[styles.desc, { color: t.text }]}>
            {/* Source indentation is layout of the MIB file, not of the text. */}
            {selected.description.replace(/\n[ \t]+/g, '\n')}
          </Text>
        ) : null}
      </ScrollView>
    </View>
  );
}

function KV({ k, v }: { k: string; v: string }) {
  const t = useTheme();
  return (
    <View style={[styles.kv, { borderBottomColor: t.components.divider }]}>
      <Text style={[styles.kvKey, { color: t.textDim }]}>{k}</Text>
      <Text style={[styles.kvVal, { color: t.text }, breakAnywhere]}>{v}</Text>
    </View>
  );
}

function HighlightedValue({
  hit,
  field,
  value,
}: {
  hit: MibSearchHit;
  field: 'name' | 'oid';
  value: string;
}) {
  const t = useTheme();
  return highlightSegments(value, hit.highlights, field).map((segment, index) => (
    <Text
      key={`${segment.text}-${index}`}
      style={segment.highlighted ? { color: t.accent, fontWeight: '900' } : undefined}
    >
      {segment.text}
    </Text>
  ));
}

/** Below this height two panes leave neither usable (a phone in landscape). */
const SHORT_HEIGHT = 500;

/** Long dotted names have no break opportunity on the web. */
const breakAnywhere =
  Platform.OS === 'web' ? ({ overflowWrap: 'anywhere' } as unknown as TextStyle) : null;

const styles = StyleSheet.create({
  container: { flex: 1 },
  navigator: { flex: 1, minWidth: 0, minHeight: 0 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  operationConsole: { flex: 1, minWidth: 0, minHeight: 0 },
  consoleHead: {
    minHeight: 42,
    borderBottomWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  consoleTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  consoleTitle: { fontSize: 15, fontWeight: '600' },
  focusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  focusMain: { minWidth: 150 },
  focusTitle: { fontSize: 15, fontWeight: '600' },
  dependencyWrap: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  moduleSelect: { paddingHorizontal: 12, paddingTop: 8 },
  searchWrap: { paddingHorizontal: 12, paddingVertical: 8 },
  searchFieldRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchField: { flex: 1 },
  searchStatus: { fontSize: 12, lineHeight: 16, marginTop: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: { flex: 1, minWidth: 0 },
  tree: { flex: 1 },
  treeRow: { flexDirection: 'row', alignItems: 'center', borderStartWidth: 3, paddingStart: 4 },
  guide: { alignSelf: 'stretch', width: 8, marginStart: 4, borderStartWidth: 1 },
  branchTrigger: {
    alignSelf: 'stretch',
    width: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  chevron: { width: 18, alignItems: 'center' },
  nodeTrigger: {
    flex: 1,
    minWidth: 0,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingEnd: 12,
  },
  treeName: { flexShrink: 1, fontSize: 14 },
  strong: { fontWeight: '600' },
  treeOid: { flex: 1, minWidth: 0, fontSize: 12, fontFamily: 'monospace' },
  count: { minWidth: 24, textAlign: 'right', fontSize: 12 },
  operationFab: {
    position: 'absolute',
    end: 16,
    bottom: 16,
    minHeight: 48,
    minWidth: 96,
    borderRadius: 8,
    paddingHorizontal: 16,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
  },
  operationFabText: { fontSize: 14, fontWeight: '700' },
  phoneSheetBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.46)' },
  phoneSheet: {
    height: '88%',
    borderTopWidth: 1,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    overflow: 'hidden',
  },
  tabletDrawerBar: {
    minHeight: 48,
    borderBottomWidth: 1,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  contextBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.42)',
    padding: 12,
  },
  contextCard: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  inspector: { flex: 1, minWidth: 0, minHeight: 0 },
  inspectorContent: { padding: 16, paddingBottom: 32 },
  // Keeps the last line clear of the floating run button.
  stackedContent: { paddingBottom: 88 },
  inspectorEmpty: { flex: 1, justifyContent: 'center', padding: 24 },
  detailHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  detailName: { flex: 1, fontSize: 17, fontWeight: '700' },
  detailPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  oidRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  oidText: { flex: 1, minWidth: 0 },
  detailActions: { flexDirection: 'row', gap: 8, marginVertical: 12, flexWrap: 'wrap' },
  kv: { flexDirection: 'row', gap: 8, paddingVertical: 8, borderBottomWidth: 1 },
  kvKey: { fontSize: 13, width: 88 },
  kvVal: { fontSize: 13, flex: 1, minWidth: 0 },
  desc: { fontSize: 14, lineHeight: 20, marginTop: 12 },
  lookupEmpty: { padding: 12, gap: 8 },
});
