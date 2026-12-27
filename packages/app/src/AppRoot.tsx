import { useEngineInfo } from './use-engine-info';
import { useCallback, useContext, useEffect, useMemo, useState, useRef } from 'react';
import { Alert, Linking, Platform, View, StyleSheet } from 'react-native';
import { ThemeRecoveryBoundary } from './components/ThemeRecoveryBoundary';
import {
  FocusPressable,
  a11yState,
  Button,
  CODE_OSS_DEFAULT_THEMES,
  Dialog,
  Icon,
  Label,
  ListRow,
  SafeAreaInsetsProvider,
  Text,
  ThemeProvider,
  getCodeOssDefaultTheme,
  LtrText,
  UiStringsProvider,
  useTheme,
  MotionProvider,
  type IconName,
  rovingProps,
} from '@mibbeacon/ui';
import type { ThemeDescriptor } from '@mibbeacon/ui/theme-values';
import type {
  DecodedVarbind,
  EngineEvent,
  PacketTraceEvent,
  PacketTraceServiceStatus,
  TrapRecord,
} from '@mibbeacon/core/client';
import { useEngine, useEngineOwnership } from './engine-context';
import { configureThemeStorage, useAppStore, type Tab } from './store';
import { createI18n, isRtlLocale, type I18nInstance } from './i18n';
import { formatMessage, setActiveI18n, translateNow } from './i18n/runtime';
import type { RawThemeImportFile } from './theme-import';
import type { ThemeStorageAdapter } from './theme-storage';
import {
  prepareHydratedLayoutDirection,
  type HostLayoutDirectionAdapter,
} from './layout-direction';
import {
  handleResolverEvent,
  loadChildren,
  refreshModules,
  refreshResolverState,
  refreshAgentProfiles,
  refreshAgentGroups,
  refreshTrapRecords,
  invalidateTrapRecordAuthority,
  refreshTrapReceiverStatus,
  refreshLoadedOidLookups,
  openGlobalCatalogObject,
  respondResolverConsent,
  disposeResolverSourceController,
  disposeResolverCacheClearController,
} from './actions';
import { BrowseScreen } from './screens/BrowseScreen';
import { QueryScreen } from './screens/QueryScreen';
import { TrapsScreen } from './screens/TrapsScreen';
import { MibsScreen } from './screens/MibsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { AgentsScreen } from './screens/AgentsScreen';
import { ToolsScreen } from './screens/ToolsScreen';
import type { ChartPngExport } from './components/ToolLineChart';
import {
  disposeToolsPersistentCollectionsController,
  toolsPersistentCollectionsController,
} from './tools-persistent-collections';
import { disposeTrapPersistentCollectionsController } from './trap-persistent-collections';
import { disposeAgentPersistentCollectionsController } from './agent-persistent-collections';
import { disposeQueryArtifactCollectionsController } from './query-artifact-collections';
import { disposePatternPersistentCollectionsController } from './pattern-persistent-collections';
import { LiveMibsScreen } from './screens/LiveMibsScreen';
import {
  ResponsiveLayoutProvider,
  ResponsivePage,
  useKeyboardFreeHeight,
  useResponsiveLayout,
} from './responsive-context';
import {
  getCompactBottomNavigationItems,
  getCompactOverflowTabs,
  getNavigationTabs,
  isCompactOverflowTab,
  type CompactNavigationItem,
  type NavigationTab,
} from './navigation';
import { routeForTab, tabFromUrl } from './routes';
import { SHORTCUTS, subscribeCommandPaletteShortcut } from './browser-shortcuts';
import { FileImportReviewModal } from './components/FileImportFlow';
import { CommandPalette } from './components/CommandPalette';
import type { CommandPaletteView } from './components/CommandPalette';
import { ToastHost } from './components/ToastHost';
import { MibBeaconMark } from './components/MibBeaconMark';
import { AccountMenu } from './components/AccountMenu';
import { AppNavigation } from './components/AppNavigation';
import { PacketConsole } from './components/PacketConsole';
import { RegisteredQueryActions } from './components/RegisteredQueryActions';
import { RegisteredResolverCacheActions } from './components/RegisteredResolverCacheActions';
import { RegisteredResolverActions } from './components/RegisteredResolverActions';
import { ApplianceSessionContext, RegisteredApplianceActions } from './appliance-context';
import { syncNotificationPreferences } from './notification-engine-sync';
import { isPacketConsoleBeside, packetConsoleSideWidth, packetDockHeight } from './packet-console';
import {
  createInitialFileSelection,
  stageAcquiredFileImport,
  type RawSelectedFile,
} from './file-import';
import {
  applyPaletteCommandEffect,
  createPaletteAppAction,
  createBrowserPaletteHistoryStorage,
  getPaletteCommands,
  type PaletteCommand,
  type PaletteHistoryStorage,
} from './command-palette';
import { ActionRegistry, resolveActionPlatform, type AppAction } from './action-registry';
import {
  ActionRegistryProvider,
  useActionPlatform,
  useActionRegistry,
  useActionRegistrySnapshot,
  useRegisteredActions,
  useRegisteredActionDispatcher,
} from './action-registry-react';
import { catalogFallbackActions } from './keyboard-action-catalog';
import { acquireBrowserThemeFiles } from './theme-file-picker';
import { prepareThemeImports } from './theme-import';
import { PacketBootstrapCoordinator } from './packet-bootstrap-coordinator';
import { createFrameBatcher } from './frame-batcher';
import { I18nContext, useTranslate } from './i18n/context';
import { localeOptions } from './i18n/audit';
import { useSystemReducedMotion } from './system-reduced-motion';
import { EngineEffectHarness } from './engine-effect-harness';
import { runEngineOwnedContinuation } from './engine-owned-continuation';
import { cleanupAcceptedEngineHandles } from './engine-start-arbitration';
import {
  createBrowserNotificationAdapter,
  showIfPermitted,
  notifyWatchAlert,
  type HostNotificationAdapter,
} from './notification-delivery';

const TABBAR_BASE_PADDING = 6;

function authorizeActionConfirmation(action: AppAction): boolean | Promise<boolean> {
  const confirmation = action.confirmation;
  if (confirmation.kind === 'none') return true;
  const prompt = [confirmation.title, confirmation.description].filter(Boolean).join('\n\n');
  if (Platform.OS === 'web' && typeof globalThis.confirm === 'function') {
    return globalThis.confirm(prompt);
  }
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const settle = (accepted: boolean) => {
      if (settled) return;
      settled = true;
      resolve(accepted);
    };
    Alert.alert(
      confirmation.title,
      confirmation.description,
      [
        { text: translateNow('shellUi.app.cancel'), style: 'cancel', onPress: () => settle(false) },
        {
          text: translateNow('shellUi.app.continue'),
          style: confirmation.kind === 'destructive' ? 'destructive' : 'default',
          onPress: () => settle(true),
        },
      ],
      { cancelable: true, onDismiss: () => settle(false) },
    );
  });
}

export interface HostUpdateStatus {
  phase:
    | 'disabled'
    | 'idle'
    | 'checking'
    | 'available'
    | 'not-available'
    | 'downloading'
    | 'downloaded'
    | 'error';
  currentVersion: string;
  availableVersion?: string;
  percent?: number;
  message?: string;
}

export interface HostUpdateAdapter {
  get(): Promise<{ preferences: { automaticChecks: boolean }; status: HostUpdateStatus } | null>;
  setAutomaticChecks(enabled: boolean): ReturnType<HostUpdateAdapter['get']>;
  check(): Promise<HostUpdateStatus | null>;
  download(): Promise<HostUpdateStatus | null>;
  install(): Promise<void>;
  onStatus(listener: (status: HostUpdateStatus) => void): () => void;
}

export interface AppHostAdapter {
  canOpenWindow: boolean;
  newWindow: () => void;
  setWindowTitle?: (title: string) => void;
  layoutDirection?: HostLayoutDirectionAdapter;
  updates?: HostUpdateAdapter;
  subscribeOpenFiles?: (listener: (files: RawSelectedFile[]) => void) => () => void;
  savePacketCapture?: (capture: PacketCaptureExportReader) => Promise<void>;
  shareChartPng?: (capture: ChartPngExport) => Promise<void>;
  notifications?: HostNotificationAdapter;
  themeStorage?: ThemeStorageAdapter;
  pickThemeFiles?: () => Promise<RawThemeImportFile[]>;
}

export interface PacketCaptureExportReader {
  fileName: string;
  byteLength: number;
  /** Defaults to a packet capture when omitted. */
  mimeType?: string;
  dialogTitle?: string;
  readChunk(offset: number): Promise<{ base64: string; nextOffset: number; done: boolean }>;
}

export function AppRoot({
  host,
  paletteHistoryStorage,
  safeAreaTopInset = 0,
  safeAreaBottomInset = 0,
  safeAreaLeftInset = 0,
  safeAreaRightInset = 0,
}: {
  host?: AppHostAdapter;
  paletteHistoryStorage?: PaletteHistoryStorage;
  safeAreaTopInset?: number;
  safeAreaBottomInset?: number;
  safeAreaLeftInset?: number;
  safeAreaRightInset?: number;
}) {
  return (
    <ResponsiveLayoutProvider>
      <ThemedAppRoot
        host={host}
        paletteHistoryStorage={paletteHistoryStorage}
        safeAreaTopInset={safeAreaTopInset}
        safeAreaBottomInset={safeAreaBottomInset}
        safeAreaLeftInset={safeAreaLeftInset}
        safeAreaRightInset={safeAreaRightInset}
      />
    </ResponsiveLayoutProvider>
  );
}

function ThemedAppRoot({
  host,
  paletteHistoryStorage,
  safeAreaTopInset,
  safeAreaBottomInset,
  safeAreaLeftInset,
  safeAreaRightInset,
}: {
  host?: AppHostAdapter;
  paletteHistoryStorage?: PaletteHistoryStorage;
  safeAreaTopInset: number;
  safeAreaBottomInset: number;
  safeAreaLeftInset: number;
  safeAreaRightInset: number;
}) {
  const { mode } = useResponsiveLayout();
  const themeMode = useAppStore((state) => state.themeMode);
  const lightThemeId = useAppStore((state) => state.lightThemeId);
  const darkThemeId = useAppStore((state) => state.darkThemeId);
  const installedThemes = useAppStore((state) => state.installedThemes);
  const densityMode = useAppStore((state) => state.densityMode);
  const localePreference = useAppStore((state) => state.localePreference);
  const localeHydrated = useAppStore((state) => state.localeHydrated);
  const motionResolution = useAppStore((state) => state.motionResolution);
  useSystemReducedMotion();
  const [i18nInstance, setI18nInstance] = useState<I18nInstance>();
  const [previewTheme, setPreviewTheme] = useState<ThemeDescriptor | null>(null);
  const actionRegistry = useMemo(() => new ActionRegistry(), []);
  const actionPlatform = resolveActionPlatform(Platform.OS, Boolean(host));
  useEffect(() => {
    void configureThemeStorage(host?.themeStorage ?? paletteHistoryStorage);
  }, [host?.themeStorage, paletteHistoryStorage]);
  useEffect(() => {
    let active = true;
    const systemLocales =
      typeof navigator !== 'undefined' && navigator.language
        ? [navigator.language]
        : [Intl.DateTimeFormat().resolvedOptions().locale];
    void createI18n(localeOptions(localePreference, systemLocales))
      .then((instance) => {
        if (!active) return;
        if (typeof document !== 'undefined') {
          document.documentElement.lang = instance.language;
          document.documentElement.dir = isRtlLocale(instance.language) ? 'rtl' : 'ltr';
        }
        // Before the state update, so the re-render reads the new language everywhere.
        setActiveI18n(instance);
        setI18nInstance(instance);
        prepareHydratedLayoutDirection(
          host?.layoutDirection,
          localeHydrated,
          isRtlLocale(instance.language) ? 'rtl' : 'ltr',
        );
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [host?.layoutDirection, localeHydrated, localePreference]);
  const uiStrings = useMemo(
    () => ({
      close: formatMessage(i18nInstance, 'shellUi.app.close'),
      closeNamed: (name: string) => formatMessage(i18nInstance, 'shellUi.app.closeNamed', { name }),
      noOptions: formatMessage(i18nInstance, 'shellUi.app.noOptions'),
      clearSearch: formatMessage(i18nInstance, 'shellUi.app.clearSearch'),
      showMore: formatMessage(i18nInstance, 'shellUi.app.showMore'),
    }),
    [i18nInstance],
  );
  const density =
    densityMode === 'auto' ? (mode === 'expanded' ? 'compact' : 'comfortable') : densityMode;
  const lightTheme =
    (previewTheme?.scheme === 'light' ? previewTheme : undefined) ??
    getCodeOssDefaultTheme(lightThemeId) ??
    installedThemes.find(({ id, scheme }) => id === lightThemeId && scheme === 'light');
  const darkTheme =
    (previewTheme?.scheme === 'dark' ? previewTheme : undefined) ??
    getCodeOssDefaultTheme(darkThemeId) ??
    installedThemes.find(({ id, scheme }) => id === darkThemeId && scheme === 'dark');
  return (
    <SafeAreaInsetsProvider
      topInset={safeAreaTopInset}
      bottomInset={safeAreaBottomInset}
      leftInset={safeAreaLeftInset}
      rightInset={safeAreaRightInset}
    >
      <ThemeRecoveryBoundary>
        <ThemeProvider
          mode={previewTheme?.scheme ?? themeMode}
          density={density}
          lightTheme={lightTheme}
          darkTheme={darkTheme}
        >
          <MotionProvider resolution={motionResolution}>
            <ActionRegistryProvider
              registry={actionRegistry}
              platform={actionPlatform}
              authorizeConfirmation={authorizeActionConfirmation}
            >
              <I18nContext.Provider value={i18nInstance}>
                <UiStringsProvider strings={uiStrings}>
                  <ResponsiveAppRoot
                    host={host}
                    paletteHistoryStorage={paletteHistoryStorage}
                    safeAreaBottomInset={safeAreaBottomInset}
                    i18n={i18nInstance}
                    onPreviewTheme={setPreviewTheme}
                    onClearThemePreview={() => setPreviewTheme(null)}
                  />
                </UiStringsProvider>
              </I18nContext.Provider>
            </ActionRegistryProvider>
          </MotionProvider>
        </ThemeProvider>
      </ThemeRecoveryBoundary>
    </SafeAreaInsetsProvider>
  );
}

/** How long an off-route command waits for its screen to register the real action. */
const FOLLOW_THROUGH_MS = 4_000;
const reportFollowThroughError = (message: string) =>
  useAppStore.getState().pushToast({ tone: 'error', message });

function ResponsiveAppRoot({
  host,
  paletteHistoryStorage,
  safeAreaBottomInset,
  i18n,
  onPreviewTheme,
  onClearThemePreview,
}: {
  host?: AppHostAdapter;
  paletteHistoryStorage?: PaletteHistoryStorage;
  safeAreaBottomInset: number;
  i18n?: I18nInstance;
  onPreviewTheme: (theme: ThemeDescriptor) => void;
  onClearThemePreview: () => void;
}) {
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const actionRegistry = useActionRegistry();
  const actionPlatform = useActionPlatform();
  const notificationPreferences = useAppStore((state) => state.notificationPreferences);
  const sharedEngine = useContext(ApplianceSessionContext) !== null;
  useEffect(() => {
    void syncNotificationPreferences(
      engine.automation?.settings,
      notificationPreferences,
      sharedEngine,
    ).catch(() => undefined);
  }, [engine, notificationPreferences, sharedEngine]);
  const notificationAdapter = useMemo(
    () => host?.notifications ?? createBrowserNotificationAdapter(),
    [host?.notifications],
  );
  const t = useTheme();
  const translate = useTranslate();
  const { mode, width } = useResponsiveLayout();
  const windowHeight = useKeyboardFreeHeight();
  const consoleOpen = useAppStore((state) => state.packetConsoleOpen);
  const consolePlacement = useAppStore((state) => state.packetConsolePlacement);
  const consoleBeside = isPacketConsoleBeside(mode, windowHeight, consoleOpen, consolePlacement);
  const tab = useAppStore((s) => s.tab);
  const setTab = useAppStore((s) => s.setTab);
  const setMibWorkspaceOpen = useAppStore((s) => s.setMibWorkspaceOpen);
  // `i18n` is a dependency of everything that holds translated copy.
  const tabs = useMemo(() => {
    void i18n;
    return getNavigationTabs(mode);
  }, [i18n, mode]);
  const activeTab: Tab = tab;
  const trapCount = useAppStore((s) => s.unreadTrapCount);
  const consent = useAppStore((s) => s.consent);
  const { info, setInfo, infoStatus, infoSnapshot, publishInfo, refreshInfo } =
    useEngineInfo(engine);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [paletteView, setPaletteView] = useState<CommandPaletteView>('commands');
  const installedThemes = useAppStore((state) => state.installedThemes);
  const lightThemeId = useAppStore((state) => state.lightThemeId);
  const darkThemeId = useAppStore((state) => state.darkThemeId);
  const openVsxThemeCatalogEnabled = useAppStore((state) => state.openVsxThemeCatalogEnabled);
  const availableThemes = useMemo(
    () => [...CODE_OSS_DEFAULT_THEMES, ...installedThemes],
    [installedThemes],
  );
  const [browseSearchFocusRequest, setBrowseSearchFocusRequest] = useState(0);
  const [agentProfileCreateRequest, setAgentProfileCreateRequest] = useState(0);
  const handleAgentProfileCreateRequest = useCallback(() => setAgentProfileCreateRequest(0), []);
  const resolvedPaletteStorage = useMemo(
    () => paletteHistoryStorage ?? createBrowserPaletteHistoryStorage(),
    [paletteHistoryStorage],
  );
  const legacyPaletteCommands = useMemo(
    () => getPaletteCommands(tabs, Boolean(host?.canOpenWindow)),
    [host?.canOpenWindow, tabs],
  );
  const selectTab = useCallback(
    (next: Tab) => {
      setTab(next);
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.history.replaceState(null, '', routeForTab(next));
      }
    },
    [setTab],
  );
  const navigateToQuery = useCallback(() => selectTab('query'), [selectTab]);

  useEffect(() => {
    if (mode !== 'compact') setMoreOpen(false);
  }, [mode]);

  useEffect(() => {
    const apply = (url: string | null) => {
      const next = url ? tabFromUrl(url) : null;
      if (next) setTab(next);
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const sync = () => apply(window.location.href);
      sync();
      window.addEventListener('hashchange', sync);
      window.addEventListener('popstate', sync);
      return () => {
        window.removeEventListener('hashchange', sync);
        window.removeEventListener('popstate', sync);
      };
    }
    void Linking.getInitialURL().then(apply);
    const subscription = Linking.addEventListener('url', ({ url }) => apply(url));
    return () => subscription.remove();
  }, [setTab]);

  useEffect(() => {
    if (!host?.subscribeOpenFiles) return;
    return host.subscribeOpenFiles((files) => {
      const state = useAppStore.getState();
      void runEngineOwnedContinuation(
        () =>
          stageAcquiredFileImport({ status: 'selected', files }, state.modules, (module) =>
            engine.mibs.replacementGroup(module),
          ),
        ownsEngine,
        (review) => {
          state.setFileImportDraft({
            review,
            selected: [...createInitialFileSelection(review)],
            replacements: [],
            handleId: null,
            visible: true,
          });
          state.setTab('browse');
          if (Platform.OS === 'web' && typeof window !== 'undefined') {
            window.history.replaceState(null, '', routeForTab('browse'));
          }
        },
        (cause) => {
          console.error('OS_OPEN_FILE_REVIEW_FAILED', cause);
          state.setResolverError(
            translateNow('shellUi.app.openFileReviewFailed', {
              reason: cause instanceof Error ? cause.message : String(cause),
            }),
          );
        },
      );
    });
  }, [engine, host, ownsEngine]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    return subscribeCommandPaletteShortcut(window, !host, () => {
      setShortcutsOpen(false);
      setPaletteOpen((open) => {
        if (!open) setPaletteView('commands');
        else onClearThemePreview();
        return !open;
      });
    });
  }, [host, onClearThemePreview]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const editable =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable;
      if (event.key === 'Escape' && shortcutsOpen) setShortcutsOpen(false);
      else if (event.key === '?' && !editable && !paletteOpen) {
        event.preventDefault();
        setShortcutsOpen((value) => !value);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paletteOpen, shortcutsOpen]);

  const executePaletteCommand = useCallback(
    (command: PaletteCommand) => {
      const state = useAppStore.getState();
      let keepOpen = false;
      applyPaletteCommandEffect(command.effect, {
        navigate: selectTab,
        focusBrowseSearch: () => setBrowseSearchFocusRequest((request) => request + 1),
        importMib: () => state.setBrowserImportOpen(true),
        openThemePicker: () => {
          keepOpen = true;
          setPaletteView('theme-picker');
        },
        openThemeCatalog: () => {
          keepOpen = true;
          setPaletteView('theme-catalog');
        },
        importTheme: () => {
          void (async () => {
            try {
              const files = await (host?.pickThemeFiles?.() ?? acquireBrowserThemeFiles());
              if (!files.length) return;
              const imported = prepareThemeImports(files);
              state.installThemes(imported.themes);
              state.pushToast({
                tone: imported.warnings.length ? 'warn' : 'success',
                message: [
                  translateNow('shellUi.app.themesInstalled', { count: imported.themes.length }),
                  ...imported.warnings.slice(0, 1),
                ].join(' · '),
              });
            } catch (cause) {
              state.pushToast({
                tone: 'error',
                message: cause instanceof Error ? cause.message : String(cause),
              });
            }
          })();
        },
        createAgentProfile: () => setAgentProfileCreateRequest((request) => request + 1),
        showShortcuts: () => setShortcutsOpen(true),
        newWindow: host?.canOpenWindow ? host.newWindow : undefined,
        prepareQuery: state.setQueryOperation,
        openTraps: state.setTrapMode,
      });
      return keepOpen ? false : undefined;
    },
    [host, selectTab],
  );

  const staticActions = useMemo<AppAction[]>(
    () =>
      legacyPaletteCommands.map((command) =>
        createPaletteAppAction(command, executePaletteCommand),
      ),
    [executePaletteCommand, legacyPaletteCommands],
  );
  useRegisteredActions(staticActions);
  const followUp = useRef<{ id: string; until: number } | null>(null);
  const catalogFallbacks = useMemo(() => {
    void i18n;
    return catalogFallbackActions(
      selectTab,
      () => setMibWorkspaceOpen(true),
      (id) => {
        followUp.current = { id, until: Date.now() + FOLLOW_THROUGH_MS };
      },
    );
  }, [i18n, selectTab, setMibWorkspaceOpen]);
  useRegisteredActions(catalogFallbacks, -100);
  const registeredActions = useActionRegistrySnapshot();
  const followThrough = useRegisteredActionDispatcher(reportFollowThroughError);
  useEffect(() => {
    const pending = followUp.current;
    if (!pending) return;
    if (Date.now() > pending.until) {
      followUp.current = null;
      return;
    }
    const owned = registeredActions.find((action) => action.id === pending.id);
    // Wait for the screen's own registration to replace the navigation fallback.
    if (!owned || catalogFallbacks.includes(owned) || !owned.enabled.value) return;
    followUp.current = null;
    setPaletteOpen(false);
    void followThrough(pending.id);
  }, [catalogFallbacks, followThrough, registeredActions]);
  const paletteCommands = useMemo(
    () =>
      registeredActions.filter(
        (action) => action.palette.exposed && action.platforms.includes(actionPlatform),
      ),
    [actionPlatform, registeredActions],
  );

  const executeRegisteredAction = useCallback(
    (action: AppAction) =>
      actionRegistry.execute(action.id, actionPlatform, authorizeActionConfirmation),
    [actionPlatform, actionRegistry],
  );
  const executeRegisteredActionById = useCallback(
    (actionId: string) =>
      actionRegistry.execute(actionId, actionPlatform, authorizeActionConfirmation),
    [actionPlatform, actionRegistry],
  );

  const commitTheme = useCallback(
    (theme: ThemeDescriptor) => {
      const state = useAppStore.getState();
      state.setThemeForScheme(theme.scheme, theme.id);
      state.setThemeMode(theme.scheme);
      onClearThemePreview();
    },
    [onClearThemePreview],
  );

  const closePalette = useCallback(() => {
    onClearThemePreview();
    setPaletteOpen(false);
    setPaletteView('commands');
  }, [onClearThemePreview]);

  const openPaletteOid = useCallback(
    async (oid: string) => {
      await openGlobalCatalogObject(engine, oid, ownsEngine);
      if (!ownsEngine()) return;
      selectTab('browse');
    },
    [engine, ownsEngine, selectTab],
  );

  useEffect(() => {
    const label = tabs.find((item) => item.key === activeTab)?.label ?? 'MIB Beacon';
    host?.setWindowTitle?.(`${label} — MIB Beacon`);
  }, [activeTab, host, tabs]);

  useEffect(() => {
    const store = useAppStore.getState;
    toolsPersistentCollectionsController(engine, ownsEngine);
    const lifetime = new EngineEffectHarness(ownsEngine);
    const ownsToken = (token: Parameters<EngineEffectHarness['owns']>[0]) => lifetime.owns(token);
    const applyToken = (token: Parameters<EngineEffectHarness['apply']>[0], mutation: () => void) =>
      lifetime.apply(token, mutation);
    // Every datagram is an event: apply them once per frame.
    const packetFrames = createFrameBatcher<PacketTraceEvent>((events) => {
      if (ownsEngine()) store().addPacketEvents(events);
    });
    const packetBootstrap = new PacketBootstrapCoordinator({
      setHistory: (events) => ownsEngine() && store().setPacketEvents(events),
      append: (event) => packetFrames.push(event),
      clear: () => {
        packetFrames.clear();
        if (ownsEngine()) store().clearPacketEvents();
      },
      setStatus: (status) => ownsEngine() && store().setPacketStatus(status),
      clearStatus: () => ownsEngine() && store().setPacketStatus(null),
    });
    packetBootstrap.cleared();
    packetBootstrap.clearStatus();
    store().resetEngineSessionTransientState();
    setInfo(null);
    store().setModules([]);
    store().setAgentProfiles([]);
    store().setAgentGroups([]);
    store().selectAgentProfile(null);
    store().selectAgentGroup(null);
    store().setResolverSettings(null);
    store().setResolverSources([]);
    store().setResolverCache(null);
    store().setResolverHistory([]);
    store().setResolverError(null);
    store().setTrapRecords([]);
    store().setReceiver({ running: false });
    store().clearChildrenCache();
    const offPackets = engine.events.subscribe('packets', (e: EngineEvent) => {
      if (!ownsEngine()) return;
      if (e.kind === 'packet') packetBootstrap.packet(e.payload as PacketTraceEvent);
      else if (e.kind === 'status' || e.kind === 'persistence-warning') {
        packetBootstrap.status(e.payload as PacketTraceServiceStatus);
      } else if (e.kind === 'cleared') packetBootstrap.cleared();
    });
    const operationFrames = createFrameBatcher<EngineEvent>((events) => {
      if (!ownsEngine()) return;
      const s = store();
      const pdus: unknown[] = [];
      const batch: DecodedVarbind[] = [];
      let batches = 0;
      for (const event of events) {
        if (event.handleId !== s.running) continue;
        if (event.kind === 'pdu') pdus.push(event.payload);
        else {
          batches += 1;
          for (const varbind of event.payload as DecodedVarbind[]) batch.push(varbind);
        }
      }
      if (pdus.length) s.appendOperationPdus(pdus);
      if (!batches) return;
      s.appendResults(batch);
      const stats = store().stats;
      s.setStats({
        count: stats.count + batch.length,
        batches: stats.batches + batches,
        ms: Date.now() - s.walkStart,
      });
    });
    const offOps = engine.events.subscribe('ops', (e: EngineEvent) => {
      const token = lifetime.capture('ops');
      if (!ownsToken(token)) return;
      const s = store();
      if (e.handleId !== s.running) return;
      if (e.kind === 'pdu' || e.kind === 'batch') {
        operationFrames.push(e);
        return;
      }
      // Status and terminal events apply after the values that preceded them.
      operationFrames.flush();
      if (e.kind === 'agent-status') {
        const status = e.payload as {
          agentId: string;
          state: string;
          count?: number;
          error?: { message?: string; code?: string };
        };
        s.setAgentOperationStatus(status.agentId, {
          state: status.state,
          ...(status.count === undefined ? {} : { count: status.count }),
          ...(status.error ? { message: status.error.message ?? status.error.code } : {}),
        });
      } else if (e.kind === 'done') {
        const p = e.payload as { count?: number };
        const st = store().stats;
        s.setStats({
          count: p.count ?? st.count,
          batches: st.batches,
          ms: Date.now() - s.walkStart,
        });
        s.saveQueryResultTab(
          `${s.queryGroupMode ? (s.agentGroups.find((group) => group.id === s.selectedAgentGroupId)?.name ?? translateNow('shellUi.actions.group')) : s.selectedAgentId ? (s.agentProfiles.find((profile) => profile.id === s.selectedAgentId)?.name ?? translateNow('shellUi.actions.agent')) : s.agent.host || translateNow('shellUi.actions.adHoc')} · ${s.queryOperation} · ${s.oid}`,
        );
        s.setRunning(null);
      } else if (e.kind === 'error') {
        const p = e.payload as { message?: string; code?: string };
        if (p.code !== 'CANCELLED') {
          s.setQueryError(p.message ?? p.code ?? translateNow('shellUi.app.walkFailed'));
          if (store().results.length > 0) {
            s.setResultsGap(p.code === 'REQ_TOO_BIG' ? 'limit' : 'error');
          }
        }
        s.setRunning(null);
      }
    });

    const offTraps = engine.events.subscribe('traps', (e: EngineEvent) => {
      if (e.kind === 'trap' || e.kind === 'status') lifetime.invalidate('traps');
      if (e.kind === 'trap' || e.kind === 'removed' || e.kind === 'cleared') {
        lifetime.invalidate('trap-records');
        invalidateTrapRecordAuthority(engine);
      }
      const token = lifetime.capture('traps');
      const eventLifetime = lifetime.capture('trap-event-lifetime');
      if (!ownsToken(eventLifetime)) return;
      if (e.kind === 'trap') {
        store().addTrap(e.payload as TrapRecord);
        void lifetime.settle(
          token,
          () => engine.traps.status(),
          (status) => {
            if (!ownsEngine()) return;
            store().setReceiver({
              running: status.running,
              ...(status.port ? { port: status.port } : {}),
              count: status.count,
              drops: status.drops,
              ...(status.transports ? { transports: status.transports } : {}),
            });
          },
        );
      } else if (e.kind === 'status') {
        const status = e.payload as {
          running: boolean;
          port?: number;
          count?: number;
          drops?: number;
          transports?: ('udp4' | 'udp6')[];
        };
        store().setReceiver({
          running: status.running,
          ...(status.port ? { port: status.port } : {}),
          ...(status.count === undefined ? {} : { count: status.count }),
          ...(status.drops === undefined ? {} : { drops: status.drops }),
          ...(status.transports ? { transports: status.transports } : {}),
        });
      } else if (e.kind === 'removed') {
        for (const id of (e.payload as { ids?: string[] }).ids ?? []) store().removeTrap(id);
      } else if (e.kind === 'cleared') store().clearTraps();
    });

    const offResolver = engine.events.subscribe('resolver', (e: EngineEvent) => {
      const terminal = ['done', 'partial', 'incomplete', 'error', 'cancelled', 'expired'].includes(
        e.kind,
      );
      const eventToken = lifetime.capture('resolver-event-lifetime');
      const errorToken = lifetime.begin(
        terminal ? 'resolver-terminal-error' : `resolver-event-error:${e.handleId ?? 'global'}`,
      );
      const modulesToken = terminal ? lifetime.begin('modules') : null;
      const resolverToken = terminal ? lifetime.begin('resolver') : null;
      const childrenToken = terminal ? lifetime.begin('children') : null;
      const ownsEvent = () => ownsToken(eventToken);
      void handleResolverEvent(engine, e, ownsEvent, terminal)
        .then(async () => {
          if (!ownsEvent() || !modulesToken || !resolverToken || !childrenToken) return;
          await Promise.all([
            refreshModules(engine, () => ownsToken(modulesToken)),
            refreshResolverState(engine, () => ownsToken(resolverToken), true),
          ]);
          await refreshLoadedOidLookups(engine, () => ownsEvent() && ownsToken(modulesToken));
          if (!ownsEvent() || !ownsToken(childrenToken)) return;
          store().clearChildrenCache();
          await loadChildren(engine, '', () => ownsToken(childrenToken));
        })
        .catch((error: unknown) => {
          applyToken(errorToken, () =>
            store().setResolverError(error instanceof Error ? error.message : String(error)),
          );
        });
    });

    // Rule notify actions reach clients only when the engine host has no sink of its own.
    const offAutomation = engine.events.subscribe('automation', (e: EngineEvent) => {
      if (e.kind !== 'notification') return;
      const token = lifetime.capture('trap-event-lifetime');
      void showIfPermitted(notificationAdapter, e.payload as { title: string; body: string }, () =>
        ownsToken(token),
      ).catch(() => undefined);
    });

    const offTools = engine.events.subscribe('tools', (e: EngineEvent) => {
      const eventToken = lifetime.capture('tools-event');
      if (!ownsToken(eventToken)) return;
      if (e.kind === 'watch-alert') {
        void notifyWatchAlert(notificationAdapter, store().notificationPreferences, e.payload, () =>
          ownsToken(eventToken),
        ).catch(() => undefined);
      } else if (e.kind === 'resolver-changed') {
        const resolverToken = lifetime.begin('resolver');
        void refreshResolverState(engine, () => ownsToken(resolverToken), true).catch(
          () => undefined,
        );
      } else if (e.kind === 'catalog-changed') {
        const modulesToken = lifetime.begin('modules');
        const childrenToken = lifetime.begin('children');
        void refreshModules(engine, () => ownsToken(modulesToken))
          .then(async () => {
            if (!ownsToken(eventToken) || !ownsToken(childrenToken)) return;
            store().clearChildrenCache();
            await loadChildren(engine, '', () => ownsToken(childrenToken));
          })
          .catch(() => undefined);
      }
    });

    const historyToken = packetBootstrap.captureHistory();
    void engine.packets
      .history()
      .then((packets) => packetBootstrap.applyHistory(historyToken, packets))
      .catch(() => undefined);
    const statusToken = packetBootstrap.captureStatus();
    void engine.packets
      .status()
      .then((status) => packetBootstrap.applyStatus(statusToken, status))
      .catch(() => undefined);

    const infoRevision = infoSnapshot.begin();
    publishInfo();
    void lifetime.runLatest(
      'info',
      () => engine.system.info(),
      (nextInfo) => ownsEngine() && infoSnapshot.confirm(infoRevision, nextInfo) && publishInfo(),
      (error) => ownsEngine() && infoSnapshot.reject(infoRevision, error) && publishInfo(),
    );
    const modulesToken = lifetime.begin('modules');
    void refreshModules(engine, () => ownsToken(modulesToken)).catch(() => undefined);
    const profilesToken = lifetime.begin('agent-profiles');
    void refreshAgentProfiles(engine, () => ownsToken(profilesToken)).catch(() => undefined);
    const groupsToken = lifetime.begin('agent-groups');
    void refreshAgentGroups(engine, () => ownsToken(groupsToken)).catch(() => undefined);
    const childrenToken = lifetime.begin('children');
    void loadChildren(engine, '', () => ownsToken(childrenToken)).catch(() => undefined);
    const resolverToken = lifetime.begin('resolver');
    void refreshResolverState(engine, () => ownsToken(resolverToken)).catch((error: unknown) => {
      applyToken(resolverToken, () =>
        store().setResolverError(error instanceof Error ? error.message : String(error)),
      );
    });
    const trapStatusToken = lifetime.begin('traps');
    void refreshTrapReceiverStatus(engine, () => ownsToken(trapStatusToken)).catch(() => undefined);
    const trapRecordsToken = lifetime.begin('trap-records');
    void refreshTrapRecords(engine, {}, () => ownsToken(trapRecordsToken)).catch(() => undefined);

    return () => {
      const accepted = store();
      void cleanupAcceptedEngineHandles(engine, {
        running: accepted.running,
        importHandle: accepted.importHandle,
        sourceTestHandles: accepted.sourceTestHandles,
        sourcePreviewHandle: accepted.sourcePreviewHandle,
      });
      lifetime.dispose();
      disposeResolverSourceController(engine);
      disposeResolverCacheClearController(engine);
      disposeToolsPersistentCollectionsController(engine);
      disposeTrapPersistentCollectionsController(engine);
      disposeAgentPersistentCollectionsController(engine);
      disposeQueryArtifactCollectionsController(engine);
      disposePatternPersistentCollectionsController(engine);
      packetBootstrap.dispose();
      operationFrames.clear();
      packetFrames.clear();
      offOps();
      offTraps();
      offResolver();
      offTools();
      offAutomation();
      offPackets();
    };
  }, [setInfo, engine, notificationAdapter, ownsEngine, infoSnapshot, publishInfo]);

  return (
    <View style={[styles.root, { backgroundColor: t.bg }]}>
      {mode === 'compact' ? (
        <View
          style={[
            styles.header,
            {
              backgroundColor: t.workbench.titleBarBackground,
              borderBottomColor: t.components.divider,
            },
          ]}
        >
          <View style={styles.compactBrand}>
            <MibBeaconMark size={28} />
            <Text
              numberOfLines={1}
              style={[styles.title, { color: t.workbench.titleBarForeground }]}
            >
              MIB Beacon
            </Text>
          </View>
          <MobileHeaderAction
            icon="command"
            label={translate('shellUi.app.openPalette')}
            hint={translate('shellUi.app.openPaletteHint')}
            onPress={() => setPaletteOpen(true)}
          />
          <AccountMenu variant="icon" all />
        </View>
      ) : null}

      <View style={styles.workbench}>
        <RegisteredQueryActions navigateToQuery={navigateToQuery} />
        <RegisteredResolverCacheActions />
        <RegisteredResolverActions />
        <RegisteredApplianceActions />
        {mode !== 'compact' ? (
          <AppNavigation
            expanded={mode === 'expanded'}
            tabs={tabs}
            tab={activeTab}
            trapCount={trapCount}
            info={info}
            onSelect={selectTab}
            onNewWindow={host?.canOpenWindow ? host.newWindow : undefined}
            onCommands={() => {
              setPaletteView('commands');
              setPaletteOpen(true);
            }}
            onShortcuts={() => setShortcutsOpen(true)}
          />
        ) : null}
        <View
          style={[
            styles.body,
            mode === 'compact' ? styles.mobileBody : null,
            consoleBeside ? styles.bodyWithSideConsole : null,
          ]}
        >
          {/* A console at the bottom clears the gesture area for the page; beside it, it cannot. */}
          <View
            style={[styles.screen, consoleBeside ? { paddingBottom: safeAreaBottomInset } : null]}
          >
            <ResponsivePage reservedWidth={consoleBeside ? packetConsoleSideWidth(width) : 0}>
              {activeTab === 'browse' ? (
                <BrowseScreen info={info} unified focusSearchRequest={browseSearchFocusRequest} />
              ) : null}
              {activeTab === 'liveMibs' ? (
                <LiveMibsScreen
                  info={info}
                  createProfileRequest={agentProfileCreateRequest}
                  onCreateProfileRequestHandled={handleAgentProfileCreateRequest}
                />
              ) : null}
              {activeTab === 'query' ? <QueryScreen info={info} /> : null}
              {activeTab === 'agents' ? <AgentsScreen info={info} /> : null}
              {activeTab === 'traps' ? <TrapsScreen info={info} /> : null}
              {activeTab === 'tools' ? (
                <ToolsScreen
                  info={info}
                  shareChartPng={host?.shareChartPng}
                  saveFile={host?.savePacketCapture}
                  i18n={i18n}
                />
              ) : null}
              {activeTab === 'mibs' ? <MibsScreen /> : null}
              {activeTab === 'settings' ? (
                <SettingsScreen
                  infoStatus={infoStatus}
                  onRetryInfo={refreshInfo}
                  host={host}
                  info={info}
                  i18n={i18n}
                  executeAction={executeRegisteredActionById}
                  onBrowseThemes={() => {
                    setPaletteView('theme-catalog');
                    setPaletteOpen(true);
                  }}
                />
              ) : null}
            </ResponsivePage>
          </View>
          <PacketConsole host={host} />
        </View>
      </View>

      <FileImportReviewModal />

      <ResolverConsentModal
        visible={Boolean(consent)}
        missingModules={consent?.missingModules ?? []}
        sourceHosts={consent?.sourceHosts ?? []}
        onRespond={(allow, askAgain) =>
          void respondResolverConsent(engine, allow, askAgain, ownsEngine)
        }
      />

      <ShortcutOverlay visible={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      <CommandPalette
        visible={paletteOpen}
        commands={paletteCommands}
        historyStorage={resolvedPaletteStorage}
        shortcutHint={host ? 'Ctrl/Cmd + Shift + P' : 'Ctrl/Cmd + Shift + Space'}
        view={paletteView}
        themes={availableThemes}
        currentThemeIds={{ light: lightThemeId, dark: darkThemeId }}
        openVsxEnabled={openVsxThemeCatalogEnabled}
        onClose={closePalette}
        onViewChange={setPaletteView}
        onExecute={executeRegisteredAction}
        onOpenOid={openPaletteOid}
        onPreviewTheme={onPreviewTheme}
        onClearThemePreview={onClearThemePreview}
        onCommitTheme={commitTheme}
        onInstallCatalogThemes={(themes, selected) => {
          const state = useAppStore.getState();
          state.installThemes(themes);
          commitTheme(selected);
          state.pushToast({
            tone: 'success',
            message: translateNow('shellUi.app.themeApplied', { name: selected.label }),
          });
        }}
        onEnableOpenVsx={() => useAppStore.getState().setOpenVsxThemeCatalogEnabled(true)}
      />

      <CompactMoreDialog
        visible={mode === 'compact' && moreOpen}
        destinations={getCompactOverflowTabs()}
        onClose={() => setMoreOpen(false)}
        onSelect={(next) => {
          setMoreOpen(false);
          selectTab(next);
        }}
        onShortcuts={() => {
          setMoreOpen(false);
          setShortcutsOpen(true);
        }}
      />

      {mode === 'compact' ? (
        <BottomNavigation
          items={getCompactBottomNavigationItems()}
          tab={activeTab}
          trapCount={trapCount}
          safeAreaBottomInset={safeAreaBottomInset}
          onSelect={selectTab}
          onMore={() => setMoreOpen(true)}
        />
      ) : null}

      <ToastHost />
    </View>
  );
}

function MobileHeaderAction({
  icon,
  label,
  hint,
  onPress,
}: {
  icon: IconName;
  label: string;
  hint?: string;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <FocusPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [
        styles.mobileHeaderAction,
        { backgroundColor: pressed ? t.components.hover.background : 'transparent' },
      ]}
    >
      <Icon name={icon} size={22} color={t.accent} />
    </FocusPressable>
  );
}

function ShortcutOverlay({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useTheme();
  const translate = useTranslate();
  return (
    <Dialog
      visible={visible}
      onRequestClose={onClose}
      title={translate('shellUi.nav.shortcuts')}
      maxWidth={560}
    >
      {SHORTCUTS.map(([key, description]) => (
        <View key={key} style={[styles.shortcutRow, { borderBottomColor: t.border }]}>
          <Text style={[styles.shortcutKey, { color: t.mono }]}>{key}</Text>
          <Text style={[styles.shortcutDescription, { color: t.text }]}>
            {translate(description)}
          </Text>
        </View>
      ))}
    </Dialog>
  );
}

function BottomNavigation({
  items,
  tab,
  trapCount,
  safeAreaBottomInset,
  onSelect,
  onMore,
}: {
  items: CompactNavigationItem[];
  tab: Tab;
  trapCount: number;
  safeAreaBottomInset: number;
  onSelect: (tab: Tab) => void;
  onMore: () => void;
}) {
  const t = useTheme();
  return (
    <View
      nativeID="app-bottom-navigation"
      accessibilityRole="tablist"
      style={[
        styles.tabbar,
        {
          backgroundColor: t.workbench.activityBarBackground,
          borderTopColor: t.components.divider,
          paddingBottom: TABBAR_BASE_PADDING + safeAreaBottomInset,
        },
      ]}
    >
      {items.map((item) => {
        const destination = item.key === 'more' ? null : item.key;
        const active = item.key === 'more' ? isCompactOverflowTab(tab) : item.key === tab;
        return (
          <FocusPressable
            key={item.key}
            onPress={destination ? () => onSelect(destination) : onMore}
            accessibilityRole="tab"
            {...rovingProps(active)}
            accessibilityLabel={item.label}
            {...a11yState({ selected: active }, 'tab')}
            aria-selected={active}
            style={[
              styles.tab,
              active
                ? {
                    backgroundColor: t.components.selected.background,
                    borderTopColor: t.components.selected.border,
                  }
                : null,
            ]}
          >
            <View>
              <Icon
                name={item.icon}
                size={22}
                color={active ? t.components.selected.icon : t.workbench.activityBarForeground}
              />
              {item.key === 'traps' && trapCount > 0 ? (
                <View style={[styles.badge, { backgroundColor: t.components.badge.background }]}>
                  <Text style={[styles.badgeText, { color: t.components.badge.foreground }]}>
                    {trapCount > 99 ? '99+' : trapCount}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text
              numberOfLines={1}
              // Five labels share the width: larger text would cut the longest one.
              maxFontSizeMultiplier={1.15}
              style={[
                styles.tabLabel,
                {
                  fontWeight: active ? '700' : '500',
                  color: active
                    ? t.components.selected.foreground
                    : t.workbench.activityBarForeground,
                },
              ]}
            >
              {item.label}
            </Text>
          </FocusPressable>
        );
      })}
    </View>
  );
}

function CompactMoreDialog({
  visible,
  destinations,
  onClose,
  onSelect,
  onShortcuts,
}: {
  visible: boolean;
  destinations: NavigationTab[];
  onClose: () => void;
  onSelect: (tab: Tab) => void;
  onShortcuts: () => void;
}) {
  const t = useTheme();
  const translate = useTranslate();
  return (
    <Dialog
      visible={visible}
      presentation="sheet"
      title={translate('shellUi.nav.more')}
      subtitle={translate('shellUi.nav.moreSubtitle')}
      scrollable={false}
      onRequestClose={onClose}
    >
      <View accessibilityRole="menu" style={styles.moreMenu}>
        {destinations.map((item) => (
          <FocusPressable
            key={item.key}
            accessibilityRole="menuitem"
            accessibilityLabel={item.label}
            accessibilityHint={item.description}
            onPress={() => onSelect(item.key)}
            style={({ pressed }) => [
              styles.moreMenuItem,
              {
                backgroundColor: pressed ? t.components.hover.background : 'transparent',
                borderBottomColor: t.components.divider,
              },
            ]}
          >
            <Icon name={item.icon} size={22} color={t.accent} />
            <View style={styles.moreMenuCopy}>
              <Text style={[styles.moreMenuTitle, { color: t.text }]}>{item.label}</Text>
              <Label tone="dim" size={12}>
                {item.description}
              </Label>
            </View>
            <Icon name="chevron-right" size={16} color={t.textDim} />
          </FocusPressable>
        ))}
        <ListRow
          icon="help"
          title={translate('shellUi.nav.shortcuts')}
          divider={false}
          onPress={onShortcuts}
        />
      </View>
    </Dialog>
  );
}

function ResolverConsentModal({
  visible,
  missingModules,
  sourceHosts,
  onRespond,
}: {
  visible: boolean;
  missingModules: string[];
  sourceHosts: string[];
  onRespond: (allow: boolean, askAgain: boolean) => void;
}) {
  const t = useTheme();
  const translate = useTranslate();
  const [askAgain, setAskAgain] = useState(true);
  useEffect(() => {
    if (visible) setAskAgain(true);
  }, [visible]);
  return (
    <Dialog
      visible={visible}
      onRequestClose={() => onRespond(false, true)}
      title={translate('shellUi.consent.title')}
      subtitle={translate('shellUi.consent.subtitle')}
      maxWidth={520}
      footer={
        <View style={styles.modalActions}>
          <Button
            title={translate('shellUi.app.cancel')}
            variant="ghost"
            onPress={() => onRespond(false, askAgain)}
          />
          <Button
            title={translate('shellUi.app.continue')}
            onPress={() => onRespond(true, askAgain)}
          />
        </View>
      }
    >
      <Text style={[styles.modalTitle, { color: t.text }]}>
        {translate('shellUi.consent.heading')}
      </Text>
      <Label tone="dim" size={12}>
        {translate('shellUi.consent.body')}
      </Label>
      {missingModules.length ? (
        <View style={styles.modalList}>
          {missingModules.map((module) => (
            <LtrText key={module} style={[styles.modalCode, { color: t.mono }]}>
              • {module}
            </LtrText>
          ))}
        </View>
      ) : null}
      {sourceHosts.length ? (
        <Label tone="dim" size={11}>
          {translate('shellUi.consent.hosts', { hosts: sourceHosts.join(', ') })}
        </Label>
      ) : null}
      <FocusPressable
        accessibilityRole="checkbox"
        accessibilityLabel={translate('shellUi.consent.askAgainLabel')}
        {...a11yState({ checked: askAgain }, 'checkbox')}
        onPress={() => setAskAgain((value) => !value)}
        style={styles.checkboxRow}
      >
        <View
          style={[
            styles.checkbox,
            { borderColor: t.border, backgroundColor: askAgain ? t.accent : 'transparent' },
          ]}
        >
          <Text style={{ color: t.accentText, fontWeight: '900' }}>{askAgain ? '✓' : ''}</Text>
        </View>
        <Text style={{ color: t.text, fontSize: 13 }}>{translate('shellUi.consent.askAgain')}</Text>
      </FocusPressable>
      {!askAgain ? (
        <Label tone="warn" size={11}>
          {translate('shellUi.consent.remembered')}
        </Label>
      ) : null}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  workbench: { flex: 1, flexShrink: 1, minHeight: 0, flexDirection: 'row' },
  header: {
    paddingStart: 14,
    paddingEnd: 6,
    paddingVertical: 4,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  title: { fontSize: 17, fontWeight: '700', flexShrink: 1 },
  compactBrand: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  mobileHeaderAction: {
    width: 44,
    height: 44,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, flexShrink: 1, minHeight: 0 },
  bodyWithSideConsole: { flexDirection: 'row' },
  screen: { flex: 1, flexShrink: 1, minWidth: 0, minHeight: 0 },
  mobileBody: { paddingBottom: packetDockHeight(Platform.OS) },
  tabbar: { flexDirection: 'row', borderTopWidth: 1 },
  tab: {
    flex: 1,
    minWidth: 0,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderTopWidth: 3,
    borderTopColor: 'transparent',
  },
  // Longer translations end in an ellipsis instead of spilling over the neighbour.
  tabLabel: { fontSize: 11, alignSelf: 'stretch', textAlign: 'center' },
  moreMenu: {},
  moreMenuItem: {
    minHeight: 56,
    borderBottomWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  moreMenuCopy: { flex: 1, minWidth: 0, gap: 2 },
  moreMenuTitle: { fontSize: 15, fontWeight: '600' },
  badge: {
    position: 'absolute',
    top: -4,
    end: -12,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 9, fontWeight: '800' },
  modalTitle: { fontSize: 19, fontWeight: '800' },
  modalList: { gap: 2 },
  modalCode: { fontFamily: 'monospace', fontSize: 12, paddingVertical: 2 },
  checkboxRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 6 },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  shortcutRow: {
    minHeight: 46,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 7,
  },
  shortcutKey: { width: 135, fontFamily: 'monospace', fontWeight: '800', fontSize: 12 },
  shortcutDescription: { flex: 1, fontSize: 13 },
});
