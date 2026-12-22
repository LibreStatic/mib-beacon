import { useMemo, useState, useSyncExternalStore } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  a11yState,
  Button,
  Card,
  Field,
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
} from '@mibbeacon/ui';
import type {
  ResolverSourceDraft,
  SourceConfig,
  SourceKind,
  CiscoSnapshotCollectorSection,
} from '@mibbeacon/core/client';
import { SshHostKeyProbe } from '../../components/SshHostKeyProbe';
import { CatalogDownloadHosts } from '../../components/CatalogDownloadHosts';
import { parseHostList } from '../../resolver-hosts';
import { type CapabilityKey } from '../../capabilities';
import type { SupportedLocale } from '../../i18n/types';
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

export const CUSTOM_KINDS: { kind: Exclude<SourceKind, 'cache'>; label: string }[] = [
  { kind: 'http-template', label: 'HTTP template' },
  { kind: 'ftp', label: 'FTP / FTPS' },
  { kind: 'json-catalog', label: 'JSON catalog' },
  { kind: 'github-tree', label: 'GitHub tree' },
  { kind: 'webdav', label: 'WebDAV' },
  { kind: 'sftp', label: 'SFTP' },
  { kind: 'scp', label: 'SCP' },
];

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

export const LOCALE_OPTIONS: { value: SupportedLocale | 'system'; label: string }[] = [
  { value: 'system', label: 'System default' },
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
  { value: 'pt', label: 'Português' },
  { value: 'fr', label: 'Français' },
  { value: 'ar', label: 'العربية' },
];

export const CISCO_SNAPSHOT_SECTIONS: { value: CiscoSnapshotCollectorSection; label: string }[] = [
  { value: 'inventory', label: 'Inventory' },
  { value: 'sensors', label: 'Sensors' },
  { value: 'cpu', label: 'CPU' },
  { value: 'memory', label: 'Memory' },
  { value: 'software', label: 'Software' },
  { value: 'neighbors', label: 'Neighbors' },
  { value: 'stack', label: 'Stack' },
];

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
  const t = useTheme();
  return (
    <View style={styles.settingRow}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontSize: 13, fontWeight: '700' }}>{label}</Text>
        <Text style={{ color: t.textDim, fontSize: 11, lineHeight: 16 }}>{hint}</Text>
      </View>
      <ThemedSwitch
        accessibilityLabel={label}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
      />
    </View>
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
    <View style={[styles.sourceRow, { borderTopColor: t.border }]}>
      <View style={styles.sourceOrder}>
        {fixedCache ? (
          <Text style={{ color: t.ok, fontSize: 15 }}>●</Text>
        ) : (
          <>
            <View
              {...dragResponder.panHandlers}
              accessible
              accessibilityLabel={`Drag ${source.name} to change source priority`}
              accessibilityHint="Drag vertically; keyboard and screen-reader users can use the arrow buttons"
              style={styles.dragHandle}
            >
              <Text style={{ color: t.textDim, fontSize: 14 }}>↕</Text>
            </View>
            <Pressable
              disabled={first || blocked}
              accessibilityRole="button"
              accessibilityLabel={`Move ${source.name} earlier`}
              {...a11yState({ disabled: first || blocked })}
              onPress={() =>
                void moveResolverSource(engine, source.id, -1, ownsEngine).catch(() => undefined)
              }
              style={styles.reorderButton}
            >
              <Text style={{ color: first ? t.border : t.accent, fontSize: 18 }}>↑</Text>
            </Pressable>
            <Pressable
              disabled={last || blocked}
              accessibilityRole="button"
              accessibilityLabel={`Move ${source.name} later`}
              {...a11yState({ disabled: last || blocked })}
              onPress={() =>
                void moveResolverSource(engine, source.id, 1, ownsEngine).catch(() => undefined)
              }
              style={styles.reorderButton}
            >
              <Text style={{ color: last ? t.border : t.accent, fontSize: 18 }}>↓</Text>
            </Pressable>
          </>
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Row style={styles.wrap}>
          <Text style={{ color: t.text, fontSize: 13, fontWeight: '800' }}>{source.name}</Text>
          <Pill text={source.kind} />
          {source.builtIn ? <Pill text="built-in" color={t.kind.module} /> : null}
          {sourceMutationStatus ? (
            <Pill
              text={sourceMutationStatus.toUpperCase()}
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
              ? `Last used ${new Date(source.stats.lastUsedAt).toLocaleString()}`
              : 'Never used'}
            {' · '}
            {source.stats.lastResult ?? 'No result'}
            {' · '}
            {source.stats.cacheHits} cache hits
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
                ? `Found at ${test.location ?? source.name}`
                : `${test.stage ? `${test.stage}${test.httpStatus ? ` · HTTP ${test.httpStatus}` : ''}: ` : ''}${test.message ?? test.state}`}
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
        <Pill text="ALWAYS FIRST" color={t.ok} />
      ) : (
        <ThemedSwitch
          accessibilityLabel={`Enable ${source.name}`}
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
            title={testing ? 'Testing…' : 'Test'}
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
          <Button title="Edit" small variant="ghost" disabled={blocked} onPress={onEdit} />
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

export function SourceEditor({
  source,
  visible,
  onClose,
}: {
  source?: SourceConfig;
  visible: boolean;
  onClose: () => void;
}) {
  const slideAnimation = useModalAnimation('slide');
  return (
    <Modal visible={visible} animationType={slideAnimation} onRequestClose={onClose}>
      {visible ? (
        <SourceEditorBody key={source?.id ?? 'new'} source={source} onClose={onClose} />
      ) : null}
    </Modal>
  );
}

export function SourceEditorBody({
  source,
  onClose,
}: {
  source?: SourceConfig;
  onClose: () => void;
}) {
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  const sourceController = resolverSourceController(engine, ownsEngine, false);
  const sourceState = useSyncExternalStore(
    (listener) => sourceController.subscribe(listener),
    () => sourceController.snapshot(),
    () => sourceController.snapshot(),
  );
  const editorBlocked = ['error-reverted', 'uncertain', 'conflict'].includes(sourceState.phase);
  const [form, setForm] = useState<FormState>(() => sourceToForm(source));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [failedOperation, setFailedOperation] = useState<'save' | 'delete'>('save');
  const [localCommand, setLocalCommand] = useState<string | null>(null);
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
        throw new Error('Preview is available for JSON catalogs only.');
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
      style={[styles.editorRoot, { backgroundColor: t.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.editorHead, { borderBottomColor: t.border }]}>
        <View>
          <SectionTitle>{source ? 'Edit custom source' : 'New custom source'}</SectionTitle>
          <Text style={[styles.editorTitle, { color: t.text }]}>
            {source?.name ?? 'Connect a catalog'}
          </Text>
        </View>
        <Button title="Close" small variant="ghost" onPress={onClose} />
      </View>
      <ScrollView contentContainerStyle={styles.editorContent} keyboardShouldPersistTaps="handled">
        {!source ? (
          <SegmentedControl
            label="Source type"
            value={form.kind}
            options={CUSTOM_KINDS.map((item) => ({ value: item.kind, label: item.label }))}
            onChange={(kind) => patch({ kind })}
          />
        ) : null}
        <Row>
          <Field
            label="Source ID"
            value={form.id}
            editable={!source}
            onChangeText={(id) => patch({ id })}
            placeholder="lab-catalog"
          />
          <Field label="Display name" value={form.name} onChangeText={(name) => patch({ name })} />
        </Row>

        {form.kind === 'http-template' ? (
          <>
            <Field
              label="URL template"
              value={form.urlTemplate}
              onChangeText={(urlTemplate) => patch({ urlTemplate })}
              placeholder="https://example/mibs/@mib@"
            />
            <Row>
              <Field
                label="Fixed extension"
                value={form.fixedExtension}
                onChangeText={(fixedExtension) => patch({ fixedExtension })}
                placeholder=".mib"
              />
              <Field
                label="Module regex (optional)"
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
              label="WebDAV base URL"
              value={form.baseUrl}
              onChangeText={(baseUrl) => patch({ baseUrl })}
              placeholder="https://dav.example/"
              autoCapitalize="none"
              keyboardType="url"
            />
            <Field
              label="Remote root"
              value={form.root}
              onChangeText={(root) => patch({ root })}
              placeholder="/mibs/"
              autoCapitalize="none"
            />
            <Label tone="dim" size={11}>
              WebDAV browsing is bounded to one directory level; paths stay inside this root and
              never execute remote content.
            </Label>
            <HttpAuthFields form={form} patch={patch} />
          </>
        ) : null}

        {form.kind === 'ftp' ? (
          <>
            <Row>
              <Field label="Host" value={form.host} onChangeText={(host) => patch({ host })} />
              <Field
                label="Port"
                keyboardType="number-pad"
                value={form.port}
                onChangeText={(port) => patch({ port })}
                placeholder={form.secure === 'ftps-explicit' ? '21' : '21'}
              />
            </Row>
            <View style={styles.editorChoices}>
              <SegmentedControl
                label="Transport security"
                value={form.secure}
                options={[
                  { value: 'none', label: 'FTP' },
                  {
                    value: 'ftps-explicit',
                    label: 'Explicit FTPS',
                    disabled: Platform.OS !== 'web',
                  },
                ]}
                onChange={(secure) => patch({ secure })}
              />
              <SettingToggle
                label="Anonymous"
                hint=""
                value={form.anonymous}
                onChange={(anonymous) => patch({ anonymous })}
              />
            </View>
            {Platform.OS !== 'web' ? (
              <Label tone="error" size={10}>
                Explicit FTPS is unavailable on mobile because certificate and hostname verification
                is not supported. Use FTP or configure this source on a Node/Electron engine host.
              </Label>
            ) : null}
            {!form.anonymous ? (
              <Row>
                <Field
                  label="Username"
                  value={form.username}
                  onChangeText={(username) => patch({ username })}
                />
                <Field
                  label="Password"
                  secureTextEntry
                  value={form.password}
                  onChangeText={(password) => patch({ password })}
                  placeholder={source && 'Leave blank to keep existing'}
                />
              </Row>
            ) : null}
            <Field
              label="Path template"
              value={form.pathTemplate}
              onChangeText={(pathTemplate) => patch({ pathTemplate })}
              placeholder="/pub/mibs/@mib@"
            />
            <Field
              label="Fixed extension"
              value={form.fixedExtension}
              onChangeText={(fixedExtension) => patch({ fixedExtension })}
              placeholder=".mib"
            />
          </>
        ) : null}

        {form.kind === 'sftp' || form.kind === 'scp' ? (
          <>
            <Row>
              <Field label="Host" value={form.host} onChangeText={(host) => patch({ host })} />
              <Field
                label="Port"
                keyboardType="number-pad"
                value={form.port}
                onChangeText={(port) => patch({ port })}
                placeholder="22"
              />
            </Row>
            <Row>
              <Field
                label="Username"
                value={form.username}
                onChangeText={(username) => patch({ username })}
                autoCapitalize="none"
              />
              <Field
                label="Remote root"
                value={form.root}
                onChangeText={(root) => patch({ root })}
                autoCapitalize="none"
                placeholder="/srv/mibs"
              />
            </Row>
            <SegmentedControl
              label="Credential type"
              value={form.credentialKind}
              options={[
                { value: 'password', label: 'Password' },
                { value: 'private-key', label: 'Private key' },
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
                label="SSH password (write-only)"
                secureTextEntry
                value={form.password}
                onChangeText={(password) => patch({ password, clearStoredCredential: false })}
                placeholder={form.storedCredential ? 'Stored securely · leave blank to keep' : ''}
              />
            ) : (
              <Field
                label="Private key (write-only)"
                secureTextEntry
                multiline
                value={form.privateKey}
                onChangeText={(privateKey) => patch({ privateKey, clearStoredCredential: false })}
                placeholder={
                  form.storedCredential
                    ? 'Stored securely · leave blank to keep'
                    : '-----BEGIN OPENSSH PRIVATE KEY-----'
                }
              />
            )}
            <Field
              label="Passphrase (write-only, optional)"
              secureTextEntry
              value={form.passphrase}
              onChangeText={(passphrase) => patch({ passphrase })}
              placeholder="Leave blank to keep existing"
            />
            {form.storedCredential ? (
              <Row style={styles.wrap}>
                <Pill
                  text={
                    form.clearStoredCredential ? 'CREDENTIAL WILL BE CLEARED' : 'CREDENTIAL STORED'
                  }
                  color={form.clearStoredCredential ? t.warn : t.ok}
                />
                <Button
                  title={
                    form.clearStoredCredential
                      ? 'Keep stored credential'
                      : 'Clear stored credential'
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
                label="SCP path template"
                value={form.pathTemplate}
                onChangeText={(pathTemplate) => patch({ pathTemplate })}
                placeholder="/srv/mibs/@mib@"
              />
            ) : null}
            <Field
              label="Pinned host-key SHA-256 fingerprint"
              value={form.hostKeySha256}
              onChangeText={(hostKeySha256) => patch({ hostKeySha256 })}
              placeholder="base64 fingerprint, without sha256:"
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
              label="Catalog URL"
              value={form.catalogUrl}
              onChangeText={(catalogUrl) => patch({ catalogUrl })}
            />
            <Field
              label="URL JSONPath"
              value={form.urlQuery}
              onChangeText={(urlQuery) => patch({ urlQuery })}
              placeholder="$.modules[*].url"
            />
            <Field
              label="Name JSONPath (optional)"
              value={form.nameQuery}
              onChangeText={(nameQuery) => patch({ nameQuery })}
              placeholder="$.modules[*].name"
            />
            <Field
              label="Index refresh days"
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
              title={previewing ? 'Fetching preview…' : 'Preview catalog mapping'}
              small
              variant="ghost"
              disabled={previewing || saving}
              onPress={() => void previewCatalog()}
            />
            <Label tone="dim" size={11}>
              Preview uses the live catalog endpoint without saving this source.
            </Label>
            {catalogPreview?.error ? (
              <Label tone="error" size={11}>
                {catalogPreview.error}
              </Label>
            ) : null}
            {catalogPreview?.result ? (
              <Card>
                <SectionTitle>Live catalog preview</SectionTitle>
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
                    The catalog returned no mapped entries.
                  </Label>
                ) : null}
                {catalogPreview.result.rawSnippet ? (
                  <View style={styles.rawSnippet}>
                    <Label tone="dim" size={10}>
                      RAW JSON SNIPPET (FIRST 4 KIB)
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
              <Field label="Owner" value={form.owner} onChangeText={(owner) => patch({ owner })} />
              <Field
                label="Repository"
                value={form.repo}
                onChangeText={(repo) => patch({ repo })}
              />
            </Row>
            <Row>
              <Field
                label="Branch"
                value={form.branch}
                onChangeText={(branch) => patch({ branch })}
              />
              <Field
                label="Path prefix"
                value={form.pathPrefix}
                onChangeText={(pathPrefix) => patch({ pathPrefix })}
              />
            </Row>
            <Field
              label="GitHub token (optional)"
              secureTextEntry
              value={form.token}
              onChangeText={(token) => patch({ token, clearStoredToken: false })}
              placeholder={
                form.storedToken && !form.clearStoredToken
                  ? 'Stored securely · leave blank to keep'
                  : 'Optional token'
              }
            />
            {form.storedToken ? (
              <Row style={styles.wrap}>
                <Pill
                  text={form.clearStoredToken ? 'TOKEN WILL BE CLEARED' : 'TOKEN STORED'}
                  color={form.clearStoredToken ? t.warn : t.ok}
                />
                <Button
                  title={form.clearStoredToken ? 'Keep stored token' : 'Clear stored token'}
                  small
                  variant="ghost"
                  onPress={() => patch({ clearStoredToken: !form.clearStoredToken, token: '' })}
                />
              </Row>
            ) : null}
            <Field
              label="Tree refresh days"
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
              title="Acknowledge"
              small
              variant="ghost"
              onPress={() => sourceController.acknowledge()}
            />
            <Button
              title="Retry rejected change"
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
            title="Acknowledge and resume queued save"
            small
            variant="ghost"
            onPress={() => sourceController.acknowledge()}
          />
        ) : null}
        {editorRecovery === 'reconcile' ? (
          <Button
            title="Reconcile with engine"
            small
            variant="ghost"
            onPress={() => void sourceController.reconcile().catch(() => undefined)}
          />
        ) : null}
        <Button
          title={saving ? 'Saving…' : 'Save source'}
          disabled={saving || editorBlocked}
          onPress={() => void save()}
        />
        {source && !source.builtIn ? (
          <Button
            title={saving ? 'Working…' : 'Delete source'}
            variant="danger"
            disabled={saving || editorBlocked}
            onPress={() => void remove()}
          />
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
  const t = useTheme();
  return (
    <>
      <SegmentedControl
        label="Authentication"
        value={form.authKind}
        options={[
          { value: 'none', label: 'No authentication' },
          { value: 'basic', label: 'Basic authentication' },
        ]}
        onChange={(authKind) => patch({ authKind })}
      />
      {form.authKind === 'basic' ? (
        <Row>
          <Field
            label="Username"
            value={form.username}
            onChangeText={(username) => patch({ username })}
          />
          <Field
            label="Password"
            secureTextEntry
            value={form.password}
            onChangeText={(password) => patch({ password })}
            placeholder="Leave blank to keep existing"
          />
        </Row>
      ) : null}
      <Field
        label="Public headers (JSON)"
        multiline
        value={form.headers}
        onChangeText={(headers) => patch({ headers })}
        placeholder={'{"Accept":"text/plain"}'}
      />
      <Field
        label="Secret headers (JSON)"
        multiline
        secureTextEntry
        value={form.secretHeaders}
        onChangeText={(secretHeaders) => patch({ secretHeaders, clearStoredSecretHeaders: false })}
        placeholder={
          form.storedSecretHeaders && !form.clearStoredSecretHeaders
            ? `${form.storedSecretHeaders} secret header(s) stored · enter JSON to replace`
            : '{"Authorization":"Bearer …"}'
        }
      />
      {form.storedSecretHeaders ? (
        <Row style={styles.wrap}>
          <Pill
            text={
              form.clearStoredSecretHeaders
                ? 'HEADERS WILL BE CLEARED'
                : `${form.storedSecretHeaders} SECRET HEADER(S) STORED`
            }
            color={form.clearStoredSecretHeaders ? t.warn : t.ok}
          />
          <Button
            title={form.clearStoredSecretHeaders ? 'Keep stored headers' : 'Clear stored headers'}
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
  if (!id || !form.name.trim()) throw new Error('Source ID and name are required.');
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
      throw new Error('HTTP URL template must contain @mib@.');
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
      throw new Error('FTP host and a path containing @mib@ are required.');
    if (Platform.OS !== 'web' && form.secure === 'ftps-explicit')
      throw new Error(
        'Explicit FTPS is unavailable on mobile because certificate and hostname verification is not supported.',
      );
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
      throw new Error('SSH host, username, and root are required.');
    if (!form.hostKeySha256.trim())
      throw new Error('Confirm the observed SSH host-key SHA-256 fingerprint before saving.');
    if (form.kind === 'scp' && !form.pathTemplate.includes('@mib@'))
      throw new Error('SCP path template must contain @mib@.');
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
      throw new Error('Catalog URL and URL JSONPath are required.');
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
      throw new Error('WebDAV base URL and remote root are required.');
    if (!/^https?:\/\//i.test(form.baseUrl.trim()))
      throw new Error('WebDAV base URL must use HTTP or HTTPS.');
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
      throw new Error('GitHub owner, repository, and branch are required.');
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
    throw new Error('Headers must be a JSON object with string values.');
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
  if (source.kind === 'cache') return 'Private content-addressed engine cache';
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
  workspace: { flex: 1, minWidth: 0, minHeight: 0 },
  settingsBody: { flex: 1, minWidth: 0, minHeight: 0 },
  desktopSettingsBody: { flexDirection: 'row' },
  settingsStrip: { flexGrow: 0, borderBottomWidth: 1 },
  settingsStripContent: { paddingHorizontal: 10, paddingVertical: 7, gap: 6 },
  settingsIndex: {
    width: 176,
    borderRightWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 16,
    gap: 7,
  },
  settingsIndexItem: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 9 },
  settingsIndexItemCompact: { paddingVertical: 7, minWidth: 130 },
  screen: { flex: 1 },
  content: { padding: 12, gap: 12 },
  patternColorRow: { alignItems: 'center' },
  patternColorPreview: { width: 32, height: 32, borderRadius: 16, borderWidth: 1 },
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
  sectionGroup: { gap: 12 },
  mibWorkspaceSettings: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, gap: 8 },
  capabilityList: { gap: 8 },
  capabilityRow: { gap: 4 },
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
  sourceOrder: { width: 44, alignItems: 'center' },
  dragHandle: { paddingHorizontal: 5, paddingVertical: 2 },
  reorderButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  sourceActions: { flexDirection: 'row', gap: 5, marginLeft: 30 },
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
  licenseRow: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 5, gap: 1 },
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
