import type { EngineInfoStatus } from '../../capabilities';
import { ENGLISH_CATALOG } from '../../i18n/types';
import { translateNow } from '../../i18n/runtime';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { CODE_OSS_DEFAULT_THEMES, useTheme } from '@mibbeacon/ui';
import type {
  EngineEvent,
  EngineInfo,
  LiveMibSettings,
  PacketTraceServiceStatus,
  SourceConfig,
} from '@mibbeacon/core/client';
import { createTypedTranslator, isRtlLocale, type I18nInstance } from '../../i18n';
import { getParserProgressSnapshot, subscribeParserProgress } from '../../file-import';
import { useEngine, useEngineOwnership } from '../../engine-context';
import { useAppStore } from '../../store';
import {
  cancelResolverSourcePreview,
  resolverSourceController,
  resolverCacheClearController,
} from '../../actions';
import { resetSplitWorkspaceLayouts } from '../../components/SplitWorkspace';
import { resetVerticalDockLayouts } from '../../components/VerticalDockWorkspace';
import { useResponsiveLayout } from '../../responsive-context';
import type { AppHostAdapter, HostUpdateStatus } from '../../AppRoot';
import { RELEASE_INFO } from '../../generated/release-info';
import { SETTINGS_SECTIONS, type SettingsSectionId } from '../../settings-navigation';
import {
  useRegisteredActionDispatcher,
  useRegisteredCatalogActions,
} from '../../action-registry-react';
import { keyboardAction } from '../../keyboard-action-catalog';
import { acquireBrowserThemeFiles } from '../../theme-file-picker';
import { prepareThemeImports } from '../../theme-import';
import {
  LIVE_MIB_GLOBAL_SCOPE,
  LiveMibSettingsController,
  createLiveMibNumericFormDraft,
  editLiveMibNumericFormDraft,
  liveMibAgentScopeKey,
  resolveConfirmedLiveMibSettingsForScope,
  resolveLiveMibSettingsForScope,
  validateLiveMibNumericFormDraft,
  type LiveMibNumericKey,
  type LiveMibNumericFormDraft,
  type LiveMibSettingsScopeKey,
} from '../../live-mib-settings-transaction';
import { ResolverSettingsController } from '../../resolver-settings-transaction';
import {
  AutomaticUpdatePreferenceController,
  UpdateStatusCoordinator,
} from '../../update-preference-transaction';
import { PacketRetentionController } from '../../packet-retention-transaction';
import { resolverSourceCollectionStatusText } from '../../resolver-source-collection';
import {
  createBrowserNotificationAdapter,
  type HostNotificationAdapter,
  type NotificationPermissionState,
} from '../../notification-delivery';
import { toUpdatePreferenceSnapshot } from './shared';
import type { MutableRefObject } from 'react';
import { useTranslate } from '../../i18n/context';

export interface SettingsModelProps {
  host?: AppHostAdapter;
  info?: EngineInfo | null;
  infoStatus?: EngineInfoStatus;
  onRetryInfo?: () => void;
  i18n?: I18nInstance;
  onBrowseThemes: () => void;
  executeAction: (actionId: string) => Promise<void | boolean>;
  /** Shows one category; owned by the Settings shell. */
  scrollToSection: (section: SettingsSectionId) => void;
  /** Where the automation card starts inside the privacy category. */
  automationOffset: MutableRefObject<number>;
}

/** Command Palette search words in the display language and in English. */
function paletteKeywords(key: 'kwMotion' | 'kwDirection' | 'kwNotify'): string[] {
  return [
    ...translateNow(`settingsPages.${key}`).split(/[,،] */),
    ...ENGLISH_CATALOG.settingsPages[key].split(', '),
  ];
}

export function useSettingsModel(props: SettingsModelProps) {
  const tr = useTranslate();
  const {
    infoStatus,
    onRetryInfo,
    host,
    info,
    i18n,
    onBrowseThemes,
    executeAction,
    scrollToSection,
    automationOffset,
  } = props;
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  const updates = host?.updates;
  const { mode, supportsSplitView } = useResponsiveLayout();
  const sources = useAppStore((s) => s.resolverSources);
  const cache = useAppStore((s) => s.resolverCache);
  const history = useAppStore((s) => s.resolverHistory);
  const error = useAppStore((s) => s.resolverError);
  const themeMode = useAppStore((s) => s.themeMode);
  const lightThemeId = useAppStore((s) => s.lightThemeId);
  const darkThemeId = useAppStore((s) => s.darkThemeId);
  const installedThemes = useAppStore((s) => s.installedThemes);
  const openVsxThemeCatalogEnabled = useAppStore((s) => s.openVsxThemeCatalogEnabled);
  const notificationPreferences = useAppStore((s) => s.notificationPreferences);
  const setNotificationPreference = useAppStore((s) => s.setNotificationPreference);
  const densityMode = useAppStore((s) => s.densityMode);
  const motionPreference = useAppStore((s) => s.motionPreference);
  const motionResolution = useAppStore((s) => s.motionResolution);
  const motionSystemReducedMotion = useAppStore((s) => s.motionSystemReducedMotion);
  const localePreference = useAppStore((s) => s.localePreference);
  const localeHydrated = useAppStore((s) => s.localeHydrated);
  const translate = useMemo(() => createTypedTranslator(i18n), [i18n]);
  const parserMode = useSyncExternalStore(
    subscribeParserProgress,
    getParserProgressSnapshot,
    getParserProgressSnapshot,
  ).mode;
  const layoutDirectionAdapter = host?.layoutDirection;
  const requiredLayoutDirection = i18n ? (isRtlLocale(i18n.language) ? 'rtl' : 'ltr') : undefined;
  const activeLayoutDirection = layoutDirectionAdapter?.current();
  const layoutDirectionRestartRequired = Boolean(
    localeHydrated &&
    requiredLayoutDirection &&
    activeLayoutDirection &&
    requiredLayoutDirection !== activeLayoutDirection,
  );
  const [layoutRestartBusy, setLayoutRestartBusy] = useState(false);
  const [layoutRestartError, setLayoutRestartError] = useState<string | null>(null);
  useEffect(() => {
    if (!layoutDirectionRestartRequired) setLayoutRestartError(null);
  }, [layoutDirectionRestartRequired]);
  const monitoringExportPreferences = useAppStore((s) => s.monitoringExportPreferences);
  const switchMapPreferences = useAppStore((s) => s.switchMapPreferences);
  const setSwitchMapPreferences = useAppStore((s) => s.setSwitchMapPreferences);
  const ciscoSnapshotPreferences = useAppStore((s) => s.ciscoSnapshotPreferences);
  const setCiscoSnapshotPreferences = useAppStore((s) => s.setCiscoSnapshotPreferences);
  const mibWorkspacePreferences = useAppStore((s) => s.mibWorkspacePreferences);
  const setMibWorkspacePreferences = useAppStore((s) => s.setMibWorkspacePreferences);
  const patternTraceColor = useAppStore((s) => s.patternTraceColor);
  const agentProfiles = useAppStore((s) => s.agentProfiles);
  const [editing, setEditing] = useState<SourceConfig | 'new' | null>(null);
  const sourceCollectionController = useMemo(
    () => resolverSourceController(engine, ownsEngine, false),
    [engine, ownsEngine],
  );
  const sourceCollectionState = useSyncExternalStore(
    (listener) => sourceCollectionController.subscribe(listener),
    () => sourceCollectionController.snapshot(),
    () => sourceCollectionController.snapshot(),
  );
  const cacheClearController = useMemo(
    () => resolverCacheClearController(engine, ownsEngine),
    [engine, ownsEngine],
  );
  const cacheClearState = useSyncExternalStore(
    (listener) => cacheClearController.subscribe(listener),
    () => cacheClearController.snapshot(),
    () => cacheClearController.snapshot(),
  );
  const sourceCollectionBlocked =
    sourceCollectionState.readiness.phase !== 'ready' ||
    ['error-reverted', 'uncertain', 'conflict'].includes(sourceCollectionState.phase);
  const [testModule, setTestModule] = useState('IF-MIB');
  const [configTransfer, setConfigTransfer] = useState('');
  const [transferMessage, setTransferMessage] = useState<string | null>(null);
  const [transferSucceeded, setTransferSucceeded] = useState(false);
  const [activeSection, setActiveSection] = useState<SettingsSectionId>('appearance');
  const [updateStatus, setUpdateStatus] = useState<HostUpdateStatus | null>(null);
  const [, setUpdatePreferenceRevision] = useState(0);
  const updateLifetime = useMemo(
    () => ({
      adapter: updates,
      controller: new AutomaticUpdatePreferenceController(),
      status: new UpdateStatusCoordinator(setUpdateStatus),
    }),
    [updates],
  );
  const updatePreferenceController = updateLifetime.controller;
  const updateStatusCoordinator = updateLifetime.status;
  const [showLicenses, setShowLicenses] = useState(false);
  const [, setPacketRetentionRevision] = useState(0);
  const packetRetentionLifetime = useMemo(
    () => ({
      engine,
      controller: new PacketRetentionController((status) =>
        useAppStore.getState().setPacketStatus(status),
      ),
    }),
    [engine],
  );
  const packetRetentionController = packetRetentionLifetime.controller;
  const [patternTraceColorDraft, setPatternTraceColorDraft] = useState(patternTraceColor);
  const [monitoringPrefixDraft, setMonitoringPrefixDraft] = useState(
    monitoringExportPreferences.namingPrefix,
  );
  const [monitoringIntervalDraft, setMonitoringIntervalDraft] = useState(
    String(monitoringExportPreferences.defaultIntervalSeconds),
  );
  const [switchMapMaxRowsDraft, setSwitchMapMaxRowsDraft] = useState(
    String(switchMapPreferences.maxRows),
  );
  const [switchMapStaleThresholdDraft, setSwitchMapStaleThresholdDraft] = useState(
    String(switchMapPreferences.staleEvidenceThresholdMs),
  );
  const [switchMapRetentionDraft, setSwitchMapRetentionDraft] = useState(
    String(switchMapPreferences.snapshotRetention),
  );
  const [ciscoMaxRowsDraft, setCiscoMaxRowsDraft] = useState(
    String(ciscoSnapshotPreferences.maxRows),
  );
  const [ciscoTimeoutDraft, setCiscoTimeoutDraft] = useState(
    String(ciscoSnapshotPreferences.sectionTimeoutMs),
  );
  const [ciscoRetentionDraft, setCiscoRetentionDraft] = useState(
    String(ciscoSnapshotPreferences.snapshotRetention),
  );
  const [ciscoVolatileThresholdDraft, setCiscoVolatileThresholdDraft] = useState(
    String(ciscoSnapshotPreferences.volatileDiffThreshold),
  );
  const [mibAutosaveDraft, setMibAutosaveDraft] = useState(
    String(mibWorkspacePreferences.autosaveDelayMs),
  );
  const [mibRetentionDraft, setMibRetentionDraft] = useState(
    String(mibWorkspacePreferences.revisionRetention),
  );
  const [mibNativeLimitDraft, setMibNativeLimitDraft] = useState(
    String(mibWorkspacePreferences.nativeEditorLimitBytes),
  );
  const [liveAgentId, setLiveAgentId] = useState<string | null>(null);
  const [, setLiveRevision] = useState(0);
  const liveController = useMemo(() => new LiveMibSettingsController(), []);
  const [, setResolverRevision] = useState(0);
  const resolverController = useMemo(
    () =>
      new ResolverSettingsController((confirmed) => {
        useAppStore.getState().setResolverSettings(confirmed);
      }),
    [],
  );
  const [liveNumericForms, setLiveNumericForms] = useState<
    Partial<Record<LiveMibSettingsScopeKey, LiveMibNumericFormDraft>>
  >({});
  const [themeImportBusy, setThemeImportBusy] = useState(false);
  const [themeImportMessage, setThemeImportMessage] = useState<{
    tone: 'ok' | 'warn' | 'error';
    text: string;
  } | null>(null);
  const notificationAdapter = useMemo<HostNotificationAdapter | null>(
    () => host?.notifications ?? createBrowserNotificationAdapter(),
    [host?.notifications],
  );
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState>('unsupported');
  const [notificationPermissionMessage, setNotificationPermissionMessage] = useState<string | null>(
    null,
  );
  const cacheSource = sources.find((source) => source.kind === 'cache');
  const availableThemes = [...CODE_OSS_DEFAULT_THEMES, ...installedThemes];

  useEffect(() => {
    setSwitchMapMaxRowsDraft(String(switchMapPreferences.maxRows));
    setSwitchMapStaleThresholdDraft(String(switchMapPreferences.staleEvidenceThresholdMs));
    setSwitchMapRetentionDraft(String(switchMapPreferences.snapshotRetention));
  }, [
    switchMapPreferences.maxRows,
    switchMapPreferences.snapshotRetention,
    switchMapPreferences.staleEvidenceThresholdMs,
  ]);
  useEffect(() => {
    setCiscoMaxRowsDraft(String(ciscoSnapshotPreferences.maxRows));
    setCiscoTimeoutDraft(String(ciscoSnapshotPreferences.sectionTimeoutMs));
    setCiscoRetentionDraft(String(ciscoSnapshotPreferences.snapshotRetention));
    setCiscoVolatileThresholdDraft(String(ciscoSnapshotPreferences.volatileDiffThreshold));
  }, [
    ciscoSnapshotPreferences.maxRows,
    ciscoSnapshotPreferences.sectionTimeoutMs,
    ciscoSnapshotPreferences.snapshotRetention,
    ciscoSnapshotPreferences.volatileDiffThreshold,
  ]);

  const importThemes = async () => {
    setThemeImportBusy(true);
    setThemeImportMessage(null);
    try {
      const files = await (host?.pickThemeFiles?.() ?? acquireBrowserThemeFiles());
      if (!files.length) return;
      const imported = prepareThemeImports(files);
      useAppStore.getState().installThemes(imported.themes);
      setThemeImportMessage({
        tone: imported.warnings.length ? 'warn' : 'ok',
        text: [
          tr('settingsPages.themesInstalled', { count: imported.themes.length }),
          ...imported.warnings.slice(0, 1),
        ].join(' · '),
      });
    } catch (cause) {
      setThemeImportMessage({
        tone: 'error',
        text: cause instanceof Error ? cause.message : String(cause),
      });
    } finally {
      setThemeImportBusy(false);
    }
  };

  const externalSources = useMemo(
    () => sources.filter((source) => source.kind !== 'cache'),
    [sources],
  );
  useEffect(() => {
    sourceCollectionController.activate();
    void sourceCollectionController.load().catch(() => undefined);
  }, [sourceCollectionController]);
  useEffect(() => {
    cacheClearController.activate();
    if (cacheClearController.snapshot().readiness === 'unloaded') {
      void cacheClearController.load().catch(() => undefined);
    }
  }, [cacheClearController]);
  useEffect(() => {
    updatePreferenceController.activate();
    updateStatusCoordinator.activate();
    const unsubscribe = updatePreferenceController.subscribe(() =>
      setUpdatePreferenceRevision((revision) => revision + 1),
    );
    return () => {
      unsubscribe();
      updatePreferenceController.dispose();
      updateStatusCoordinator.dispose();
    };
  }, [updatePreferenceController, updateStatusCoordinator]);
  useEffect(() => {
    const adapter = updateLifetime.adapter;
    if (!adapter) return;
    let active = true;
    void updatePreferenceController
      .load(async () =>
        toUpdatePreferenceSnapshot(
          await updateStatusCoordinator.run(
            () => adapter.get(),
            (state) => state?.status,
          ),
        ),
      )
      .catch(() => undefined);
    const unsubscribe = adapter.onStatus((status) => {
      if (active) updateStatusCoordinator.event(status);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [updateLifetime, updatePreferenceController, updateStatusCoordinator]);
  useEffect(() => {
    packetRetentionController.activate();
    const unsubscribe = packetRetentionController.subscribe(() =>
      setPacketRetentionRevision((revision) => revision + 1),
    );
    const unsubscribePackets = packetRetentionLifetime.engine.events.subscribe(
      'packets',
      (event: EngineEvent) => {
        if (event.kind === 'status' || event.kind === 'persistence-warning') {
          packetRetentionController.observe(event.payload as PacketTraceServiceStatus);
        }
      },
    );
    void packetRetentionController
      .load(() => packetRetentionLifetime.engine.packets.status())
      .catch(() => undefined);
    return () => {
      unsubscribePackets();
      unsubscribe();
      packetRetentionController.dispose();
    };
  }, [packetRetentionController, packetRetentionLifetime]);
  useEffect(() => {
    let active = true;
    setNotificationPermissionMessage(null);
    if (!notificationAdapter) {
      setNotificationPermission('unsupported');
      return () => {
        active = false;
      };
    }
    void notificationAdapter
      .getPermission()
      .then((permission) => {
        if (active) setNotificationPermission(permission);
      })
      .catch((cause) => {
        if (!active) return;
        setNotificationPermission('unsupported');
        setNotificationPermissionMessage(cause instanceof Error ? cause.message : String(cause));
      });
    return () => {
      active = false;
    };
  }, [notificationAdapter]);
  useEffect(() => setPatternTraceColorDraft(patternTraceColor), [patternTraceColor]);
  useEffect(() => {
    setMonitoringPrefixDraft(monitoringExportPreferences.namingPrefix);
    setMonitoringIntervalDraft(String(monitoringExportPreferences.defaultIntervalSeconds));
  }, [monitoringExportPreferences]);
  useEffect(() => {
    setMibAutosaveDraft(String(mibWorkspacePreferences.autosaveDelayMs));
    setMibRetentionDraft(String(mibWorkspacePreferences.revisionRetention));
    setMibNativeLimitDraft(String(mibWorkspacePreferences.nativeEditorLimitBytes));
  }, [mibWorkspacePreferences]);
  useEffect(() => {
    return liveController.subscribe(() => setLiveRevision((revision) => revision + 1));
  }, [liveController]);
  useEffect(() => {
    resolverController.activate();
    const unsubscribe = resolverController.subscribe(() =>
      setResolverRevision((revision) => revision + 1),
    );
    return () => {
      unsubscribe();
      resolverController.dispose();
    };
  }, [resolverController]);
  useEffect(() => {
    const readiness = resolverController.readiness();
    if (readiness.phase === 'ready' || readiness.phase === 'loading') return;
    void resolverController.load(() => engine.resolver.settings.get()).catch(() => undefined);
  }, [engine, resolverController]);
  useEffect(() => {
    const readiness = liveController.readiness(LIVE_MIB_GLOBAL_SCOPE);
    if (readiness.phase === 'ready' || readiness.phase === 'loading') return;
    void liveController
      .load(LIVE_MIB_GLOBAL_SCOPE, () => engine.liveMibs.settings.get())
      .catch(() => undefined);
  }, [engine, liveController]);
  useEffect(() => {
    if (!liveAgentId) return;
    const scopeKey = liveMibAgentScopeKey(liveAgentId);
    const readiness = liveController.readiness(scopeKey);
    if (readiness.phase === 'ready' || readiness.phase === 'loading') return;
    void liveController
      .load(scopeKey, () => engine.liveMibs.agentOverrides.get(liveAgentId))
      .catch(() => undefined);
  }, [engine, liveAgentId, liveController]);
  const liveScopeKey = liveAgentId ? liveMibAgentScopeKey(liveAgentId) : LIVE_MIB_GLOBAL_SCOPE;
  const resolverState = resolverController.get();
  const resolverReadiness = resolverController.readiness();
  const resolverDraft = resolverController.display();
  const resolverAvailability =
    resolverReadiness.phase === 'error'
      ? { text: tr('settingsPages.loadError'), color: t.error }
      : resolverReadiness.phase !== 'ready'
        ? { text: tr('settingsPages.loadingCaps'), color: t.textDim }
        : resolverDraft.enabled
          ? { text: tr('settingsPages.online'), color: t.ok }
          : { text: tr('settingsPages.disabledCaps'), color: t.textDim };
  const resolverTransport = useCallback(
    () => ({
      write: (value: typeof resolverDraft) => engine.resolver.settings.update(value),
      read: () => engine.resolver.settings.get(),
    }),
    [engine],
  );
  const updatePreferenceState = updatePreferenceController.get();
  const updatePreferenceReadiness = updatePreferenceController.readiness();
  const automaticChecks = updatePreferenceController.display();
  const updatePreferenceTransport = useCallback(() => {
    const adapter = updateLifetime.adapter;
    return {
      write: async (enabled: boolean) =>
        adapter
          ? toUpdatePreferenceSnapshot(
              await updateStatusCoordinator.run(
                () => adapter.setAutomaticChecks(enabled),
                (state) => state?.status,
              ),
            )
          : null,
      read: async () =>
        adapter
          ? toUpdatePreferenceSnapshot(
              await updateStatusCoordinator.run(
                () => adapter.get(),
                (state) => state?.status,
              ),
            )
          : null,
    };
  }, [updateLifetime.adapter, updateStatusCoordinator]);
  const runUpdateStatusAction = useCallback(
    (action: () => Promise<HostUpdateStatus | null>): void => {
      void updateStatusCoordinator
        .run(action, (status) => status)
        .catch((cause) => {
          updateStatusCoordinator.event({
            phase: 'error',
            currentVersion: updateStatus?.currentVersion ?? RELEASE_INFO.version,
            message: cause instanceof Error ? cause.message : String(cause),
          });
        });
    },
    [updateStatus?.currentVersion, updateStatusCoordinator],
  );
  const packetRetentionState = packetRetentionController.get();
  const packetRetentionReadiness = packetRetentionController.readiness();
  const packetRetentionValidation = packetRetentionController.validation();
  const packetRetentionValidationReason = packetRetentionValidation.valid
    ? null
    : packetRetentionValidation.reason;
  const packetRetention = packetRetentionController.displayText();
  const authoritativePacketStatus = packetRetentionController.status();
  const packetStatusOperation = packetRetentionController.statusOperation();
  const packetRetentionTransport = useCallback(
    () => ({
      write: (retentionMiB: number) =>
        packetRetentionLifetime.engine.packets.updateSettings({ retentionMiB }),
      read: () => packetRetentionLifetime.engine.packets.status(),
    }),
    [packetRetentionLifetime.engine],
  );
  const liveState = liveController.get(liveScopeKey);
  const liveReadiness = liveController.readiness(liveScopeKey);
  const globalLiveState = liveController.get(LIVE_MIB_GLOBAL_SCOPE);
  const liveSettings = liveController.display(LIVE_MIB_GLOBAL_SCOPE);
  const liveOverrides = liveAgentId
    ? liveController.display(liveMibAgentScopeKey(liveAgentId))
    : null;
  const agentLiveState = liveAgentId
    ? liveController.get(liveMibAgentScopeKey(liveAgentId))
    : undefined;
  const effectiveLiveSettings = useMemo(
    () => resolveLiveMibSettingsForScope(globalLiveState, agentLiveState),
    [agentLiveState, globalLiveState],
  );
  const liveNumericForm = useMemo(
    () => liveNumericForms[liveScopeKey] ?? createLiveMibNumericFormDraft(effectiveLiveSettings),
    [effectiveLiveSettings, liveNumericForms, liveScopeKey],
  );
  const liveNumericValidation = validateLiveMibNumericFormDraft(liveNumericForm);
  const liveNumericValidationReason = liveNumericValidation.valid
    ? null
    : liveNumericValidation.reason;
  const lastSyncedLiveSettings = useRef<
    Partial<Record<LiveMibSettingsScopeKey, LiveMibNumericFormDraft>>
  >({});
  const liveConfirmedSignature = JSON.stringify({
    global: globalLiveState.confirmed,
    scope: liveState.confirmed,
  });
  useEffect(() => {
    if (
      liveReadiness.phase !== 'ready' ||
      !['confirmed', 'success', 'error-reverted', 'uncertain'].includes(liveState.phase)
    )
      return;
    const next = createLiveMibNumericFormDraft(effectiveLiveSettings);
    const previous = lastSyncedLiveSettings.current[liveScopeKey];
    if (previous && JSON.stringify(previous) === JSON.stringify(next)) return;
    lastSyncedLiveSettings.current[liveScopeKey] = next;
    setLiveNumericForms((forms) => {
      const current = forms[liveScopeKey];
      return current && JSON.stringify(current) === JSON.stringify(next)
        ? forms
        : { ...forms, [liveScopeKey]: next };
    });
  }, [
    effectiveLiveSettings,
    liveConfirmedSignature,
    liveReadiness.phase,
    liveScopeKey,
    liveState.phase,
  ]);
  const editLiveSetting = useCallback(
    (patch: Partial<LiveMibSettings>) => {
      if (liveAgentId) {
        liveController.edit(liveMibAgentScopeKey(liveAgentId), {
          ...(liveOverrides ?? {}),
          ...patch,
        });
      } else {
        liveController.edit(LIVE_MIB_GLOBAL_SCOPE, { ...liveSettings, ...patch });
      }
    },
    [liveAgentId, liveController, liveOverrides, liveSettings],
  );
  const editLiveNumericSetting = (key: LiveMibNumericKey, text: string) => {
    setLiveNumericForms((forms) => ({
      ...forms,
      [liveScopeKey]: editLiveMibNumericFormDraft(
        forms[liveScopeKey] ?? createLiveMibNumericFormDraft(effectiveLiveSettings),
        key,
        text,
      ),
    }));
    liveController.touch(liveScopeKey);
    if (/^-?\d+$/.test(text) && Number.isSafeInteger(Number(text))) {
      editLiveSetting({ [key]: Number(text) });
    }
  };
  const resetLiveNumericForm = useCallback(() => {
    const confirmedEffective = resolveConfirmedLiveMibSettingsForScope(
      globalLiveState,
      agentLiveState,
    );
    setLiveNumericForms((forms) => ({
      ...forms,
      [liveScopeKey]: createLiveMibNumericFormDraft(confirmedEffective),
    }));
  }, [agentLiveState, globalLiveState, liveScopeKey]);
  const liveTransport = useCallback(
    (scopeKey: LiveMibSettingsScopeKey = liveScopeKey) => {
      if (scopeKey === LIVE_MIB_GLOBAL_SCOPE) {
        return {
          write: (value: LiveMibSettings) => engine.liveMibs.settings.update(value),
          read: () => engine.liveMibs.settings.get(),
        };
      }
      const agentId = scopeKey.slice('live-mibs:agent:'.length);
      return {
        write: async (value: Partial<LiveMibSettings> | null) => {
          if (value === null) {
            await engine.liveMibs.agentOverrides.reset(agentId);
            return null;
          }
          return engine.liveMibs.agentOverrides.update(agentId, value);
        },
        read: () => engine.liveMibs.agentOverrides.get(agentId),
      };
    },
    [engine, liveScopeKey],
  );
  const saveLiveSettings = useCallback(() => {
    const validation = validateLiveMibNumericFormDraft(liveNumericForm);
    if (!validation.valid) return;
    editLiveSetting(validation.patch);
    void liveController.save(liveScopeKey, liveTransport());
  }, [editLiveSetting, liveController, liveNumericForm, liveScopeKey, liveTransport]);
  const clearPreview = () => {
    void cancelResolverSourcePreview(engine, ownsEngine).catch(() => undefined);
  };
  const openEditor = (source: SourceConfig | 'new') => {
    clearPreview();
    setEditing(source);
  };
  const closeEditor = () => {
    clearPreview();
    setEditing(null);
  };

  const importConfiguration = async () => {
    setTransferMessage(null);
    setTransferSucceeded(false);
    try {
      const parsed = JSON.parse(configTransfer) as { sources?: unknown[] };
      if (!Array.isArray(parsed.sources)) throw new Error(tr('settingsPages.expectedSources'));
      await sourceCollectionController.importCustom(configTransfer, ownsEngine);
      const settled = sourceCollectionController.snapshot();
      if (settled.phase === 'uncertain' || settled.phase === 'conflict')
        throw new Error(resolverSourceCollectionStatusText(settled));
      setTransferSucceeded(true);
      setTransferMessage(tr('settingsPages.importedSources', { count: parsed.sources.length }));
    } catch (cause) {
      setTransferMessage(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const exportConfiguration = async () => {
    try {
      setConfigTransfer(await engine.resolver.sources.exportCustom());
      setTransferSucceeded(true);
      setTransferMessage(tr('settingsPages.exportReady'));
    } catch (cause) {
      setTransferMessage(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const requestNotificationPermission = useCallback(async () => {
    setNotificationPermissionMessage(null);
    if (!notificationAdapter) {
      setNotificationPermission('unsupported');
      setNotificationPermissionMessage(tr('settingsPages.notifyNotSupported'));
      return;
    }
    try {
      setNotificationPermission(await notificationAdapter.requestPermission());
    } catch (cause) {
      setNotificationPermission('unsupported');
      setNotificationPermissionMessage(cause instanceof Error ? cause.message : String(cause));
    }
  }, [notificationAdapter, tr]);

  const restartLayoutDirection = useCallback(async () => {
    if (!layoutDirectionAdapter) throw new Error(tr('settingsPages.restartUnavailable'));
    setLayoutRestartBusy(true);
    setLayoutRestartError(null);
    try {
      await layoutDirectionAdapter.restart();
    } catch (cause) {
      setLayoutRestartError(cause instanceof Error ? cause.message : String(cause));
      throw cause;
    } finally {
      setLayoutRestartBusy(false);
    }
  }, [layoutDirectionAdapter, tr]);

  const reportActionError = useCallback((message: string) => {
    useAppStore.getState().pushToast({ tone: 'error', message });
  }, []);
  const dispatchRegistered = useRegisteredActionDispatcher(reportActionError);
  const settingsActions = useMemo(
    () => [
      ...SETTINGS_SECTIONS.map((section) =>
        keyboardAction(
          `settings:show-${section.id === 'liveMibs' ? 'live-mibs' : section.id}` as
            | 'settings:show-appearance'
            | 'settings:show-language'
            | 'settings:show-runtime'
            | 'settings:show-live-mibs'
            | 'settings:show-updates'
            | 'settings:show-notifications'
            | 'settings:show-layout'
            | 'settings:show-privacy'
            | 'settings:show-cache'
            | 'settings:show-sources'
            | 'settings:show-transfer'
            | 'settings:show-activity'
            | 'settings:show-about',
          tr('settingsPages.cmdShowSection', { label: tr(`settingsUi.${section.id}Title`) }),
          'Settings',
          () => scrollToSection(section.id),
        ),
      ),
      keyboardAction(
        'settings:show-motion',
        tr('settingsPages.cmdMotion'),
        'Settings',
        () => scrollToSection('appearance'),
        { keywords: paletteKeywords('kwMotion') },
      ),
      keyboardAction(
        'settings:restart-layout-direction',
        translate('settings.layoutDirectionRestartAction'),
        'Settings',
        restartLayoutDirection,
        {
          enabled: layoutRestartBusy
            ? { value: false, reason: tr('settingsPages.restarting') }
            : layoutDirectionRestartRequired
              ? { value: true }
              : {
                  value: false,
                  reason: tr('settingsPages.directionActive'),
                },
          confirmation: {
            kind: 'destructive',
            title: translate('settings.layoutDirectionRestartTitle'),
            description: translate('settings.layoutDirectionRestartDescription'),
          },
          keywords: paletteKeywords('kwDirection'),
          platforms: ['native'],
        },
      ),
      keyboardAction(
        'settings:request-notification-permission',
        tr('settingsPages.requestPermission'),
        'Settings',
        requestNotificationPermission,
        {
          enabled: !notificationAdapter
            ? { value: false, reason: tr('settingsPages.notifyNotSupported') }
            : notificationPermission === 'granted'
              ? { value: false, reason: tr('settingsPages.permissionAlready') }
              : { value: true },
        },
      ),
      keyboardAction(
        'settings:send-test-notification',
        tr('settingsPages.testNotification'),
        'Settings',
        async () => {
          if (!notificationAdapter) return;
          if ((await notificationAdapter.getPermission()) !== 'granted') {
            throw new Error(tr('settingsPages.grantBeforeTest'));
          }
          await notificationAdapter.show({
            title: tr('settingsPages.testTitle'),
            body: tr('settingsPages.testBody'),
          });
          useAppStore
            .getState()
            .pushToast({ tone: 'success', message: tr('settingsPages.testSent') });
        },
        {
          enabled: !notificationAdapter
            ? { value: false, reason: tr('settingsPages.notifyNotSupported') }
            : notificationPermission !== 'granted'
              ? { value: false, reason: tr('settingsPages.grantFirst') }
              : { value: true },
          glyph: '◉',
          keywords: paletteKeywords('kwNotify'),
        },
      ),
      keyboardAction(
        'settings:reset-split-layout',
        tr('settingsPages.cmdResetSplit'),
        'Settings',
        () => {
          resetSplitWorkspaceLayouts();
          useAppStore
            .getState()
            .pushToast({ tone: 'success', message: tr('settingsPages.splitRestored') });
        },
        {
          confirmation: {
            kind: 'destructive',
            title: tr('settingsPages.confirmResetSplit'),
            description: tr('settingsPages.splitSizesDefault'),
          },
        },
      ),
      keyboardAction(
        'settings:reset-packet-dock',
        tr('settingsPages.cmdResetDock'),
        'Settings',
        () => {
          resetVerticalDockLayouts();
          useAppStore
            .getState()
            .pushToast({ tone: 'success', message: tr('settingsPages.dockRestored') });
        },
        {
          confirmation: {
            kind: 'destructive',
            title: tr('settingsPages.confirmResetDock'),
            description: tr('settingsPages.dockSizeDefault'),
          },
        },
      ),
      keyboardAction(
        'settings:toggle-packet-console-placement',
        tr('settingsPages.cmdConsolePlacement'),
        'Settings',
        () => {
          const state = useAppStore.getState();
          const next = state.packetConsolePlacement === 'auto' ? 'bottom' : 'auto';
          state.setPacketConsolePlacement(next);
          state.pushToast({
            tone: 'success',
            message: `${tr('settingsPages.consolePlacement')}: ${tr(`settingsPages.consolePlacement_${next}`)}`,
          });
        },
      ),
      keyboardAction(
        'settings:open-packet-console',
        tr('settingsPages.openConsole'),
        'Settings',
        () => useAppStore.getState().setPacketConsoleOpen(true),
      ),
      keyboardAction(
        'settings:open-diagnostics',
        tr('settingsPages.cmdOpenDiagnostics'),
        'Settings',
        () => scrollToSection('privacy'),
      ),
      keyboardAction(
        'settings:check-update',
        tr('settingsPages.cmdCheckUpdates'),
        'Settings',
        () => updates && runUpdateStatusAction(() => updates.check()),
        {
          enabled: !updates
            ? { value: false, reason: tr('settingsPages.updatesUnavailable') }
            : updateStatus?.phase === 'checking'
              ? { value: false, reason: tr('settingsPages.updateRunning') }
              : { value: true },
          platforms: ['desktop'],
        },
      ),
      keyboardAction(
        'settings:save-live-mibs',
        tr('settingsPages.cmdSaveLive'),
        'Settings',
        saveLiveSettings,
        {
          enabled:
            liveState.phase !== 'dirty'
              ? {
                  value: false,
                  reason: tr('settingsPages.liveNoChanges'),
                }
              : !liveNumericValidation.valid
                ? {
                    value: false,
                    reason: liveNumericValidationReason ?? tr('settingsPages.liveInvalid'),
                  }
                : { value: true },
          confirmation: { kind: 'remote', title: tr('settingsPages.confirmSaveLive') },
        },
      ),
      keyboardAction(
        'settings:cancel-live-mibs',
        tr('settingsPages.cmdCancelLive'),
        'Settings',
        () => {
          liveController.cancel(liveScopeKey);
          resetLiveNumericForm();
        },
        {
          enabled: liveController.canCancel(liveScopeKey)
            ? { value: true }
            : {
                value: false,
                reason: tr('settingsPages.liveNoDraft'),
              },
        },
      ),
      keyboardAction(
        'settings:retry-live-mibs',
        tr('settingsPages.cmdRetryLive'),
        'Settings',
        () => liveController.retry(liveScopeKey, liveTransport()),
        {
          enabled:
            liveState.phase === 'error-reverted'
              ? { value: true }
              : {
                  value: false,
                  reason: tr('settingsPages.liveNoRejected'),
                },
          confirmation: { kind: 'remote', title: tr('settingsPages.confirmRetryLive') },
        },
      ),
      keyboardAction(
        'settings:reconcile-live-mibs',
        tr('settingsPages.cmdReconcileLive'),
        'Settings',
        () => liveController.reconcile(liveScopeKey, liveTransport().read),
        {
          enabled:
            liveState.phase === 'uncertain'
              ? { value: true }
              : { value: false, reason: tr('settingsPages.liveNotUncertain') },
        },
      ),
      keyboardAction(
        'settings:acknowledge-live-mibs',
        tr('settingsPages.cmdAckLive'),
        'Settings',
        () => {
          liveController.acknowledge(liveScopeKey);
          return liveController.save(liveScopeKey, liveTransport());
        },
        {
          enabled:
            liveState.phase === 'error-reverted'
              ? { value: true }
              : {
                  value: false,
                  reason: tr('settingsPages.liveNoAck'),
                },
          confirmation: { kind: 'remote', title: tr('settingsPages.confirmAckLive') },
        },
      ),
      keyboardAction(
        'settings:save-update-preference',
        tr('settingsPages.cmdSaveUpdatePref'),
        'Settings',
        () => updatePreferenceController.save(updatePreferenceTransport()),
        {
          enabled:
            updatePreferenceState.phase === 'dirty'
              ? { value: true }
              : { value: false, reason: tr('settingsPages.updateNoChange') },
          confirmation: { kind: 'remote', title: tr('settingsPages.confirmSaveUpdate') },
          platforms: ['desktop'],
        },
      ),
      keyboardAction(
        'settings:cancel-update-preference',
        tr('settingsPages.cmdCancelUpdate'),
        'Settings',
        () => updatePreferenceController.cancel(),
        {
          enabled: updatePreferenceController.canCancel()
            ? { value: true }
            : { value: false, reason: tr('settingsPages.updateNoDraft') },
          platforms: ['desktop'],
        },
      ),
      keyboardAction(
        'settings:retry-update-preference',
        tr('settingsPages.cmdRetryUpdate'),
        'Settings',
        () => updatePreferenceController.retry(updatePreferenceTransport()),
        {
          enabled:
            updatePreferenceState.phase === 'error-reverted'
              ? { value: true }
              : { value: false, reason: tr('settingsPages.updateNoRejected') },
          confirmation: { kind: 'remote', title: tr('settingsPages.confirmRetryUpdate') },
          platforms: ['desktop'],
        },
      ),
      keyboardAction(
        'settings:reconcile-update-preference',
        tr('settingsPages.cmdReconcileUpdate'),
        'Settings',
        () => updatePreferenceController.reconcile(updatePreferenceTransport().read),
        {
          enabled:
            updatePreferenceState.phase === 'uncertain'
              ? { value: true }
              : { value: false, reason: tr('settingsPages.updateNotUncertain') },
          platforms: ['desktop'],
        },
      ),
      keyboardAction(
        'settings:acknowledge-update-preference',
        tr('settingsPages.cmdAckUpdate'),
        'Settings',
        () => updatePreferenceController.acknowledgeAndResume(),
        {
          enabled:
            updatePreferenceState.phase === 'error-reverted'
              ? { value: true }
              : { value: false, reason: tr('settingsPages.updateNoAck') },
          platforms: ['desktop'],
        },
      ),
      keyboardAction(
        'settings:save-resolver',
        tr('settingsPages.cmdSaveResolver'),
        'Settings',
        () => resolverController.save(resolverTransport()),
        {
          enabled:
            resolverState.phase === 'dirty'
              ? { value: true }
              : { value: false, reason: tr('settingsPages.resolverNoChanges') },
          confirmation: { kind: 'remote', title: tr('settingsPages.confirmSaveResolver') },
        },
      ),
      keyboardAction(
        'settings:cancel-resolver',
        tr('settingsPages.cmdCancelResolver'),
        'Settings',
        () => resolverController.cancel(),
        {
          enabled: resolverController.canCancel()
            ? { value: true }
            : { value: false, reason: tr('settingsPages.resolverNoDraft') },
        },
      ),
      keyboardAction(
        'settings:retry-resolver',
        tr('settingsPages.cmdRetryResolver'),
        'Settings',
        () => resolverController.retry(resolverTransport()),
        {
          enabled:
            resolverState.phase === 'error-reverted'
              ? { value: true }
              : { value: false, reason: tr('settingsPages.resolverNoRejected') },
          confirmation: { kind: 'remote', title: tr('settingsPages.confirmRetryResolver') },
        },
      ),
      keyboardAction(
        'settings:reconcile-resolver',
        tr('settingsPages.cmdReconcileResolver'),
        'Settings',
        () => resolverController.reconcile(resolverTransport().read),
        {
          enabled:
            resolverState.phase === 'uncertain'
              ? { value: true }
              : { value: false, reason: tr('settingsPages.resolverNotUncertain') },
        },
      ),
      keyboardAction(
        'settings:acknowledge-resolver',
        tr('settingsPages.cmdAckResolver'),
        'Settings',
        () => resolverController.acknowledgeAndResume(),
        {
          enabled:
            resolverState.phase === 'error-reverted'
              ? { value: true }
              : { value: false, reason: tr('settingsPages.resolverNoAck') },
        },
      ),
      keyboardAction(
        'settings:save-packet-retention',
        tr('settingsPages.cmdSaveRetention'),
        'Settings',
        () => packetRetentionController.save(packetRetentionTransport()),
        {
          enabled:
            packetRetentionState.phase !== 'dirty'
              ? { value: false, reason: tr('settingsPages.retentionNoChange') }
              : packetRetentionValidation.valid
                ? { value: true }
                : {
                    value: false,
                    reason: packetRetentionValidationReason ?? tr('settingsPages.retentionInvalid'),
                  },
          confirmation: { kind: 'remote', title: tr('settingsPages.confirmSaveRetention') },
        },
      ),
      keyboardAction(
        'settings:cancel-packet-retention',
        tr('settingsPages.cmdCancelRetention'),
        'Settings',
        () => packetRetentionController.cancel(),
        {
          enabled: packetRetentionController.canCancel()
            ? { value: true }
            : { value: false, reason: tr('settingsPages.retentionNoDraft') },
        },
      ),
      keyboardAction(
        'settings:retry-packet-retention',
        tr('settingsPages.cmdRetryRetention'),
        'Settings',
        () => packetRetentionController.retry(packetRetentionTransport()),
        {
          enabled:
            packetRetentionState.phase === 'error-reverted'
              ? { value: true }
              : { value: false, reason: tr('settingsPages.retentionNoRejected') },
          confirmation: { kind: 'remote', title: tr('settingsPages.confirmRetryRetention') },
        },
      ),
      keyboardAction(
        'settings:reconcile-packet-retention',
        tr('settingsPages.cmdReconcileRetention'),
        'Settings',
        () => packetRetentionController.reconcile(packetRetentionTransport().read),
        {
          enabled:
            packetRetentionState.phase === 'uncertain'
              ? { value: true }
              : { value: false, reason: tr('settingsPages.retentionNotUncertain') },
        },
      ),
      keyboardAction(
        'settings:acknowledge-packet-retention',
        tr('settingsPages.cmdAckRetention'),
        'Settings',
        () => packetRetentionController.acknowledgeAndResume(),
        {
          enabled:
            packetRetentionState.phase === 'error-reverted'
              ? { value: true }
              : { value: false, reason: tr('settingsPages.retentionNoAck') },
        },
      ),
    ],
    [
      tr,
      liveController,
      liveNumericValidationReason,
      liveNumericValidation.valid,
      liveScopeKey,
      liveState.phase,
      layoutDirectionRestartRequired,
      layoutRestartBusy,
      notificationAdapter,
      notificationPermission,
      packetRetentionController,
      packetRetentionState.phase,
      packetRetentionTransport,
      packetRetentionValidationReason,
      packetRetentionValidation.valid,
      requestNotificationPermission,
      resetLiveNumericForm,
      restartLayoutDirection,
      resolverController,
      resolverState.phase,
      resolverTransport,
      runUpdateStatusAction,
      saveLiveSettings,
      scrollToSection,
      updatePreferenceController,
      updatePreferenceState.phase,
      updatePreferenceTransport,
      updateStatus?.phase,
      updates,
      liveTransport,
      translate,
    ],
  );
  useRegisteredCatalogActions('settings', settingsActions);
  return {
    infoStatus,
    onRetryInfo,
    host,
    info,
    i18n,
    onBrowseThemes,
    executeAction,
    scrollToSection,
    automationOffset,
    engine,
    ownsEngine,
    t,
    updates,
    sources,
    cache,
    history,
    error,
    themeMode,
    lightThemeId,
    darkThemeId,
    installedThemes,
    openVsxThemeCatalogEnabled,
    notificationPreferences,
    setNotificationPreference,
    densityMode,
    motionPreference,
    motionResolution,
    motionSystemReducedMotion,
    localePreference,
    localeHydrated,
    translate,
    parserMode,
    layoutDirectionAdapter,
    requiredLayoutDirection,
    activeLayoutDirection,
    layoutDirectionRestartRequired,
    monitoringExportPreferences,
    switchMapPreferences,
    setSwitchMapPreferences,
    ciscoSnapshotPreferences,
    setCiscoSnapshotPreferences,
    mibWorkspacePreferences,
    setMibWorkspacePreferences,
    patternTraceColor,
    agentProfiles,
    sourceCollectionController,
    sourceCollectionState,
    cacheClearController,
    cacheClearState,
    sourceCollectionBlocked,
    updateLifetime,
    updatePreferenceController,
    updateStatusCoordinator,
    packetRetentionLifetime,
    packetRetentionController,
    liveController,
    resolverController,
    notificationAdapter,
    cacheSource,
    availableThemes,
    importThemes,
    externalSources,
    liveScopeKey,
    resolverState,
    resolverReadiness,
    resolverDraft,
    resolverAvailability,
    resolverTransport,
    updatePreferenceState,
    updatePreferenceReadiness,
    automaticChecks,
    updatePreferenceTransport,
    runUpdateStatusAction,
    packetRetentionState,
    packetRetentionReadiness,
    packetRetentionValidation,
    packetRetentionValidationReason,
    packetRetention,
    authoritativePacketStatus,
    packetStatusOperation,
    packetRetentionTransport,
    liveState,
    liveReadiness,
    globalLiveState,
    liveSettings,
    liveOverrides,
    agentLiveState,
    effectiveLiveSettings,
    liveNumericForm,
    liveNumericValidation,
    liveNumericValidationReason,
    lastSyncedLiveSettings,
    liveConfirmedSignature,
    editLiveSetting,
    editLiveNumericSetting,
    resetLiveNumericForm,
    liveTransport,
    saveLiveSettings,
    clearPreview,
    openEditor,
    closeEditor,
    importConfiguration,
    exportConfiguration,
    requestNotificationPermission,
    restartLayoutDirection,
    reportActionError,
    dispatchRegistered,
    settingsActions,
    layoutRestartBusy,
    setLayoutRestartBusy,
    layoutRestartError,
    setLayoutRestartError,
    editing,
    setEditing,
    testModule,
    setTestModule,
    configTransfer,
    setConfigTransfer,
    transferMessage,
    transferSucceeded,
    setTransferMessage,
    activeSection,
    setActiveSection,
    updateStatus,
    setUpdateStatus,
    setUpdatePreferenceRevision,
    showLicenses,
    setShowLicenses,
    setPacketRetentionRevision,
    patternTraceColorDraft,
    setPatternTraceColorDraft,
    monitoringPrefixDraft,
    setMonitoringPrefixDraft,
    monitoringIntervalDraft,
    setMonitoringIntervalDraft,
    switchMapMaxRowsDraft,
    setSwitchMapMaxRowsDraft,
    switchMapStaleThresholdDraft,
    setSwitchMapStaleThresholdDraft,
    switchMapRetentionDraft,
    setSwitchMapRetentionDraft,
    ciscoMaxRowsDraft,
    setCiscoMaxRowsDraft,
    ciscoTimeoutDraft,
    setCiscoTimeoutDraft,
    ciscoRetentionDraft,
    setCiscoRetentionDraft,
    ciscoVolatileThresholdDraft,
    setCiscoVolatileThresholdDraft,
    mibAutosaveDraft,
    setMibAutosaveDraft,
    mibRetentionDraft,
    setMibRetentionDraft,
    mibNativeLimitDraft,
    setMibNativeLimitDraft,
    liveAgentId,
    setLiveAgentId,
    setLiveRevision,
    setResolverRevision,
    liveNumericForms,
    setLiveNumericForms,
    themeImportBusy,
    setThemeImportBusy,
    themeImportMessage,
    setThemeImportMessage,
    notificationPermission,
    setNotificationPermission,
    notificationPermissionMessage,
    setNotificationPermissionMessage,
    mode,
    supportsSplitView,
  };
}

export type SettingsModel = ReturnType<typeof useSettingsModel>;
