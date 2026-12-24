export { EngineProvider, useEngine, useEngineOwnership } from './engine-context';
export { EngineEffectHarness } from './engine-effect-harness';
export { ApplianceRoot, type ApplianceConnectionState } from './screens/ApplianceRoot';
export { createApplianceClient } from './appliance-client';
export { EngineOwnershipSlot } from './engine-ownership-slot';
export { AppRoot, type AppHostAdapter } from './AppRoot';
export {
  createReloadLayoutDirectionAdapter,
  prepareHydratedLayoutDirection,
  type HostLayoutDirectionAdapter,
  type LayoutDirection,
  type ReloadLayoutDirectionRuntime,
} from './layout-direction';
export type { HostNotificationAdapter, NotificationPermissionState } from './notification-delivery';
export type {
  PaletteCommand,
  PaletteCommandEffect,
  PaletteHistoryStorage,
  PaletteRecentItem,
} from './command-palette';
export { useAppStore } from './store';
export {
  createI18n,
  isRtlLocale,
  bidiPseudoLocale,
  expandPseudoLocale,
  pseudoCatalog,
  LOCALE_CATALOGS,
  type LocalePreference,
  type MessageCatalog,
  type MessageKey,
  type PseudoLocale,
  type RuntimeLocale,
  type SupportedLocale,
  LOCALE_STORAGE_KEY,
  createLocalePreferenceController,
  defaultLocalePreference,
  parseLocalePreference,
  readLocalePreference,
  serializeLocalePreference,
  type LocalePersistencePhase,
  type LocalePreferenceSnapshot,
  type LocaleStorageAdapter,
} from './i18n';
export {
  capabilityGateModel,
  capabilityLabel,
  createEngineInfoSnapshot,
  type CapabilityGateModel,
  type CapabilityKey,
  type EngineInfoSnapshot,
} from './capabilities';
export { CapabilityGate } from './components/CapabilityGate';
export {
  AutomationActionEditor,
  type AutomationActionEditorProps,
} from './components/AutomationActionEditor';
export {
  ACTION_KIND_LABELS,
  AutomationActionCard,
  type AutomationActionAuthorization,
  type AutomationActionCardProps,
  type AutomationProfileKind,
  type AutomationProfileOption,
} from './components/AutomationActionCard';
export {
  AutomationTemplatePreview,
  previewTriggerForActionKind,
  syntheticAutomationContext,
  type AutomationPreviewTrigger,
  type AutomationTemplatePreviewOutput,
  type AutomationTemplatePreviewProps,
} from './components/AutomationTemplatePreview';
export { MonitoringExportWizard } from './components/MonitoringExportWizard';
export {
  DiagnosticsExport,
  diagnosticSectionLabel,
  toggleDiagnosticSection,
} from './components/DiagnosticsExport';
export { REDACTION_CATEGORIES, DIAGNOSTIC_SECTION_LABELS } from './diagnostics-export';
export {
  ActionRegistry,
  ActionConfirmationRequiredError,
  ActionRegistrationChangedError,
  ActionUnavailableError,
  assertActionExposureInvariants,
  resolveActionPlatform,
  type ActionConfirmationAuthorizer,
  type ActionEnabledState,
  type ActionPlatform,
  type ActionShortcutBinding,
  type AppAction,
} from './action-registry';
export {
  CONTEXTUAL_ACTION_CLASSIFICATIONS,
  KEYBOARD_ACTION_CATALOG,
  KEYBOARD_ACTION_IDS,
  assertCatalogOwnerActions,
  assertContextualActionClassifications,
  keyboardAction,
  type CatalogKeyboardActionId,
  type ContextualActionClassification,
  type KeyboardActionOwner,
} from './keyboard-action-catalog';
export { dispatchRegisteredAction } from './action-dispatch';
export {
  THEME_IMPORT_LIMITS,
  prepareThemeImport,
  prepareThemeImports,
  type PreparedThemeImport,
  type RawThemeImportFile,
} from './theme-import';
export type { ThemeStorageAdapter } from './theme-storage';
export {
  acknowledgeRemoteEditError,
  beginRemoteEdit,
  canCancelRemoteEdit,
  createRemoteEditState,
  editRemoteDraft,
  getRemoteEditDisplayValue,
  markRemoteEditUncertain,
  queueRemoteEdit,
  reconcileRemoteEdit,
  rejectRemoteEdit,
  structuralRemoteEditEquality,
  succeedRemoteEdit,
  type RemoteEditEquality,
  type RemoteEditPhase,
  type RemoteEditRequest,
  type RemoteEditState,
} from './remote-edit-transaction';
export {
  RESOLVER_SETTINGS_SCOPE,
  ResolverSettingsController,
  resolverSettingsStatusText,
  type ResolverSettingsReadiness,
  type ResolverSettingsTransport,
} from './resolver-settings-transaction';
export {
  AUTOMATIC_UPDATE_PREFERENCE_SCOPE,
  AutomaticUpdatePreferenceController,
  UpdateStatusCoordinator,
  updatePreferenceStatusText,
  type UpdatePreferenceReadiness,
  type UpdatePreferenceSnapshot,
  type UpdatePreferenceTransport,
} from './update-preference-transaction';
export {
  PACKET_RETENTION_SCOPE,
  PacketRetentionController,
  packetRetentionStatusText,
  validatePacketRetention,
  type PacketRetentionReadiness,
  type PacketRetentionTransport,
  type PacketRetentionValidation,
  type PacketStatusOperationState,
} from './packet-retention-transaction';
export {
  PacketBootstrapCoordinator,
  type PacketBootstrapSinks,
  type PacketBootstrapToken,
} from './packet-bootstrap-coordinator';
export { EngineLifetimeCoordinator, type EngineLifetimeToken } from './engine-lifetime-coordinator';
export * from './file-import';
export {
  createIssueTemplate,
  issueGuideUrl,
  GITHUB_BUG_REPORT_URL,
  type IssueGuideContext,
} from './issue-guide';
export * from './automation/action-draft';
export { automationRunStatusLabel, automationRunStatusTone } from './automation/run-status';
export {
  RemoteSourceBrowser,
  isRemoteSourceKind,
  normalizeRemotePath,
  remoteSourceKindLabel,
  resolveRemotePath,
  type RemoteSourceBrowserEntry,
  type RemoteSourceBrowserProps,
  type RemoteSourceBrowserSource,
  type RemoteSourceBrowse,
  type RemoteSourceBrowseResult,
} from './components/RemoteSourceBrowser';
export {
  FileImportProvider,
  useFileImportAdapter,
  type FileImportAdapter,
} from './file-import-context';
