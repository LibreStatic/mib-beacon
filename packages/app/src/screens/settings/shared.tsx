import { sentenceCase } from '../../sentence-case';
import { CapabilityGate } from '../../components/CapabilityGate';
import { useMemo, useState, useSyncExternalStore } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  Button,
  Card,
  Field,
  Icon,
  IconButton,
  Label,
  Mono,
  Pill,
  Row,
  SectionTitle,
  Text,
  ThemedSwitch,
  useTheme,
  SegmentedControl,
  useModalAnimation,
  useSafeAreaBottomInset,
  useSafeAreaSidePadding,
  useSafeAreaTopInset,
  readerGroup,
} from '@mibbeacon/ui';
import type {
  EngineInfo,
  ResolverSourceDraft,
  SourceConfig,
  SourceKind,
  CiscoSnapshotCollectorSection,
} from '@mibbeacon/core/client';
import { SshHostKeyProbe } from '../../components/SshHostKeyProbe';
import { CatalogDownloadHosts } from '../../components/CatalogDownloadHosts';
import { parseHostList } from '../../resolver-hosts';
import { type CapabilityKey } from '../../capabilities';
import { LOCALE_OPTIONS } from '../../i18n/locale-names';
import { useEngine, useEngineOwnership } from '../../engine-context';
import { useAppStore } from '../../store';
import {
  cancelResolverSourcePreview,
  dragResolverSource,
  moveResolverSource,
  previewResolverSource,
  removeResolverSource,
  resolverSourceController,
  saveResolverSource,
  testResolverSource,
  toggleResolverSource,
} from '../../actions';
import type { HostUpdateStatus } from '../../AppRoot';
import { type UpdatePreferenceSnapshot } from '../../update-preference-transaction';
import {
  resolverSourceCollectionStatusText,
  resolverSourceEditorRecovery,
} from '../../resolver-source-collection';
import { SettingRow } from './setting-row';
import { useTranslate, type Translate } from '../../i18n/context';
import { activeLocale, translateNow } from '../../i18n/runtime';

const URL_TEMPLATE_EXAMPLE = 'https://example/mibs/@mib@';

const WEBDAV_EXAMPLE = 'https://dav.example/';

const PRIVATE_KEY_EXAMPLE = '-----BEGIN OPENSSH PRIVATE KEY-----';
const PUBLIC_HEADERS_EXAMPLE = '{"Accept":"text/plain"}';
const SECRET_HEADERS_EXAMPLE = '{"Authorization":"Bearer …"}';

export const CUSTOM_KINDS = [
  { kind: 'http-template', labelKey: 'settingsPages.kindHttp' },
  { kind: 'ftp', label: 'FTP / FTPS' },
  { kind: 'json-catalog', labelKey: 'settingsPages.kindJson' },
  { kind: 'github-tree', labelKey: 'settingsPages.kindGithub' },
  { kind: 'webdav', label: 'WebDAV' },
  { kind: 'sftp', label: 'SFTP' },
  { kind: 'scp', label: 'SCP' },
] as const;

export function sourceKindLabel(tr: Translate, kind: SourceConfig['kind']): string {
  if (kind === 'cache') return tr('sourcesUi.sourceKindCache');
  const item = CUSTOM_KINDS.find((candidate) => candidate.kind === kind);
  if (!item) return kind;
  return 'labelKey' in item ? tr(item.labelKey) : item.label;
}

export const CAPABILITY_KEYS: CapabilityKey[] = [
  'trapReceive',
  'backgroundRuntime',
  'commandDirect',
  'commandShell',
  'smtp',
  'trapForward',
  'notify',
  'sound',
  'resolverSsh',
  'resolverWebDav',
  'localFileWorkspace',
  'applianceApi',
  'diagnosticsExport',
];

export { LOCALE_OPTIONS };

export const CISCO_SNAPSHOT_SECTIONS = [
  'inventory',
  'sensors',
  'cpu',
  'memory',
  'software',
  'neighbors',
  'stack',
] as const satisfies readonly CiscoSnapshotCollectorSection[];

export function normalizeMonitoringInterval(value: string): number | null {
  const parsed = Number(value.trim());
  if (!Number.isFinite(parsed)) return null;
  return Math.min(86_400, Math.max(5, Math.trunc(parsed)));
}

export function normalizeMibWorkspaceNumber(
  value: string,
  min: number,
  max: number,
): number | null {
  const parsed = Number(value.trim());
  if (!Number.isFinite(parsed)) return null;
  return Math.min(max, Math.max(min, Math.trunc(parsed)));
}

export function toUpdatePreferenceSnapshot(
  state: { preferences: { automaticChecks: boolean }; status: HostUpdateStatus } | null | undefined,
): UpdatePreferenceSnapshot | null {
  return state
    ? { automaticChecks: state.preferences.automaticChecks, status: state.status }
    : null;
}

export function SettingToggle({
  label,
  hint,
  value,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <SettingRow label={label} hint={hint} inline>
      <ThemedSwitch
        accessibilityLabel={label}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
      />
    </SettingRow>
  );
}

export function SourceRow({
  source,
  first,
  last,
  index = 0,
  count = 1,
  testModule,
  onEdit,
}: {
  source: SourceConfig;
  first: boolean;
  last: boolean;
  index?: number;
  count?: number;
  testModule: string;
  onEdit: () => void;
}) {
  const tr = useTranslate();
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  const collection = resolverSourceController(engine, ownsEngine, false);
  const collectionState = collection.snapshot();
  const blocked =
    collectionState.readiness.phase !== 'ready' ||
    ['error-reverted', 'uncertain', 'conflict'].includes(collectionState.phase);
  const sourceMutationStatus = collection.statusFor(source.id);
  const test = useAppStore((s) => s.sourceTestResults[source.id]);
  const testing = Boolean(useAppStore((s) => s.sourceTestHandles[source.id]));
  const fixedCache = source.kind === 'cache';
  const dragResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !fixedCache && !blocked,
        onMoveShouldSetPanResponder: (_event, gesture) =>
          !fixedCache && !blocked && Math.abs(gesture.dy) > 4,
        onPanResponderRelease: (_event, gesture) => {
          const rows = Math.round(gesture.dy / 64);
          if (rows !== 0) {
            void dragResolverSource(
              engine,
              source.id,
              Math.max(0, Math.min(count - 1, index + rows)),
              ownsEngine,
            ).catch(() => undefined);
          }
        },
      }),
    [blocked, count, engine, fixedCache, index, ownsEngine, source.id],
  );
  return (
    <View style={[styles.sourceRow, { borderTopColor: t.components.divider }]}>
      <View style={styles.sourceOrder}>
        {fixedCache ? (
          <Icon name="check" size={18} color={t.ok} />
        ) : (
          <>
            <View
              {...dragResponder.panHandlers}
              {...readerGroup()}
              accessibilityLabel={tr('settingsPages.dragSource', { name: source.name })}
              accessibilityHint={tr('settingsPages.dragSourceHint')}
              style={styles.dragHandle}
            >
              <Icon name="more-vertical" size={16} color={t.textDim} />
            </View>
            <IconButton
              icon="sort-up"
              label={tr('settingsPages.moveEarlier', { name: source.name })}
              disabled={first || blocked}
              onPress={() =>
                void moveResolverSource(engine, source.id, -1, ownsEngine).catch(() => undefined)
              }
            />
            <IconButton
              icon="sort-down"
              label={tr('settingsPages.moveLater', { name: source.name })}
              disabled={last || blocked}
              onPress={() =>
                void moveResolverSource(engine, source.id, 1, ownsEngine).catch(() => undefined)
              }
            />
          </>
        )}
      </View>
      <View style={styles.sourceCopy}>
        <Row style={styles.wrap}>
          <Text style={{ color: t.text, fontSize: 13, fontWeight: '800' }}>{source.name}</Text>
          <Pill text={sourceKindLabel(tr, source.kind)} />
          {source.builtIn ? (
            <Pill text={tr('settingsPages.builtIn')} color={t.kind.module} />
          ) : null}
          {sourceMutationStatus ? (
            <Pill
              text={sentenceCase(sourceMutationStatus)}
              color={sourceMutationStatus === 'updating' ? t.warn : t.textDim}
            />
          ) : null}
        </Row>
        <Mono dim size={9} numberOfLines={1}>
          {sourceLocation(source)}
        </Mono>
        {source.stats ? (
          <Label tone="dim" size={9}>
            {source.stats.lastUsedAt
              ? tr('settingsPages.lastUsed', {
                  when: new Date(source.stats.lastUsedAt).toLocaleString(activeLocale()),
                })
              : tr('settingsPages.neverUsed')}
            {' · '}
            {source.stats.lastResult ?? tr('settingsPages.noResult')}
            {' · '}
            {tr('settingsPages.cacheHits', { count: source.stats.cacheHits })}
          </Label>
        ) : null}
        {source.validationError ? (
          <Label tone="error" size={10}>
            {source.validationError}
          </Label>
        ) : null}
        {test ? (
          <View style={{ gap: 2 }}>
            <Label tone={test.ok ? 'ok' : test.state === 'started' ? 'dim' : 'error'} size={10}>
              {test.ok
                ? tr('settingsPages.foundAt', { location: test.location ?? source.name })
                : `${test.stage ? `${test.stage}${test.httpStatus ? tr('settingsPages.httpStatus', { httpStatus: test.httpStatus }) : ''}: ` : ''}${test.message ?? test.state}`}
            </Label>
            {test.responseExcerpt ? (
              <Mono dim size={9} numberOfLines={4}>
                {test.responseExcerpt}
              </Mono>
            ) : null}
          </View>
        ) : null}
      </View>
      {fixedCache ? (
        <Pill text={tr('settingsPages.alwaysFirst')} color={t.ok} />
      ) : (
        <ThemedSwitch
          accessibilityLabel={tr('settingsPages.enableSource', { name: source.name })}
          value={source.enabled}
          disabled={blocked}
          onValueChange={() =>
            void toggleResolverSource(engine, source, ownsEngine).catch(() => undefined)
          }
        />
      )}
      <View style={styles.sourceActions}>
        {source.kind !== 'cache' ? (
          <Button
            title={testing ? tr('settingsPages.testing') : tr('settingsPages.testSource')}
            small
            variant="ghost"
            disabled={testing || !source.enabled || !testModule.trim()}
            onPress={() =>
              void testResolverSource(engine, source.id, testModule, ownsEngine).catch(
                () => undefined,
              )
            }
          />
        ) : null}
        {!source.builtIn ? (
          <Button
            title={tr('settingsPages.edit')}
            small
            variant="ghost"
            disabled={blocked}
            onPress={onEdit}
          />
        ) : null}
      </View>
    </View>
  );
}

export interface FormState {
  id: string;
  name: string;
  kind: Exclude<SourceKind, 'cache'>;
  urlTemplate: string;
  fixedExtension: string;
  modulePattern: string;
  authKind: 'none' | 'basic';
  username: string;
  password: string;
  headers: string;
  secretHeaders: string;
  storedSecretHeaders: number;
  clearStoredSecretHeaders: boolean;
  owner: string;
  repo: string;
  branch: string;
  pathPrefix: string;
  token: string;
  storedToken: boolean;
  clearStoredToken: boolean;
  refreshDays: string;
  host: string;
  port: string;
  secure: 'none' | 'ftps-explicit';
  anonymous: boolean;
  pathTemplate: string;
  catalogUrl: string;
  urlQuery: string;
  nameQuery: string;
  baseUrl: string;
  root: string;
  credentialKind: 'password' | 'private-key';
  privateKey: string;
  passphrase: string;
  storedCredential: boolean;
  clearStoredCredential: boolean;
  hostKeySha256: string;
  additionalHosts: string;
  allowPrivateNetwork: boolean;
}

/** Source kinds that depend on a host capability. */
export const SOURCE_KIND_CAPABILITY: Partial<Record<SourceKind, 'resolverSsh' | 'resolverWebDav'>> =
  { sftp: 'resolverSsh', scp: 'resolverSsh', webdav: 'resolverWebDav' };

export function SourceEditor({
  source,
  visible,
  onClose,
  capabilities,
  onOpenSettings,
}: {
  capabilities?: EngineInfo['capabilities'];
  onOpenSettings?: (settingsTarget: string) => void;
  source?: SourceConfig;
  visible: boolean;
  onClose: () => void;
}) {
  const slideAnimation = useModalAnimation('slide');
  return (
    <Modal
      visible={visible}
      statusBarTranslucent
      navigationBarTranslucent
      animationType={slideAnimation}
      onRequestClose={onClose}
    >
      {visible ? (
        <SourceEditorBody
          key={source?.id ?? 'new'}
          source={source}
          onClose={onClose}
          capabilities={capabilities}
          onOpenSettings={onOpenSettings}
        />
      ) : null}
    </Modal>
  );
}

export function SourceEditorBody({
  source,
  onClose,
  capabilities,
  onOpenSettings,
}: {
  capabilities?: EngineInfo['capabilities'];
  onOpenSettings?: (settingsTarget: string) => void;
  source?: SourceConfig;
  onClose: () => void;
}) {
  const tr = useTranslate();
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  const topInset = useSafeAreaTopInset();
  const sidePadding = useSafeAreaSidePadding();
  const bottomInset = useSafeAreaBottomInset();
  const sourceController = resolverSourceController(engine, ownsEngine, false);
  const sourceState = useSyncExternalStore(
    (listener) => sourceController.subscribe(listener),
    () => sourceController.snapshot(),
    () => sourceController.snapshot(),
  );
  const editorBlocked = ['error-reverted', 'uncertain', 'conflict'].includes(sourceState.phase);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [form, setForm] = useState<FormState>(() => sourceToForm(source));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [failedOperation, setFailedOperation] = useState<'save' | 'delete'>('save');
  const [localCommand, setLocalCommand] = useState<string | null>(null);
  const capability = SOURCE_KIND_CAPABILITY[form.kind];
  const availability = capability ? capabilities?.[capability] : undefined;
  const unavailable = availability !== undefined && availability.state !== 'available';
  const previewing = Boolean(useAppStore((state) => state.sourcePreviewHandle));
  const catalogPreview = useAppStore((state) => state.sourcePreview);
  const editorRecovery = resolverSourceEditorRecovery(
    sourceState,
    localCommand,
    Boolean(error),
    saving,
  );
  const patch = (next: Partial<FormState>) => {
    void cancelResolverSourcePreview(engine, ownsEngine).catch(() => undefined);
    setForm((current) => ({ ...current, ...next }));
  };

  const save = async (retry = false) => {
    setSaving(true);
    setFailedOperation('save');
    setLocalCommand(source ? `update:${source.id}` : 'create');
    setError(null);
    try {
      await saveResolverSource(
        engine,
        buildSourceDraft(form, source),
        source?.id,
        ownsEngine,
        retry,
      );
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  const previewCatalog = async () => {
    setError(null);
    try {
      const draft = buildSourceDraft(form, source);
      if (draft.config.kind !== 'json-catalog')
        throw new Error(tr('settingsPages.previewJsonOnly'));
      await previewResolverSource(engine, draft, ownsEngine);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const remove = async (retry = false) => {
    if (!source) return;
    setSaving(true);
    setFailedOperation('delete');
    setLocalCommand(`remove:${source.id}`);
    setError(null);
    try {
      await removeResolverSource(engine, source.id, ownsEngine, retry);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[
        styles.editorRoot,
        { backgroundColor: t.bg, paddingTop: topInset, paddingBottom: bottomInset },
        sidePadding,
      ]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.editorHead, { borderBottomColor: t.border }]}>
        <View>
          <SectionTitle>
            {source ? tr('settingsPages.editSource') : tr('settingsPages.newSource')}
          </SectionTitle>
          <Text style={[styles.editorTitle, { color: t.text }]}>
            {source?.name ?? tr('settingsPages.connectCatalog')}
          </Text>
        </View>
        <IconButton icon="close" label={tr('settingsUi.close')} onPress={onClose} />
      </View>
      <ScrollView contentContainerStyle={styles.editorContent} keyboardShouldPersistTaps="handled">
        {source ? <Label tone="dim">{tr('settingsPages.moveNeedsCredentials')}</Label> : null}
        {!source ? (
          <SegmentedControl
            label={tr('settingsPages.sourceType')}
            value={form.kind}
            options={CUSTOM_KINDS.map((item) => ({
              value: item.kind,
              label: 'labelKey' in item ? tr(item.labelKey) : item.label,
            }))}
            onChange={(kind) => patch({ kind })}
          />
        ) : null}
        {capability && availability ? (
          <CapabilityGate
            capability={capability}
            availability={availability}
            onOpenSettings={onOpenSettings}
          />
        ) : null}
        <Row>
          <Field
            label={tr('settingsPages.sourceId')}
            value={form.id}
            editable={!source}
            onChangeText={(id) => patch({ id })}
            placeholder="lab-catalog"
          />
          <Field
            label={tr('settingsPages.displayName')}
            value={form.name}
            onChangeText={(name) => patch({ name })}
          />
        </Row>

        {form.kind === 'http-template' ? (
          <>
            <Field
              label={tr('settingsPages.urlTemplate')}
              value={form.urlTemplate}
              onChangeText={(urlTemplate) => patch({ urlTemplate })}
              placeholder={URL_TEMPLATE_EXAMPLE}
            />
            <Row>
              <Field
                label={tr('settingsPages.fixedExtension')}
                value={form.fixedExtension}
                onChangeText={(fixedExtension) => patch({ fixedExtension })}
                placeholder=".mib"
              />
              <Field
                label={tr('settingsPages.moduleRegex')}
                value={form.modulePattern}
                onChangeText={(modulePattern) => patch({ modulePattern })}
              />
            </Row>
            <HttpAuthFields form={form} patch={patch} />
          </>
        ) : null}

        {form.kind === 'webdav' ? (
          <>
            <Field
              label={tr('settingsPages.webdavUrl')}
              value={form.baseUrl}
              onChangeText={(baseUrl) => patch({ baseUrl })}
              placeholder={WEBDAV_EXAMPLE}
              autoCapitalize="none"
              keyboardType="url"
            />
            <Field
              label={tr('settingsPages.remoteRoot')}
              value={form.root}
              onChangeText={(root) => patch({ root })}
              placeholder="/mibs/"
              autoCapitalize="none"
            />
            <Label tone="dim" size={11}>
              {tr('settingsPages.webdavNote')}
            </Label>
            <HttpAuthFields form={form} patch={patch} />
          </>
        ) : null}

        {form.kind === 'ftp' ? (
          <>
            <Row>
              <Field
                label={tr('settingsPages.host')}
                value={form.host}
                onChangeText={(host) => patch({ host })}
              />
              <Field
                label={tr('settingsPages.port')}
                keyboardType="number-pad"
                value={form.port}
                onChangeText={(port) => patch({ port })}
                placeholder={form.secure === 'ftps-explicit' ? '21' : '21'}
              />
            </Row>
            <View style={styles.editorChoices}>
              <SegmentedControl
                label={tr('settingsPages.transportSecurity')}
                value={form.secure}
                options={[
                  { value: 'none', label: 'FTP' },
                  {
                    value: 'ftps-explicit',
                    label: tr('settingsPages.explicitFtps'),
                    disabled: Platform.OS !== 'web',
                  },
                ]}
                onChange={(secure) => patch({ secure })}
              />
              <SettingToggle
                label={tr('settingsPages.anonymous')}
                hint=""
                value={form.anonymous}
                onChange={(anonymous) => patch({ anonymous })}
              />
            </View>
            {Platform.OS !== 'web' ? (
              <Label tone="error" size={10}>
                {tr('settingsPages.ftpsMobile')}
              </Label>
            ) : null}
            {!form.anonymous ? (
              <Row>
                <Field
                  label={tr('settingsPages.username')}
                  value={form.username}
                  onChangeText={(username) => patch({ username })}
                />
                <Field
                  label={tr('settingsPages.password')}
                  secureTextEntry
                  value={form.password}
                  onChangeText={(password) => patch({ password })}
                  placeholder={source && tr('settingsPages.keepExisting')}
                />
              </Row>
            ) : null}
            <Field
              label={tr('settingsPages.pathTemplate')}
              value={form.pathTemplate}
              onChangeText={(pathTemplate) => patch({ pathTemplate })}
              placeholder="/pub/mibs/@mib@"
            />
            <Field
              label={tr('settingsPages.fixedExtension')}
              value={form.fixedExtension}
              onChangeText={(fixedExtension) => patch({ fixedExtension })}
              placeholder=".mib"
            />
          </>
        ) : null}

        {form.kind === 'sftp' || form.kind === 'scp' ? (
          <>
            <Row>
              <Field
                label={tr('settingsPages.host')}
                value={form.host}
                onChangeText={(host) => patch({ host })}
              />
              <Field
                label={tr('settingsPages.port')}
                keyboardType="number-pad"
                value={form.port}
                onChangeText={(port) => patch({ port })}
                placeholder="22"
              />
            </Row>
            <Row>
              <Field
                label={tr('settingsPages.username')}
                value={form.username}
                onChangeText={(username) => patch({ username })}
                autoCapitalize="none"
              />
              <Field
                label={tr('settingsPages.remoteRoot')}
                value={form.root}
                onChangeText={(root) => patch({ root })}
                autoCapitalize="none"
                placeholder="/srv/mibs"
              />
            </Row>
            <SegmentedControl
              label={tr('settingsPages.credentialType')}
              value={form.credentialKind}
              options={[
                { value: 'password', label: tr('settingsPages.password') },
                { value: 'private-key', label: tr('settingsPages.privateKey') },
              ]}
              onChange={(credentialKind) =>
                patch(
                  credentialKind === 'password'
                    ? { credentialKind, privateKey: '' }
                    : { credentialKind, password: '' },
                )
              }
            />
            {form.credentialKind === 'password' ? (
              <Field
                label={tr('settingsPages.sshPassword')}
                secureTextEntry
                value={form.password}
                onChangeText={(password) => patch({ password, clearStoredCredential: false })}
                placeholder={form.storedCredential ? tr('settingsPages.storedKeep') : ''}
              />
            ) : (
              <Field
                label={tr('settingsPages.privateKeyWrite')}
                secureTextEntry
                multiline
                value={form.privateKey}
                onChangeText={(privateKey) => patch({ privateKey, clearStoredCredential: false })}
                placeholder={
                  form.storedCredential ? tr('settingsPages.storedKeep') : PRIVATE_KEY_EXAMPLE
                }
              />
            )}
            <Field
              label={tr('settingsPages.passphrase')}
              secureTextEntry
              value={form.passphrase}
              onChangeText={(passphrase) => patch({ passphrase })}
              placeholder={tr('settingsPages.keepExisting')}
            />
            {form.storedCredential ? (
              <Row style={styles.wrap}>
                <Pill
                  text={
                    form.clearStoredCredential
                      ? tr('settingsPages.credentialWillClear')
                      : tr('settingsPages.credentialStored')
                  }
                  color={form.clearStoredCredential ? t.warn : t.ok}
                />
                <Button
                  title={
                    form.clearStoredCredential
                      ? tr('settingsPages.keepCredential')
                      : tr('settingsPages.clearCredential')
                  }
                  small
                  variant="ghost"
                  onPress={() =>
                    patch({
                      clearStoredCredential: !form.clearStoredCredential,
                      password: '',
                      privateKey: '',
                      passphrase: '',
                    })
                  }
                />
              </Row>
            ) : null}
            {form.kind === 'scp' ? (
              <Field
                label={tr('settingsPages.scpTemplate')}
                value={form.pathTemplate}
                onChangeText={(pathTemplate) => patch({ pathTemplate })}
                placeholder="/srv/mibs/@mib@"
              />
            ) : null}
            <Field
              label={tr('settingsPages.hostFingerprint')}
              value={form.hostKeySha256}
              onChangeText={(hostKeySha256) => patch({ hostKeySha256 })}
              placeholder={tr('settingsPages.fingerprintPlaceholder')}
              autoCapitalize="none"
            />
            <SshHostKeyProbe
              kind={form.kind}
              host={form.host}
              port={form.port}
              username={form.username}
              onConfirm={(hostKeySha256) => patch({ hostKeySha256 })}
            />
          </>
        ) : null}

        {form.kind === 'json-catalog' ? (
          <>
            <Field
              label={tr('settingsPages.catalogUrl')}
              value={form.catalogUrl}
              onChangeText={(catalogUrl) => patch({ catalogUrl })}
            />
            <Field
              label={tr('settingsPages.urlJsonPath')}
              value={form.urlQuery}
              onChangeText={(urlQuery) => patch({ urlQuery })}
              placeholder="$.modules[*].url"
            />
            <Field
              label={tr('settingsPages.nameJsonPath')}
              value={form.nameQuery}
              onChangeText={(nameQuery) => patch({ nameQuery })}
              placeholder="$.modules[*].name"
            />
            <Field
              label={tr('settingsPages.indexRefresh')}
              keyboardType="number-pad"
              value={form.refreshDays}
              onChangeText={(refreshDays) => patch({ refreshDays })}
            />
            <HttpAuthFields form={form} patch={patch} />
            <CatalogDownloadHosts
              value={form.additionalHosts}
              onChange={(additionalHosts) => patch({ additionalHosts })}
              allowPrivate={form.allowPrivateNetwork}
              onAllowPrivateChange={(allowPrivateNetwork) => patch({ allowPrivateNetwork })}
              unapproved={catalogPreview?.result?.unapprovedHosts}
            />
            <Button
              title={
                previewing
                  ? tr('settingsPages.fetchingPreview')
                  : tr('settingsPages.previewMapping')
              }
              small
              variant="ghost"
              disabled={previewing || saving}
              onPress={() => void previewCatalog()}
            />
            <Label tone="dim" size={11}>
              {tr('settingsPages.previewLiveNote')}
            </Label>
            {catalogPreview?.error ? (
              <Label tone="error" size={11}>
                {catalogPreview.error}
              </Label>
            ) : null}
            {catalogPreview?.result ? (
              <Card>
                <SectionTitle>{tr('settingsPages.livePreview')}</SectionTitle>
                {catalogPreview.result.entries.slice(0, 20).map((entry) => (
                  <View key={`${entry.name}-${entry.url}`} style={{ gap: 2 }}>
                    <Mono size={11}>{entry.name}</Mono>
                    <Mono dim size={9} numberOfLines={1}>
                      {entry.url}
                    </Mono>
                  </View>
                ))}
                {!catalogPreview.result.entries.length ? (
                  <Label tone="dim" size={11}>
                    {tr('settingsPages.noMapped')}
                  </Label>
                ) : null}
                {catalogPreview.result.rawSnippet ? (
                  <View style={styles.rawSnippet}>
                    <Label tone="dim" size={10}>
                      {tr('settingsPages.rawSnippet')}
                    </Label>
                    <Mono dim size={9}>
                      {catalogPreview.result.rawSnippet}
                    </Mono>
                  </View>
                ) : null}
              </Card>
            ) : null}
          </>
        ) : null}

        {form.kind === 'github-tree' ? (
          <>
            <Row>
              <Field
                label={tr('settingsPages.owner')}
                value={form.owner}
                onChangeText={(owner) => patch({ owner })}
              />
              <Field
                label={tr('settingsPages.repository')}
                value={form.repo}
                onChangeText={(repo) => patch({ repo })}
              />
            </Row>
            <Row>
              <Field
                label={tr('settingsPages.branch')}
                value={form.branch}
                onChangeText={(branch) => patch({ branch })}
              />
              <Field
                label={tr('settingsPages.pathPrefix')}
                value={form.pathPrefix}
                onChangeText={(pathPrefix) => patch({ pathPrefix })}
              />
            </Row>
            <Field
              label={tr('settingsPages.githubToken')}
              secureTextEntry
              value={form.token}
              onChangeText={(token) => patch({ token, clearStoredToken: false })}
              placeholder={
                form.storedToken && !form.clearStoredToken
                  ? tr('settingsPages.storedKeep')
                  : tr('settingsPages.optionalToken')
              }
            />
            {form.storedToken ? (
              <Row style={styles.wrap}>
                <Pill
                  text={
                    form.clearStoredToken
                      ? tr('settingsPages.tokenWillClear')
                      : tr('settingsPages.tokenStored')
                  }
                  color={form.clearStoredToken ? t.warn : t.ok}
                />
                <Button
                  title={
                    form.clearStoredToken
                      ? tr('settingsPages.keepToken')
                      : tr('settingsPages.clearToken')
                  }
                  small
                  variant="ghost"
                  onPress={() => patch({ clearStoredToken: !form.clearStoredToken, token: '' })}
                />
              </Row>
            ) : null}
            <Field
              label={tr('settingsPages.treeRefresh')}
              keyboardType="number-pad"
              value={form.refreshDays}
              onChangeText={(refreshDays) => patch({ refreshDays })}
            />
          </>
        ) : null}

        {error ? <Label tone="error">{error}</Label> : null}
        {editorBlocked ? (
          <Label tone="error" size={11}>
            {resolverSourceCollectionStatusText(sourceState)}
          </Label>
        ) : null}
        {editorRecovery === 'retry-local' ? (
          <Row style={styles.wrap}>
            <Button
              title={tr('settingsPages.acknowledge')}
              small
              variant="ghost"
              onPress={() => sourceController.acknowledge()}
            />
            <Button
              title={tr('settingsPages.retryRejected')}
              small
              onPress={() => {
                sourceController.prepareRetry();
                if (failedOperation === 'delete') void remove(true);
                else void save(true);
              }}
            />
          </Row>
        ) : null}
        {editorRecovery === 'acknowledge-queued' ? (
          <Button
            title={tr('settingsPages.ackResume')}
            small
            variant="ghost"
            onPress={() => sourceController.acknowledge()}
          />
        ) : null}
        {editorRecovery === 'reconcile' ? (
          <Button
            title={tr('settingsPages.reconcileEngine')}
            small
            variant="ghost"
            onPress={() => void sourceController.reconcile().catch(() => undefined)}
          />
        ) : null}
        <Button
          title={saving ? tr('settingsPages.saving') : tr('settingsPages.saveSource')}
          disabled={saving || editorBlocked || unavailable}
          onPress={() => void save()}
        />
        {source && !source.builtIn && !confirmingDelete ? (
          <Button
            title={saving ? tr('settingsPages.working') : tr('settingsPages.deleteSource')}
            variant="danger"
            disabled={saving || editorBlocked}
            onPress={() => setConfirmingDelete(true)}
          />
        ) : null}
        {source && confirmingDelete ? (
          <View accessibilityLiveRegion="polite" style={styles.editorChoices}>
            <Label tone="warn">
              {tr('settingsPages.deleteSourceConfirm', { name: source.name })}
            </Label>
            <Row style={styles.wrap}>
              <Button
                title={saving ? tr('settingsPages.working') : tr('settingsPages.confirmDelete')}
                variant="danger"
                disabled={saving || editorBlocked}
                onPress={() => void remove()}
              />
              <Button
                title={tr('settingsPages.keepSource')}
                variant="ghost"
                disabled={saving}
                onPress={() => setConfirmingDelete(false)}
              />
            </Row>
          </View>
        ) : null}
        <View style={{ height: 28 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function HttpAuthFields({
  form,
  patch,
}: {
  form: FormState;
  patch: (next: Partial<FormState>) => void;
}) {
  const tr = useTranslate();
  const t = useTheme();
  return (
    <>
      <SegmentedControl
        label={tr('settingsPages.authentication')}
        value={form.authKind}
        options={[
          { value: 'none', label: tr('settingsPages.noAuth') },
          { value: 'basic', label: tr('settingsPages.basicAuth') },
        ]}
        onChange={(authKind) => patch({ authKind })}
      />
      {form.authKind === 'basic' ? (
        <Row>
          <Field
            label={tr('settingsPages.username')}
            value={form.username}
            onChangeText={(username) => patch({ username })}
          />
          <Field
            label={tr('settingsPages.password')}
            secureTextEntry
            value={form.password}
            onChangeText={(password) => patch({ password })}
            placeholder={tr('settingsPages.keepExisting')}
          />
        </Row>
      ) : null}
      <Field
        label={tr('settingsPages.publicHeaders')}
        multiline
        value={form.headers}
        onChangeText={(headers) => patch({ headers })}
        placeholder={PUBLIC_HEADERS_EXAMPLE}
      />
      <Field
        label={tr('settingsPages.secretHeaders')}
        multiline
        secureTextEntry
        value={form.secretHeaders}
        onChangeText={(secretHeaders) => patch({ secretHeaders, clearStoredSecretHeaders: false })}
        placeholder={
          form.storedSecretHeaders && !form.clearStoredSecretHeaders
            ? tr('settingsPages.headersStoredHint', {
                storedSecretHeaders: form.storedSecretHeaders,
              })
            : SECRET_HEADERS_EXAMPLE
        }
      />
      {form.storedSecretHeaders ? (
        <Row style={styles.wrap}>
          <Pill
            text={
              form.clearStoredSecretHeaders
                ? tr('settingsPages.headersWillClear')
                : tr('settingsPages.headersStored', {
                    storedSecretHeaders: form.storedSecretHeaders,
                  })
            }
            color={form.clearStoredSecretHeaders ? t.warn : t.ok}
          />
          <Button
            title={
              form.clearStoredSecretHeaders
                ? tr('settingsPages.keepHeaders')
                : tr('settingsPages.clearHeaders')
            }
            small
            variant="ghost"
            onPress={() =>
              patch({ clearStoredSecretHeaders: !form.clearStoredSecretHeaders, secretHeaders: '' })
            }
          />
        </Row>
      ) : null}
    </>
  );
}

export function sourceToForm(source?: SourceConfig): FormState {
  const shared = {
    id: source?.id ?? '',
    name: source?.name ?? '',
    kind: source?.kind === 'cache' || !source ? ('http-template' as const) : source.kind,
    urlTemplate: '',
    fixedExtension: '',
    modulePattern: '',
    authKind: 'none' as const,
    username: '',
    password: '',
    headers: '',
    secretHeaders: '',
    storedSecretHeaders: 0,
    clearStoredSecretHeaders: false,
    owner: '',
    repo: '',
    branch: 'main',
    pathPrefix: '',
    token: '',
    storedToken: false,
    clearStoredToken: false,
    refreshDays: '7',
    host: '',
    port: '',
    secure: 'none' as const,
    anonymous: true,
    pathTemplate: '',
    catalogUrl: '',
    urlQuery: '$.modules[*].url',
    nameQuery: '$.modules[*].name',
    baseUrl: '',
    root: '/',
    credentialKind: 'password' as const,
    privateKey: '',
    passphrase: '',
    storedCredential: false,
    clearStoredCredential: false,
    hostKeySha256: '',
    additionalHosts: '',
    allowPrivateNetwork: false,
  };
  if (!source || source.kind === 'cache') return shared;
  if (source.kind === 'http-template')
    return {
      ...shared,
      kind: source.kind,
      urlTemplate: source.urlTemplate,
      fixedExtension: source.fixedExtension ?? '',
      modulePattern: source.modulePattern ?? '',
      authKind: source.authKind,
      username: source.username ?? '',
      headers: jsonOrBlank(source.headers),
      storedSecretHeaders: Object.keys(source.secretHeaders ?? {}).length,
    };
  if (source.kind === 'github-tree')
    return {
      ...shared,
      kind: source.kind,
      owner: source.owner,
      repo: source.repo,
      branch: source.branch,
      pathPrefix: source.pathPrefix ?? '',
      refreshDays: String(source.refreshDays ?? 7),
      storedToken: Boolean(source.tokenRef),
    };
  if (source.kind === 'json-catalog')
    return {
      ...shared,
      kind: source.kind,
      catalogUrl: source.catalogUrl,
      urlQuery: source.urlQuery,
      nameQuery: source.nameQuery ?? '',
      additionalHosts: (source.additionalHosts ?? []).join(', '),
      allowPrivateNetwork: Boolean(source.allowPrivateNetwork),
      refreshDays: String(source.refreshDays ?? 7),
      authKind: source.authKind,
      username: source.username ?? '',
      headers: jsonOrBlank(source.headers),
      storedSecretHeaders: Object.keys(source.secretHeaders ?? {}).length,
    };
  if (source.kind === 'sftp' || source.kind === 'scp')
    return {
      ...shared,
      kind: source.kind,
      host: source.host,
      port: source.port ? String(source.port) : '',
      root: source.root,
      username: source.username,
      credentialKind: source.credentialKind,
      storedCredential: Boolean(source.credentialRef || source.credentialRequired),
      hostKeySha256: source.hostKeySha256,
      pathTemplate: source.kind === 'scp' ? source.pathTemplate : '',
    };
  if (source.kind === 'webdav')
    return {
      ...shared,
      kind: source.kind,
      baseUrl: source.baseUrl,
      root: source.root,
      authKind: source.auth.authKind,
      username: source.auth.username ?? '',
      headers: jsonOrBlank(source.auth.headers),
      storedSecretHeaders: Object.keys(source.auth.secretHeaders ?? {}).length,
      password: '',
    };
  return {
    ...shared,
    kind: source.kind,
    host: source.host,
    port: source.port ? String(source.port) : '',
    secure: source.secure,
    anonymous: source.anonymous,
    username: source.username ?? '',
    pathTemplate: source.pathTemplate,
    fixedExtension: source.fixedExtension ?? '',
  };
}

export function buildSourceDraft(form: FormState, source?: SourceConfig): ResolverSourceDraft {
  const id = slug(form.id || form.name);
  if (!id || !form.name.trim()) throw new Error(translateNow('settingsPages.errIdName'));
  const base = {
    id,
    name: form.name.trim(),
    enabled: source?.enabled ?? true,
    priority: source?.priority ?? 0,
    builtIn: false,
  };
  const secrets: ResolverSourceDraft['secrets'] = {};
  if (form.password) secrets.password = form.password;
  if (form.privateKey) secrets.privateKey = form.privateKey;
  if (form.passphrase) secrets.passphrase = form.passphrase;
  if (form.token) secrets.token = form.token;
  const secretHeaders = parseHeaders(form.secretHeaders);
  if (Object.keys(secretHeaders).length) secrets.headers = secretHeaders;
  const clearSecrets: NonNullable<ResolverSourceDraft['clearSecrets']> = [];
  if (form.clearStoredToken) clearSecrets.push('token');
  if (form.clearStoredCredential) clearSecrets.push('password');
  if (form.clearStoredSecretHeaders) clearSecrets.push('headers');
  let config: SourceConfig;
  if (form.kind === 'http-template') {
    if (!form.urlTemplate.includes('@mib@'))
      throw new Error(translateNow('settingsPages.errHttpTemplate'));
    config = {
      ...base,
      kind: form.kind,
      urlTemplate: form.urlTemplate.trim(),
      authKind: form.authKind,
      username: form.username.trim() || undefined,
      fixedExtension: form.fixedExtension.trim() || undefined,
      modulePattern: form.modulePattern.trim() || undefined,
      headers: parseHeaders(form.headers),
    };
  } else if (form.kind === 'ftp') {
    if (!form.host.trim() || !form.pathTemplate.includes('@mib@'))
      throw new Error(translateNow('settingsPages.errFtp'));
    if (Platform.OS !== 'web' && form.secure === 'ftps-explicit')
      throw new Error(translateNow('settingsPages.errFtpsMobile'));
    config = {
      ...base,
      kind: form.kind,
      host: form.host.trim(),
      port: numberOrUndefined(form.port),
      secure: form.secure,
      anonymous: form.anonymous,
      username: form.anonymous ? undefined : form.username.trim(),
      pathTemplate: form.pathTemplate.trim(),
      fixedExtension: form.fixedExtension.trim() || undefined,
    };
  } else if (form.kind === 'sftp' || form.kind === 'scp') {
    if (!form.host.trim() || !form.username.trim() || !form.root.trim())
      throw new Error(translateNow('settingsPages.errSsh'));
    if (!form.hostKeySha256.trim()) throw new Error(translateNow('settingsPages.errFingerprint'));
    if (form.kind === 'scp' && !form.pathTemplate.includes('@mib@'))
      throw new Error(translateNow('settingsPages.errScp'));
    const sshBase = {
      ...base,
      host: form.host.trim(),
      port: numberOrUndefined(form.port),
      root: form.root.trim(),
      username: form.username.trim(),
      credentialKind: form.credentialKind,
      hostKeySha256: form.hostKeySha256.trim().replace(/^sha256:/i, ''),
    };
    config =
      form.kind === 'sftp'
        ? { ...sshBase, kind: 'sftp' }
        : { ...sshBase, kind: 'scp', pathTemplate: form.pathTemplate.trim() };
  } else if (form.kind === 'json-catalog') {
    if (!form.catalogUrl.trim() || !form.urlQuery.trim())
      throw new Error(translateNow('settingsPages.errCatalog'));
    config = {
      ...base,
      kind: form.kind,
      catalogUrl: form.catalogUrl.trim(),
      urlQuery: form.urlQuery.trim(),
      nameQuery: form.nameQuery.trim() || undefined,
      additionalHosts: parseHostList(form.additionalHosts),
      allowPrivateNetwork: form.allowPrivateNetwork,
      refreshDays: numberOrUndefined(form.refreshDays),
      authKind: form.authKind,
      username: form.username.trim() || undefined,
      headers: parseHeaders(form.headers),
    };
  } else if (form.kind === 'webdav') {
    if (!form.baseUrl.trim() || !form.root.trim())
      throw new Error(translateNow('settingsPages.errWebdav'));
    if (!/^https?:\/\//i.test(form.baseUrl.trim()))
      throw new Error(translateNow('settingsPages.errWebdavScheme'));
    config = {
      ...base,
      kind: form.kind,
      baseUrl: form.baseUrl.trim(),
      root: form.root.trim(),
      auth: {
        authKind: form.authKind,
        username: form.username.trim() || undefined,
        headers: parseHeaders(form.headers),
      },
    };
  } else {
    if (!form.owner.trim() || !form.repo.trim() || !form.branch.trim())
      throw new Error(translateNow('settingsPages.errGithub'));
    config = {
      ...base,
      kind: form.kind,
      owner: form.owner.trim(),
      repo: form.repo.trim(),
      branch: form.branch.trim(),
      pathPrefix: form.pathPrefix.trim() || undefined,
      refreshDays: numberOrUndefined(form.refreshDays),
    };
  }
  return {
    config,
    ...(Object.keys(secrets).length ? { secrets } : {}),
    ...(clearSecrets.length ? { clearSecrets } : {}),
  };
}

export function parseHeaders(value: string): Record<string, string> {
  if (!value.trim()) return {};
  const parsed = JSON.parse(value) as unknown;
  if (
    !parsed ||
    Array.isArray(parsed) ||
    typeof parsed !== 'object' ||
    Object.values(parsed).some((item) => typeof item !== 'string')
  )
    throw new Error(translateNow('settingsPages.errHeaders'));
  return parsed as Record<string, string>;
}

export function jsonOrBlank(value?: Record<string, string>): string {
  return value && Object.keys(value).length ? JSON.stringify(value, null, 2) : '';
}
export function numberOrUndefined(value: string): number | undefined {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.trunc(number) : undefined;
}
export function slug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
export function formatBytes(bytes: number): string {
  return bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1)} KiB`
      : `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
}
export function sourceLocation(source: SourceConfig): string {
  if (source.kind === 'cache') return translateNow('settingsPages.privateCache');
  if (source.kind === 'http-template') return source.urlTemplate;
  if (source.kind === 'github-tree')
    return `github.com/${source.owner}/${source.repo}/${source.branch}/${source.pathPrefix ?? ''}`;
  if (source.kind === 'json-catalog') return `${source.catalogUrl} · ${source.urlQuery}`;
  if (source.kind === 'webdav') return `${source.baseUrl}${source.root}`;
  if (source.kind === 'sftp') return `sftp://${source.host}${source.root}`;
  if (source.kind === 'scp') return `scp://${source.host}${source.pathTemplate}`;
  return `${source.secure === 'ftps-explicit' ? 'ftps' : 'ftp'}://${source.host}${source.pathTemplate}`;
}

export const styles = StyleSheet.create({
  editorChoices: { gap: 8 },
  workspace: { flex: 1, flexShrink: 1, minWidth: 0, minHeight: 0 },
  settingsBody: { flex: 1, flexShrink: 1, minWidth: 0, minHeight: 0 },
  desktopSettingsBody: { flexDirection: 'row' },
  settingsStrip: { flexGrow: 0, borderBottomWidth: 1 },
  settingsStripContent: { paddingHorizontal: 10, paddingVertical: 7, gap: 6 },
  settingsIndex: {
    width: 176,
    borderEndWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 16,
    gap: 7,
  },
  settingsIndexItem: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 9 },
  settingsIndexItemCompact: { paddingVertical: 7, minWidth: 130 },
  screen: { flex: 1 },
  content: { padding: 12, gap: 12 },
  patternColorRow: { alignItems: 'center' },
  patternColorPreview: { width: 40, height: 40, borderRadius: 6, borderWidth: 1 },
  desktopContent: {
    width: '100%',
    maxWidth: 980,
    alignSelf: 'center',
    padding: 18,
    paddingBottom: 38,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 5,
  },
  heroCopy: { flex: 1, minWidth: 0 },
  heroTitle: { fontSize: 21, fontWeight: '900', letterSpacing: -0.4 },
  sectionGroup: { gap: 24 },
  mibWorkspaceSettings: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, gap: 8 },
  capabilityList: { gap: 8 },
  trailing: { alignItems: 'flex-end' },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  sectionHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    minWidth: 0,
  },
  sectionHeadCopy: { flex: 1, minWidth: 180, flexShrink: 1 },
  wrap: { flexWrap: 'wrap' },
  themeInstallList: { gap: 7 },
  themeInstallRow: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  themeInstallCopy: { flex: 1, minWidth: 180, gap: 2 },
  themeCatalog: { gap: 8 },
  themeCatalogRow: {
    minHeight: 64,
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  sourcesCard: { paddingTop: 8 },
  sourceRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    overflow: 'hidden',
  },
  sourceOrder: { flexDirection: 'row', alignItems: 'center', minWidth: 44 },
  dragHandle: { paddingHorizontal: 5, paddingVertical: 2 },
  reorderButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  sourceCopy: { flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0 },
  sourceActions: { flexDirection: 'row', gap: 5, marginStart: 30 },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rawSnippet: {
    maxHeight: 180,
    padding: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(127,127,127,0.08)',
  },
  licenseList: { maxHeight: 360 },
  licenseRow: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 5,
    paddingHorizontal: 4,
    gap: 1,
  },
  editorRoot: { flex: 1 },
  editorHead: {
    paddingTop: Platform.OS === 'ios' ? 52 : 16,
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  editorTitle: { fontSize: 19, fontWeight: '900' },
  editorContent: { padding: 14, gap: 11 },
});
