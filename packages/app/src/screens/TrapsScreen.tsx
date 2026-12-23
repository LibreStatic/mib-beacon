import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import {
  View,
  Pressable,
  FlatList,
  StyleSheet,
  ScrollView,
  TextInput,
  type LayoutChangeEvent,
} from 'react-native';
import {
  a11yState,
  Button,
  Card,
  Chip,
  directionalGlyph,
  EmptyState,
  Field,
  Label,
  Mono,
  Pill,
  SegmentedControl,
  Row,
  SectionTitle,
  Text,
  useTheme,
} from '@mibbeacon/ui';
import type {
  AuthProtocol,
  AutomationAction,
  EngineInfo,
  PrivProtocol,
  SecurityLevel,
  TrapRecord,
  TrapQuery,
  TrapRule,
} from '@mibbeacon/core/client';
import { useEngine, useEngineOwnership } from '../engine-context';
import { clearTrapCapture } from '../engine-manual-actions';
import { useAppStore, type NotificationHistoryItem } from '../store';
import {
  markTrapRead,
  deleteTrap,
  refreshTrapRecords,
  loadMoreTrapRecords,
  queryAllTraps,
  repeatNotification,
  toggleReceiver,
} from '../actions';
import { OidLookupPanel } from '../components/OidLookupPanel';
import { TrapComposerDialog } from '../components/TrapComposerDialog';
import { ContainerAwareSplitWorkspace } from '../components/SplitWorkspace';
import { WorkspaceHeader } from '../components/WorkspaceHeader';
import { useResponsiveLayout } from '../responsive-context';
import { TRAP_SPLIT_MINIMUMS } from '../responsive-layout';
import type { Translate } from '../i18n/context';
import { serializeTraps, trapToNotificationPayload } from '../trap-export';
import { SwipeActionRow } from '../components/SwipeActionRow';
import {
  trapCollectionStatusText,
  trapPersistentCollectionsController,
  type TrapPersistentCollectionsController,
  type TrapPersistentCollectionsSnapshot,
} from '../trap-persistent-collections';
import { buildTrapV3UserDraft, type TrapCredentialIntent } from '../trap-v3-user-draft';
import {
  useRegisteredActionDispatcher,
  useRegisteredCatalogActions,
} from '../action-registry-react';
import { keyboardAction, type CatalogKeyboardActionId } from '../keyboard-action-catalog';
import { useTranslate } from '../i18n/context';
import { ChoiceField, protocolOptions, ToggleField } from '../components/query/ChoiceField';
import { AutomationActionEditor } from '../components/AutomationActionEditor';
import { actionDefaults, hasActionErrors } from '../automation/action-draft';
import { shareText } from '../share-text';
import { useAutomationSurface } from '../components/AutomationSurface';
import { useAutomationUiCommands } from '../automation-ui-commands';
import { trapRuleActions, trapRulePatchMatchesDraft } from '../trap-rule-actions';
import { AUTH_PROTOCOLS, PRIV_PROTOCOLS, SECURITY_LEVELS } from '../snmp-protocols';

const LEVELS = SECURITY_LEVELS;
const AUTHS = AUTH_PROTOCOLS;
const PRIVS = PRIV_PROTOCOLS;
const SEVERITIES = ['info', 'warning', 'critical'] as const;
/** List panes at least this wide show the traps as a table with columns. */
const TABLE_MIN_WIDTH = 480;
/** Narrower tables drop the varbind count so the trap name stays readable. */
const VARBIND_COUNT_MIN_WIDTH = 620;
/** Inspector panes at least this wide show varbinds as a table. */
const VARBIND_TABLE_MIN_WIDTH = 500;

type TrapSection = 'inbox' | 'rules' | 'users';

function newActionId(): string {
  const random = globalThis.crypto?.randomUUID?.();
  return `automation-${random ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`;
}

const defaultRuleActions = (): AutomationAction[] => [actionDefaults('notify', newActionId())];

function versionLabel(version: number): string {
  return version === 0 ? 'v1' : version === 1 ? 'v2c' : version === 3 ? 'v3' : 'raw';
}

function severityColor(rec: TrapRecord, theme: ReturnType<typeof useTheme>): string {
  return rec.color ?? theme.semantic.severity[rec.severity ?? 'info'];
}

export function TrapsScreen({ info }: { info: EngineInfo | null }) {
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  const { supportsSplitView } = useResponsiveLayout();
  const mode = useAppStore((s) => s.trapMode);
  const receiver = useAppStore((s) => s.receiver);
  const records = useAppStore((s) => s.records);
  const translate = useTranslate();
  const [section, setSection] = useState<TrapSection>('inbox');
  const showSection = useCallback((next: TrapSection) => {
    useAppStore.getState().setTrapMode('receive');
    setSection(next);
  }, []);
  // A palette request for a rule editor shows the rules; their section consumes it.
  const ruleEditorRequested = useAutomationUiCommands((state) => state.editor?.target === 'rule');
  useEffect(() => {
    if (ruleEditorRequested) showSection('rules');
  }, [ruleEditorRequested, showSection]);
  const [actionRequest, setActionRequest] = useState<{
    id: CatalogKeyboardActionId;
    sequence: number;
  } | null>(null);
  const controller = useMemo(
    () => trapPersistentCollectionsController(engine, ownsEngine),
    [engine, ownsEngine],
  );
  const collection = useSyncExternalStore(
    (listener) => controller.subscribe(listener),
    () => controller.snapshot(),
    () => controller.snapshot(),
  );
  useEffect(() => {
    controller.activate();
    void controller.load().catch(() => undefined);
  }, [controller]);
  const requestAction = useCallback((id: CatalogKeyboardActionId) => {
    setActionRequest((current) => ({ id, sequence: (current?.sequence ?? 0) + 1 }));
  }, []);
  const consumeActionRequest = useCallback((sequence: number) => {
    setActionRequest((current) => (current?.sequence === sequence ? null : current));
  }, []);
  const reportActionError = useCallback(
    (message: string) => useAppStore.getState().pushToast({ tone: 'error', message }),
    [],
  );
  const dispatchAction = useRegisteredActionDispatcher(reportActionError);
  const hasRecords = records.length > 0;
  const trapActions = useMemo(
    () => [
      keyboardAction(
        'traps:toggle-receiver',
        receiver.running ? translate('trapsUi.stopReceiver') : translate('trapsUi.startReceiver'),
        'Traps',
        () => requestAction('traps:toggle-receiver'),
        {
          enabled:
            mode === 'receive'
              ? { value: true }
              : { value: false, reason: translate('trapsUi.openReceiverFirst') },
          confirmation: receiver.running
            ? {
                kind: 'remote',
                title: translate('trapsUi.stopReceiverTitle'),
                description: translate('trapsUi.stopReceiverBody'),
              }
            : { kind: 'none' },
        },
      ),
      keyboardAction(
        'traps:apply-filter',
        translate('trapsUi.applyFilter'),
        'Traps',
        () => requestAction('traps:apply-filter'),
        {
          enabled:
            mode === 'receive'
              ? { value: true }
              : { value: false, reason: translate('trapsUi.openReceiverFirst') },
        },
      ),
      keyboardAction(
        'traps:reset-filter',
        translate('trapsUi.resetFilter'),
        'Traps',
        () => requestAction('traps:reset-filter'),
        {
          enabled:
            mode === 'receive'
              ? { value: true }
              : { value: false, reason: translate('trapsUi.openReceiverFirst') },
        },
      ),
      ...(['csv', 'json'] as const).map((format) =>
        keyboardAction(
          `traps:export-${format}`,
          translate('trapsUi.exportAs', { format: format.toUpperCase() }),
          'Traps',
          () => requestAction(`traps:export-${format}`),
          {
            enabled:
              mode !== 'receive'
                ? { value: false, reason: translate('trapsUi.openReceiverFirst') }
                : hasRecords
                  ? { value: true }
                  : { value: false, reason: translate('trapsUi.nothingToExport') },
            glyph: '⇩',
          },
        ),
      ),
      keyboardAction('traps:show-inbox', translate('trapsUi.showInbox'), 'Traps', () => showSection('inbox')),
      keyboardAction('traps:show-rules', translate('trapsUi.showRules'), 'Traps', () => showSection('rules')),
      keyboardAction('traps:show-v3-users', translate('trapsUi.showUsers'), 'Traps', () =>
        showSection('users'),
      ),
      keyboardAction(
        'traps:compose',
        translate('trapsUi.compose'),
        'Traps',
        () => {
          useAppStore.getState().setTrapMode('send');
          useAppStore.getState().setTrapComposerOpen(true);
        },
        { glyph: '↗' },
      ),
      keyboardAction(
        'traps:refresh',
        translate('trapsUi.refreshCaptured'),
        'Traps',
        () => requestAction('traps:refresh'),
        {
          enabled:
            mode === 'receive'
              ? { value: true }
              : { value: false, reason: translate('trapsUi.openReceiverFirst') },
        },
      ),
      keyboardAction(
        'traps:clear-capture',
        translate('trapsUi.clearCaptured'),
        'Traps',
        () => requestAction('traps:clear-capture'),
        {
          enabled:
            mode !== 'receive'
              ? { value: false, reason: translate('trapsUi.openReceiverFirst') }
              : hasRecords
                ? { value: true }
                : { value: false, reason: translate('trapsUi.nothingToClear') },
          confirmation: {
            kind: 'destructive',
            title: translate('trapsUi.clearCapturedTitle'),
            description: translate('trapsUi.clearCapturedBody'),
          },
        },
      ),
    ],
    [hasRecords, mode, receiver.running, requestAction, showSection, translate],
  );
  useRegisteredCatalogActions('traps', trapActions);
  const active = mode === 'send' ? 'send' : section;
  const tabs = [
    ['inbox', translate('trapsUi.tabInbox')],
    ['rules', translate('trapsUi.tabRules')],
    ['users', translate('trapsUi.tabUsers')],
    ['send', translate('trapsUi.tabSend')],
  ] as const;
  return (
    <View style={styles.root}>
      {supportsSplitView ? (
        <WorkspaceHeader
          title={translate('trapsUi.title')}
          subtitle={translate('trapsUi.headerSubtitle')}
          actions={<Pill text={mode === 'receive' ? translate('trapsUi.receiverPill') : translate('trapsUi.senderPill')} color={t.accent} />}
        />
      ) : null}
      <View
        accessibilityRole="tablist"
        accessibilityLabel={translate('trapsUi.sections')}
        style={[styles.tabBar, { backgroundColor: t.surface, borderBottomColor: t.border }]}
      >
        {tabs.map(([id, label]) => (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityLabel={label}
            {...a11yState({ selected: active === id }, 'tab')}
            aria-selected={active === id}
            onPress={() =>
              id === 'send' ? useAppStore.getState().setTrapMode('send') : showSection(id)
            }
            style={[styles.tab, { borderBottomColor: active === id ? t.accent : 'transparent' }]}
          >
            <Text
              numberOfLines={2}
              style={{
                color: active === id ? t.accent : t.text,
                fontSize: 13,
                fontWeight: '700',
                textAlign: 'center',
              }}
            >
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
      {mode === 'receive' ? (
        <ReceiveWorkspace
          section={section}
          controller={controller}
          collection={collection}
          actionRequest={actionRequest}
          onActionRequestConsumed={consumeActionRequest}
          executeAction={dispatchAction}
        />
      ) : (
        <SendWorkspace
          controller={controller}
          collection={collection}
          executeAction={dispatchAction}
        />
      )}
      <TrapComposerDialog info={info} />
    </View>
  );
}

function TrapCaptureTools({
  section,
  query,
  setQuery,
  applyQuery,
  filterName,
  setFilterName,
  savedFilters,
  v3Users,
  rules,
  controller,
  collection,
  ownsEngine,
  executeAction,
}: {
  section: TrapSection;
  query: TrapQuery;
  setQuery: (query: TrapQuery) => void;
  applyQuery: (query?: TrapQuery) => Promise<void>;
  filterName: string;
  setFilterName: Dispatch<SetStateAction<string>>;
  savedFilters: TrapPersistentCollectionsSnapshot['savedFilters'];
  v3Users: TrapPersistentCollectionsSnapshot['v3Users'];
  rules: TrapPersistentCollectionsSnapshot['rules'];
  controller: TrapPersistentCollectionsController;
  collection: TrapPersistentCollectionsSnapshot;
  ownsEngine: () => boolean;
  executeAction: (actionId: string) => Promise<boolean>;
}) {
  const [userName, setUserName] = useState('');
  const [userLevel, setUserLevel] = useState<SecurityLevel>('noAuthNoPriv');
  const [authProtocol, setAuthProtocol] = useState<AuthProtocol>('sha');
  const [authKey, setAuthKey] = useState('');
  const [authIntent, setAuthIntent] = useState<TrapCredentialIntent>('retain');
  const [privProtocol, setPrivProtocol] = useState<PrivProtocol>('aes');
  const [privKey, setPrivKey] = useState('');
  const [privIntent, setPrivIntent] = useState<TrapCredentialIntent>('retain');
  const [credentialError, setCredentialError] = useState<string | null>(null);
  const [ruleName, setRuleName] = useState('');
  const [ruleOid, setRuleOid] = useState('*');
  const [ruleSources, setRuleSources] = useState('');
  const [ruleText, setRuleText] = useState('');
  const [ruleSeverity, setRuleSeverity] = useState<'info' | 'warning' | 'critical'>('warning');
  const [ruleColor, setRuleColor] = useState('#f59e0b');
  const [ruleActions, setRuleActions] = useState<AutomationAction[]>(defaultRuleActions);
  const automation = useAutomationSurface('trap');
  const translate = useTranslate();
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [editingRule, setEditingRule] = useState<TrapRule | null>(null);
  const [editingConfirmedRule, setEditingConfirmedRule] = useState<TrapRule | null>(null);
  const [editingActions, setEditingActions] = useState<AutomationAction[]>([]);
  const [editingError, setEditingError] = useState<string | null>(null);
  const [editingConflict, setEditingConflict] = useState(false);
  const updateQuery = (patch: Partial<TrapQuery>) => setQuery({ ...query, ...patch });
  const blocked =
    collection.readiness.phase !== 'ready' ||
    ['error-reverted', 'uncertain', 'conflict'].includes(collection.phase);
  const selectedV3User = v3Users.find((user) => user.name === userName.trim());
  const credentialRequirementError =
    userLevel !== 'noAuthNoPriv' &&
    (authIntent === 'clear' || (authIntent === 'retain' && !selectedV3User?.hasAuthKey))
      ? translate('trapsUi.needAuthKey')
      : userLevel === 'authPriv' &&
          (privIntent === 'clear' || (privIntent === 'retain' && !selectedV3User?.hasPrivKey))
        ? translate('trapsUi.needPrivKey')
        : null;
  const beginEditRule = (rule: TrapRule) => {
    setEditingRuleId(rule.id);
    setEditingRule({ ...rule, condition: { ...rule.condition }, actions: { ...rule.actions } });
    setEditingConfirmedRule(rule);
    setEditingActions(trapRuleActions(rule));
    setEditingError(null);
    setEditingConflict(false);
  };
  const cancelEditRule = () => {
    setEditingRuleId(null);
    setEditingRule(null);
    setEditingConfirmedRule(null);
    setEditingActions([]);
    setEditingError(null);
  };
  const editorRequest = useAutomationUiCommands((state) => state.editor);
  const rulesReady = collection.readiness.phase === 'ready';
  useEffect(() => {
    if (editorRequest?.target !== 'rule' || !rulesReady) return;
    // With several rules the list is shown, and each row opens its editor.
    if (editorRequest.action === 'edit' && rules.length === 1) beginEditRule(rules[0]!);
    else if (editorRequest.action === 'create') cancelEditRule();
    useAutomationUiCommands.getState().editorDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editorRequest, rulesReady]);
  const saveEditedRule = () => {
    if (!editingRule || editingRule.id !== editingRuleId) return;
    const current = rules.find((candidate) => candidate.id === editingRule.id);
    if (
      !current ||
      !editingConfirmedRule ||
      !trapRulePatchMatchesDraft(current, editingConfirmedRule)
    ) {
      setEditingConflict(true);
      setEditingError(translate('trapsUi.ruleChangedRemotely'));
      return;
    }
    if (!editingRule.name.trim()) {
      setEditingError(translate('trapsUi.ruleNameRequired'));
      return;
    }
    setEditingError(null);
    const patch = {
      name: editingRule.name.trim(),
      enabled: editingRule.enabled,
      priority: Math.max(0, Math.trunc(editingRule.priority)),
      condition: editingRule.condition,
      actions: {
        ...editingRule.actions,
        version: 2 as const,
        actions: editingActions,
      },
    };
    void controller
      .updateRule(editingRule.id, patch, ownsEngine)
      .then(cancelEditRule)
      .catch((cause) => {
        if (ownsEngine()) setEditingError(cause instanceof Error ? cause.message : String(cause));
      });
  };
  return (
    <View style={styles.captureToolStack}>
      {collection.readiness.phase === 'ready' &&
      ['idle', 'confirmed'].includes(collection.phase) ? null : (
      <Card style={styles.card}>
        <Label
          tone={
            ['error-reverted', 'uncertain', 'conflict'].includes(collection.phase) ? 'error' : 'dim'
          }
        >
          {trapCollectionStatusText(collection)}
        </Label>
        {['error-reverted', 'conflict'].includes(collection.phase) ? (
          <Row style={styles.wrap}>
            {collection.phase === 'error-reverted' && collection.retryable ? (
              <Button
                title={translate('trapsUi.retryFailed')}
                small
                onPress={() => void controller.retryFailed().catch(() => undefined)}
              />
            ) : null}
            <Button
              title={translate('trapsUi.acknowledge')}
              small
              variant="ghost"
              onPress={() => controller.acknowledge()}
            />
            <Button
              title={translate('trapsUi.reconcile')}
              small
              variant="ghost"
              onPress={() => void controller.reconcile().catch(() => undefined)}
            />
          </Row>
        ) : collection.phase === 'uncertain' ? (
          <Row style={styles.wrap}>
            <Button
              title={translate('trapsUi.reconcileEngine')}
              small
              onPress={() => void controller.reconcile().catch(() => undefined)}
            />
            {collection.canAcknowledgeUncertainty ? (
              <Button
                title={translate('trapsUi.acceptPublic')}
                small
                variant="ghost"
                onPress={() => controller.acknowledgeUncertainty()}
              />
            ) : null}
          </Row>
        ) : collection.readiness.phase === 'error' ? (
          <Button
            title={translate('trapsUi.retryLoad')}
            small
            onPress={() => void controller.load().catch(() => undefined)}
          />
        ) : null}
      </Card>
      )}
      {section === 'inbox' ? (
        <Card style={styles.card}>
          <SectionTitle>{translate('trapsUi.persistedFilters')}</SectionTitle>
          <Row style={styles.wrap}>
            <Field
              label={translate('trapsUi.sourcePrefix')}
              value={query.source ?? ''}
              onChangeText={(source) => updateQuery({ source: source || undefined })}
            />
            <Field
              label={translate('trapsUi.trapOidName')}
              value={query.trap ?? ''}
              onChangeText={(trap) => updateQuery({ trap: trap || undefined })}
            />
            <Field
              label={translate('trapsUi.varbindContains')}
              value={query.text ?? ''}
              onChangeText={(text) => updateQuery({ text: text || undefined })}
            />
          </Row>
          <Row style={styles.wrap}>
            <ChoiceField
              label={translate('trapsUi.versionFilter')}
              value={query.version ?? -1}
              options={[
                { value: -1, label: translate('trapsUi.anyVersion') },
                { value: 0, label: 'v1' },
                { value: 1, label: 'v2c' },
                { value: 3, label: 'v3' },
              ]}
              onChange={(version) => updateQuery({ version: version < 0 ? undefined : version })}
            />
            <ChoiceField
              label={translate('trapsUi.timeRange')}
              value={
                query.from === undefined
                  ? 'any'
                  : Date.now() - query.from < 3_700_000
                    ? 'hour'
                    : 'day'
              }
              options={[
                { value: 'any', label: translate('trapsUi.anyTime') },
                { value: 'hour', label: translate('trapsUi.lastHour') },
                { value: 'day', label: translate('trapsUi.last24h') },
              ]}
              onChange={(range) =>
                updateQuery({
                  from:
                    range === 'any'
                      ? undefined
                      : Date.now() - (range === 'hour' ? 3_600_000 : 86_400_000),
                  to: undefined,
                })
              }
            />
            <ToggleField
              label={translate('trapsUi.unreadOnly')}
              value={query.unread === true}
              onChange={(unread) => updateQuery({ unread: unread ? true : undefined })}
            />
          </Row>
          <Row style={styles.wrap}>
            <Button title={translate('trapsUi.apply')} small onPress={() => void executeAction('traps:apply-filter')} />
            <Button
              title={translate('trapsUi.reset')}
              small
              variant="ghost"
              onPress={() => void executeAction('traps:reset-filter')}
            />
            <Button
              title="CSV"
              small
              variant="ghost"
              onPress={() => void executeAction('traps:export-csv')}
            />
            <Button
              title="JSON"
              small
              variant="ghost"
              onPress={() => void executeAction('traps:export-json')}
            />
          </Row>
          <Row style={styles.wrap}>
            <Field label={translate('trapsUi.savedFilterName')} value={filterName} onChangeText={setFilterName} />
            <Button
              title={translate('trapsUi.saveFilter')}
              small
              disabled={
                !filterName.trim() ||
                blocked ||
                Boolean(controller.statusFor(`filter:save:${filterName.trim()}`))
              }
              onPress={() => {
                const submittedName = filterName;
                void controller
                  .saveFilter(submittedName, query, ownsEngine)
                  .then(async () => {
                    if (ownsEngine())
                      setFilterName((current) => (current === submittedName ? '' : current));
                  })
                  .catch(() => undefined);
              }}
            />
          </Row>
          {savedFilters.map((filter) => (
            <Row key={filter.id} style={styles.savedToolRow}>
              <Chip
                label={filter.name}
                active={false}
                onPress={() => void applyQuery(filter.query).catch(() => undefined)}
              />
              {controller.statusFor(`filter:remove:${filter.id}`) ? (
                <Label tone="dim" size={10}>
                  {controller.statusFor(`filter:remove:${filter.id}`)}
                </Label>
              ) : null}
              <Button
                title={translate('trapsUi.remove')}
                small
                variant="danger"
                disabled={blocked || Boolean(controller.statusFor(`filter:remove:${filter.id}`))}
                onPress={() =>
                  void controller.removeFilter(filter.id, ownsEngine).catch(() => undefined)
                }
              />
            </Row>
          ))}
        </Card>
      ) : null}
      {section === 'users' ? (
        <Card style={styles.card}>
          <SectionTitle>{translate('trapsUi.usersTitle')}</SectionTitle>
          <Field label={translate('trapsUi.userName')} value={userName} onChangeText={setUserName} />
          <ChoiceField
            label={translate('trapsUi.securityLevel')}
            value={userLevel}
            options={LEVELS.map((level) => ({ value: level, label: level }))}
            onChange={(level) => {
              setUserLevel(level);
              if (level === 'noAuthNoPriv' && authIntent === 'replace') setAuthIntent('retain');
              if (level !== 'authPriv' && privIntent === 'replace') setPrivIntent('retain');
            }}
          />
          <ChoiceField
            label={translate('trapsUi.authCredential')}
            value={authIntent}
            options={[
              { value: 'retain', label: translate('trapsUi.retainStored') },
              {
                value: 'replace',
                label: translate('trapsUi.replace'),
                disabled: userLevel === 'noAuthNoPriv',
              },
              { value: 'clear', label: translate('trapsUi.clear') },
            ]}
            onChange={setAuthIntent}
          />
          {userLevel !== 'noAuthNoPriv' ? (
            <>
              <ChoiceField
                label={translate('trapsUi.authProtocol')}
                value={authProtocol}
                options={protocolOptions(AUTHS)}
                onChange={setAuthProtocol}
              />
              {authIntent === 'replace' ? (
                <Field
                  label={translate('trapsUi.replacementAuth')}
                  value={authKey}
                  secureTextEntry
                  onChangeText={setAuthKey}
                />
              ) : null}
            </>
          ) : null}
          <ChoiceField
            label={translate('trapsUi.privCredential')}
            value={privIntent}
            options={[
              { value: 'retain', label: translate('trapsUi.retainStored') },
              {
                value: 'replace',
                label: translate('trapsUi.replace'),
                disabled: userLevel !== 'authPriv',
              },
              { value: 'clear', label: translate('trapsUi.clear') },
            ]}
            onChange={setPrivIntent}
          />
          {userLevel === 'authPriv' ? (
            <>
              <ChoiceField
                label={translate('trapsUi.privProtocol')}
                value={privProtocol}
                options={protocolOptions(PRIVS)}
                onChange={setPrivProtocol}
              />
              {privIntent === 'replace' ? (
                <Field
                  label={translate('trapsUi.replacementPriv')}
                  value={privKey}
                  secureTextEntry
                  onChangeText={setPrivKey}
                />
              ) : null}
            </>
          ) : null}
          {selectedV3User ? (
            <Label tone="dim" size={10}>
              {translate('trapsUi.editingProfile', { name: selectedV3User.name })}
            </Label>
          ) : null}
          {credentialRequirementError ? (
            <Label tone="error">{credentialRequirementError}</Label>
          ) : null}
          {credentialError ? <Label tone="error">{credentialError}</Label> : null}
          <Button
            title={translate('trapsUi.saveUser')}
            small
            disabled={
              !userName.trim() ||
              blocked ||
              (userLevel !== 'noAuthNoPriv' && authIntent === 'replace' && !authKey.trim()) ||
              (userLevel === 'authPriv' && privIntent === 'replace' && !privKey.trim()) ||
              Boolean(credentialRequirementError) ||
              Boolean(controller.statusFor(`v3:upsert:${userName.trim()}`))
            }
            onPress={() => {
              setCredentialError(null);
              let draft: ReturnType<typeof buildTrapV3UserDraft>;
              try {
                draft = buildTrapV3UserDraft({
                  name: userName,
                  level: userLevel,
                  authProtocol,
                  privProtocol,
                  authIntent,
                  privIntent,
                  authKey,
                  privKey,
                  hasAuthKey: selectedV3User?.hasAuthKey,
                  hasPrivKey: selectedV3User?.hasPrivKey,
                });
              } catch (cause) {
                setCredentialError(cause instanceof Error ? cause.message : String(cause));
                return;
              }
              setAuthKey('');
              setPrivKey('');
              void controller.upsertV3User(draft, ownsEngine).catch(() => undefined);
            }}
          />
          {v3Users.map((user) => (
            <Row key={user.name} style={styles.savedToolRow}>
              <Chip
                label={translate('trapsUi.userSummary', { name: user.name, level: user.level, auth: translate(user.hasAuthKey ? 'trapsUi.keyStored' : 'trapsUi.none'), priv: translate(user.hasPrivKey ? 'trapsUi.keyStored' : 'trapsUi.none') })}
                active={selectedV3User?.name === user.name}
                onPress={() => {
                  setUserName(user.name);
                  setUserLevel(user.level);
                  if (user.authProtocol) setAuthProtocol(user.authProtocol);
                  if (user.privProtocol) setPrivProtocol(user.privProtocol);
                  setAuthIntent('retain');
                  setPrivIntent('retain');
                  setAuthKey('');
                  setPrivKey('');
                }}
              />
              {controller.statusFor(`v3:remove:${user.name}`) ? (
                <Label tone="dim" size={10}>
                  {controller.statusFor(`v3:remove:${user.name}`)}
                </Label>
              ) : null}
              <Button
                title={translate('trapsUi.remove')}
                small
                variant="danger"
                disabled={blocked || Boolean(controller.statusFor(`v3:remove:${user.name}`))}
                onPress={() =>
                  void controller.removeV3User(user.name, ownsEngine).catch(() => undefined)
                }
              />
            </Row>
          ))}
        </Card>
      ) : null}
      {section === 'rules' ? (
        <>
          <Card style={styles.card}>
            <SectionTitle>{translate('trapsUi.severityRules')}</SectionTitle>
            {rules.map((rule) => (
              <View key={rule.id}>
                <Row style={[styles.savedToolRow, styles.wrap]}>
                  <ToggleField
                    label={`${rule.priority} · ${rule.name}`}
                    value={rule.enabled}
                    disabled={
                      blocked ||
                      Boolean(
                        controller.statusFor(`rule:update:${rule.id}`) ??
                        controller.statusFor(`rule:remove:${rule.id}`),
                      )
                    }
                    onChange={(enabled) =>
                      void controller
                        .updateRule(rule.id, { enabled }, ownsEngine)
                        .catch(() => undefined)
                    }
                  />
                  {(controller.statusFor(`rule:update:${rule.id}`) ??
                  controller.statusFor(`rule:remove:${rule.id}`)) ? (
                    <Label tone="dim" size={10}>
                      {controller.statusFor(`rule:update:${rule.id}`) ??
                        controller.statusFor(`rule:remove:${rule.id}`)}
                    </Label>
                  ) : null}
                  <Button
                    title={translate('trapsUi.edit')}
                    small
                    variant="ghost"
                    disabled={blocked || Boolean(controller.statusFor(`rule:update:${rule.id}`))}
                    onPress={() => beginEditRule(rule)}
                  />
                  <Button
                    title={translate('trapsUi.remove')}
                    small
                    variant="danger"
                    disabled={
                      blocked ||
                      Boolean(
                        controller.statusFor(`rule:update:${rule.id}`) ??
                        controller.statusFor(`rule:remove:${rule.id}`),
                      )
                    }
                    onPress={() =>
                      void controller.removeRule(rule.id, ownsEngine).catch(() => undefined)
                    }
                  />
                </Row>
                {rule.diagnostic ? (
                  <Label tone="error">
                    {translate('trapsUi.ruleDamaged', { error: rule.diagnostic })}
                  </Label>
                ) : null}
              </View>
            ))}
            {!rules.length ? <Label tone="dim">{translate('trapsUi.noRules')}</Label> : null}
            {editingRule ? (
              <Card style={styles.ruleEditorCard}>
                <SectionTitle>{translate('trapsUi.editRule', { name: editingRule.name })}</SectionTitle>
                <Field
                  label={translate('trapsUi.ruleName')}
                  value={editingRule.name}
                  onChangeText={(name) =>
                    setEditingRule((current) => (current ? { ...current, name } : current))
                  }
                />
                <Field
                  label={translate('trapsUi.priority')}
                  value={String(editingRule.priority)}
                  keyboardType="number-pad"
                  onChangeText={(value) =>
                    setEditingRule((current) =>
                      current ? { ...current, priority: Number(value) || 0 } : current,
                    )
                  }
                />
                <ChoiceField
                  label={translate('trapsUi.severity')}
                  value={editingRule.actions.severity}
                  options={SEVERITIES.map((severity) => ({
                    value: severity,
                    label: translate(`trapsUi.severity_${severity}`),
                  }))}
                  onChange={(severity) =>
                    setEditingRule((current) =>
                      current ? { ...current, actions: { ...current.actions, severity } } : current,
                    )
                  }
                />
                <Field
                  label={translate('trapsUi.oidGlob')}
                  value={editingRule.condition.trapOidGlob ?? ''}
                  onChangeText={(trapOidGlob) =>
                    setEditingRule((current) =>
                      current
                        ? {
                            ...current,
                            condition: {
                              ...current.condition,
                              trapOidGlob: trapOidGlob || undefined,
                            },
                          }
                        : current,
                    )
                  }
                />
                <AutomationActionEditor
                  {...automation.editorProps}
                  actions={editingActions}
                  onChange={setEditingActions}
                  disabled={blocked}
                  confirmedActions={trapRuleActions(editingRule)}
                  saveState={editingConflict ? 'conflict' : editingError ? 'error' : 'idle'}
                  error={editingError ?? undefined}
                  onReloadConfirmed={() =>
                    beginEditRule(rules.find((rule) => rule.id === editingRule.id) ?? editingRule)
                  }
                  onReapplyDraft={() => {
                    setEditingConfirmedRule(
                      rules.find((rule) => rule.id === editingRule.id) ?? editingRule,
                    );
                    setEditingConflict(false);
                    setEditingError(null);
                  }}
                />
                <Row style={styles.wrap}>
                  <Button
                    title={translate('trapsUi.saveRule')}
                    small
                    disabled={blocked || hasActionErrors(editingActions)}
                    onPress={saveEditedRule}
                  />
                  <Button title={translate('trapsUi.cancel')} small variant="ghost" onPress={cancelEditRule} />
                </Row>
              </Card>
            ) : null}
          </Card>
          <Card style={styles.card}>
            <SectionTitle>{translate('trapsUi.newRule')}</SectionTitle>
            <Field label={translate('trapsUi.ruleName')} value={ruleName} onChangeText={setRuleName} />
            <Field label={translate('trapsUi.oidGlob')} value={ruleOid} onChangeText={setRuleOid} />
            <Field
              label={translate('trapsUi.sourcePrefixes')}
              value={ruleSources}
              onChangeText={setRuleSources}
            />
            <Field label={translate('trapsUi.varbindSubstring')} value={ruleText} onChangeText={setRuleText} />
            <ChoiceField
              label={translate('trapsUi.severity')}
              value={ruleSeverity}
              options={SEVERITIES.map((severity) => ({
                value: severity,
                label: translate(`trapsUi.severity_${severity}`),
              }))}
              onChange={setRuleSeverity}
            />
            <Field label={translate('trapsUi.color')} value={ruleColor} onChangeText={setRuleColor} />
            <AutomationActionEditor
              {...automation.editorProps}
              actions={ruleActions}
              onChange={setRuleActions}
              disabled={blocked}
            />
            <Button
              title={translate('trapsUi.createRule')}
              small
              disabled={
                !ruleName.trim() ||
                blocked ||
                hasActionErrors(ruleActions) ||
                Boolean(controller.statusFor(`rule:create:${ruleName.trim()}`))
              }
              onPress={() => {
                const submittedName = ruleName;
                void controller
                  .createRule(
                    {
                      name: ruleName,
                      enabled: true,
                      priority: rules.length * 10 + 10,
                      condition: {
                        ...(ruleOid.trim() ? { trapOidGlob: ruleOid.trim() } : {}),
                        ...(ruleSources.trim()
                          ? {
                              sourcePrefixes: ruleSources
                                .split(',')
                                .map((value) => value.trim())
                                .filter(Boolean),
                            }
                          : {}),
                        ...(ruleText.trim() ? { varbindSubstrings: [ruleText.trim()] } : {}),
                      },
                      actions: {
                        severity: ruleSeverity,
                        color: ruleColor,
                        version: 2,
                        actions: ruleActions,
                      },
                    },
                    ownsEngine,
                  )
                  .then(async () => {
                    if (!ownsEngine()) return;
                    setRuleName((current) => (current === submittedName ? '' : current));
                    // New IDs, so the next rule never shares action identity with this one.
                    setRuleActions(defaultRuleActions());
                  })
                  .catch(() => undefined);
              }}
            />
          </Card>
        </>
      ) : null}
      {automation.dialogs}
    </View>
  );
}

function ReceiveWorkspace({
  section,
  controller,
  collection,
  actionRequest,
  onActionRequestConsumed,
  executeAction,
}: {
  section: TrapSection;
  controller: TrapPersistentCollectionsController;
  collection: TrapPersistentCollectionsSnapshot;
  actionRequest: { id: CatalogKeyboardActionId; sequence: number } | null;
  onActionRequestConsumed: (sequence: number) => void;
  executeAction: (actionId: string) => Promise<boolean>;
}) {
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  const { supportsSplitView } = useResponsiveLayout();
  const receiver = useAppStore((s) => s.receiver);
  const records = useAppStore((s) => s.records);
  const translate = useTranslate();
  const [port, setPort] = useState('');
  const [transport, setTransport] = useState<'dual' | 'udp4' | 'udp6'>('dual');
  const [labMode, setLabMode] = useState(true);
  const [communities, setCommunities] = useState('public');
  const [err, setErr] = useState<string | null>(null);
  const [receiverPending, setReceiverPending] = useState<'starting' | 'stopping' | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState<TrapQuery>(() => useAppStore.getState().trapQuery);
  const hasMore = useAppStore((s) => s.trapHasMore);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [menu, setMenu] = useState<'severity' | 'export' | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [listWidth, setListWidth] = useState(0);
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(searchTimer.current), []);
  const loadingMore = useRef(false);
  const [filterName, setFilterName] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [pendingRecordIds, setPendingRecordIds] = useState<string[]>([]);
  const pendingRecordIdsRef = useRef(new Set<string>());
  const [clearPending, setClearPending] = useState(false);
  const clearPendingRef = useRef(false);
  const onToggle = async () => {
    if (receiverPending) return;
    setErr(null);
    setReceiverPending(receiver.running ? 'stopping' : 'starting');
    try {
      await toggleReceiver(
        engine,
        port,
        {
          transport,
          disableAuthorization: labMode,
          communities: communities
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean),
        },
        ownsEngine,
      );
    } catch (e) {
      if (!ownsEngine()) return;
      const x = e as { message?: string; hint?: string };
      setErr(`${x.message ?? String(e)}${x.hint ? ' — ' + x.hint : ''}`);
    } finally {
      if (ownsEngine()) setReceiverPending(null);
    }
  };
  const clearCapture = async () => {
    if (pendingRecordIdsRef.current.size || clearPendingRef.current) return;
    clearPendingRef.current = true;
    setClearPending(true);
    try {
      await clearTrapCapture(engine, ownsEngine);
      if (ownsEngine()) setSelectedId(null);
    } finally {
      if (ownsEngine()) {
        clearPendingRef.current = false;
        setClearPending(false);
      }
    }
  };
  const runRecordMutation = async (id: string, operation: () => Promise<void>) => {
    if (clearPendingRef.current || pendingRecordIdsRef.current.has(id)) return;
    pendingRecordIdsRef.current.add(id);
    setPendingRecordIds((current) => [...current, id]);
    try {
      await operation();
    } finally {
      if (ownsEngine()) {
        pendingRecordIdsRef.current.delete(id);
        setPendingRecordIds((current) => current.filter((pendingId) => pendingId !== id));
      }
    }
  };
  const applyQuery = async (next = query) => {
    setQuery(next);
    await refreshTrapRecords(engine, next, ownsEngine);
  };
  const selectRecord = (record: TrapRecord) => {
    setSelectedId(record.id);
    if (!record.readAt)
      void runRecordMutation(record.id, () =>
        markTrapRead(engine, record.id, true, ownsEngine),
      ).catch(() => undefined);
  };
  const refreshRecords = async () => {
    setRefreshing(true);
    try {
      await refreshTrapRecords(engine, query, ownsEngine);
    } finally {
      if (ownsEngine()) setRefreshing(false);
    }
  };
  const search = (text: string) => {
    const next = { ...query, search: text || undefined };
    setQuery(next);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(
      () => void refreshTrapRecords(engine, next, ownsEngine).catch(() => undefined),
      300,
    );
  };
  const loadMore = async () => {
    if (loadingMore.current) return;
    loadingMore.current = true;
    try {
      await loadMoreTrapRecords(engine, ownsEngine);
    } finally {
      loadingMore.current = false;
    }
  };
  const exportTraps = async (format: 'csv' | 'json') => {
    setMenu(null);
    try {
      const all = await queryAllTraps(engine, query);
      await shareText(serializeTraps(all, format), `mibbeacon-traps.${format}`);
    } catch (cause) {
      useAppStore.getState().pushToast({
        tone: 'error',
        message: translate('trapsUi.exportFailed', {
          error: cause instanceof Error ? cause.message : String(cause),
        }),
      });
    }
  };
  useEffect(() => {
    if (!actionRequest) return;
    if (actionRequest.id === 'traps:toggle-receiver') void onToggle();
    else if (actionRequest.id === 'traps:apply-filter') void applyQuery().catch(() => undefined);
    else if (actionRequest.id === 'traps:reset-filter') void applyQuery({}).catch(() => undefined);
    else if (actionRequest.id === 'traps:export-csv') void exportTraps('csv');
    else if (actionRequest.id === 'traps:export-json') void exportTraps('json');
    else if (actionRequest.id === 'traps:refresh') void refreshRecords().catch(() => undefined);
    else if (actionRequest.id === 'traps:clear-capture') void clearCapture().catch(() => undefined);
    onActionRequestConsumed(actionRequest.sequence);
    // The action request sequence is the explicit event boundary. Handlers intentionally use the
    // latest workspace draft/record state captured by this render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actionRequest]);
  const receiverStatus = (
    <View style={[styles.statusBar, { backgroundColor: t.surface, borderColor: t.border }]}>
      <Row style={styles.receiverControls}>
        <View style={[styles.dot, { backgroundColor: receiver.running ? t.ok : t.textDim }]} />
        <Text style={[styles.statusText, { color: t.text }]}>
          {receiverPending
            ? receiverPending === 'starting'
              ? translate('trapsUi.starting')
              : translate('trapsUi.stopping')
            : receiver.running
              ? translate('trapsUi.receivingOn', { port: receiver.port ?? '' })
              : translate('trapsUi.receiverStopped')}
        </Text>
        <Label tone="dim" size={12}>
          {translate('trapsUi.stored', { count: receiver.count ?? records.length })}
        </Label>
        <Label tone="dim" size={12}>
          {translate('trapsUi.dropped', { count: receiver.drops ?? 0 })}
        </Label>
        <View style={styles.receiverAction}>
          <Button
            title={translate(receiver.running ? 'trapsUi.stop' : 'trapsUi.start')}
            small
            variant={receiver.running ? 'ghost' : 'primary'}
            disabled={Boolean(receiverPending)}
            onPress={() => void executeAction('traps:toggle-receiver')}
          />
        </View>
        <Button
          title={translate('trapsUi.options')}
          small
          variant="ghost"
          onPress={() => setOptionsOpen((open) => !open)}
        />
      </Row>
      {err ? (
        <Label tone="error" size={12}>
          {err}
        </Label>
      ) : null}
      {receiver.degraded ? (
        <Label tone="warn" size={11}>
          {translate('snmp.receiverIpv4Only')}
        </Label>
      ) : null}
      {optionsOpen ? (
        <ScrollView style={styles.options} contentContainerStyle={styles.optionsContent}>
          <Field
            label={translate('trapsUi.listenPort')}
            value={port}
            onChangeText={setPort}
            keyboardType="number-pad"
            editable={!receiver.running && !receiverPending}
          />
          <Row style={styles.wrap}>
            <ChoiceField
              label={translate('trapsUi.transport')}
              value={transport}
              options={[
                { value: 'dual', label: translate('trapsUi.dual') },
                { value: 'udp4', label: 'UDP4' },
                { value: 'udp6', label: 'UDP6' },
              ]}
              onChange={setTransport}
              disabled={Boolean(receiverPending)}
            />
            <ToggleField
              label={translate('trapsUi.labMode')}
              value={labMode}
              onChange={setLabMode}
              disabled={Boolean(receiverPending)}
            />
          </Row>
          {!labMode ? (
            <Field
              label={translate('trapsUi.allowedCommunities')}
              value={communities}
              editable={!receiverPending}
              onChangeText={setCommunities}
            />
          ) : null}
          <Label tone="dim" size={11}>
            {translate('trapsUi.portHint', { bound: receiver.transports?.join(' + ') || '—' })}
          </Label>
        </ScrollView>
      ) : null}
    </View>
  );
  const severityLabel = query.severity
    ? translate(`trapsUi.severity_${query.severity}`)
    : translate('trapsUi.allSeverities');
  const toolbar = (
    <View style={styles.toolbarStack}>
      <View style={styles.toolbar}>
        <TextInput
          accessibilityLabel={translate('trapsUi.searchPlaceholder')}
          placeholder={translate('trapsUi.searchPlaceholder')}
          placeholderTextColor={t.textDim}
          value={query.search ?? ''}
          onChangeText={search}
          autoCapitalize="none"
          style={[
            styles.search,
            { color: t.text, borderColor: t.border, backgroundColor: t.surface },
          ]}
        />
        <Button
          title={`${severityLabel} ▾`}
          small
          variant="ghost"
          onPress={() => setMenu((open) => (open === 'severity' ? null : 'severity'))}
        />
        <Button
          title={translate('trapsUi.filters')}
          small
          variant="ghost"
          onPress={() => setFiltersOpen((open) => !open)}
        />
        <Button
          title={translate('trapsUi.export')}
          small
          variant="ghost"
          onPress={() => setMenu((open) => (open === 'export' ? null : 'export'))}
        />
      </View>
      {menu === 'severity' ? (
        <SegmentedControl
          label={translate('trapsUi.severity')}
          value={query.severity ?? 'all'}
          options={[
            { value: 'all' as const, label: translate('trapsUi.allSeverities') },
            ...SEVERITIES.map((severity) => ({
              value: severity,
              label: translate(`trapsUi.severity_${severity}`),
            })),
          ]}
          onChange={(severity) => {
            setMenu(null);
            void applyQuery({ ...query, severity: severity === 'all' ? undefined : severity }).catch(
              () => undefined,
            );
          }}
        />
      ) : null}
      {menu === 'export' ? (
        <Row style={styles.wrap}>
          <Button
            title={translate('trapsUi.exportCsv')}
            small
            onPress={() => void executeAction('traps:export-csv')}
          />
          <Button
            title={translate('trapsUi.exportJson')}
            small
            onPress={() => void executeAction('traps:export-json')}
          />
        </Row>
      ) : null}
    </View>
  );
  const toolsCard = (
    <TrapCaptureTools
      section={section}
      query={query}
      setQuery={setQuery}
      applyQuery={applyQuery}
      filterName={filterName}
      setFilterName={setFilterName}
      savedFilters={collection.savedFilters}
      v3Users={collection.v3Users}
      rules={collection.rules}
      controller={controller}
      collection={collection}
      ownsEngine={ownsEngine}
      executeAction={executeAction}
    />
  );

  const selected = records.find((record) => record.id === selectedId) ?? null;
  const phone = !supportsSplitView;
  // Tall panes (tablet portrait) read better with the inspector under the list.
  const portrait = size.height > size.width && size.width < 900;
  const table = listWidth >= TABLE_MIN_WIDTH;
  const varbindCount = listWidth >= VARBIND_COUNT_MIN_WIDTH;
  const inbox = section === 'inbox';
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize({ width, height });
  };
  const removeRecord = (id: string) =>
    void runRecordMutation(id, () => deleteTrap(engine, id, ownsEngine)).catch(() => undefined);
  return (
    <View style={styles.receive} onLayout={onLayout}>
      {inbox ? (
        <View style={styles.bars}>
          {receiverStatus}
          {toolbar}
        </View>
      ) : null}
      {/* Mounted once for every section, so drafts survive switching tabs. */}
      <ScrollView
        style={!inbox ? styles.fill : filtersOpen ? styles.filtersPanel : styles.hidden}
        contentContainerStyle={styles.captureControls}
        keyboardShouldPersistTaps="handled"
      >
        {toolsCard}
      </ScrollView>
      <View style={inbox ? styles.fill : styles.hidden}>
        <ContainerAwareSplitWorkspace
          workspace="traps"
          {...TRAP_SPLIT_MINIMUMS}
          splitEnabled={supportsSplitView && !portrait}
          preservePrimary
          stackOnFallback={Boolean(selected)}
          inactivePane={phone ? (selected ? 'secondary' : 'primary') : undefined}
          primary={
            <View
              style={[styles.capturePane, { borderColor: t.border }]}
              onLayout={(event) => setListWidth(event.nativeEvent.layout.width)}
            >
              <View
                style={[
                  styles.captureHead,
                  { backgroundColor: t.surface, borderBottomColor: t.border },
                ]}
              >
                <View>
                  <SectionTitle>{translate('trapsUi.capturedTitle')}</SectionTitle>
                  <Label tone="dim" size={10}>
                    {translate('trapsUi.loaded', { count: records.length })}
                  </Label>
                </View>
                {records.length ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      clearPending
                        ? translate('trapsUi.clearingCaptured')
                        : pendingRecordIds.length
                          ? translate('trapsUi.clearBlocked')
                          : translate('trapsUi.clearCaptured')
                    }
                    {...a11yState({ disabled: clearPending || pendingRecordIds.length > 0 })}
                    disabled={clearPending || pendingRecordIds.length > 0}
                    onPress={() => void executeAction('traps:clear-capture')}
                    style={styles.clearAction}
                  >
                    <Text style={{ color: t.accent, fontSize: 11, fontWeight: '700' }}>
                      {clearPending
                        ? translate('trapsUi.clearing')
                        : pendingRecordIds.length
                          ? translate('trapsUi.recordPending')
                          : translate('trapsUi.clear')}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              <FlatList
                style={styles.captureList}
                // The header scrolls with the rows' width, so columns stay aligned.
                stickyHeaderIndices={table && records.length ? [0] : undefined}
                ListHeaderComponent={
                  table && records.length ? (
                    <View
                      style={[
                        styles.tableRow,
                        { backgroundColor: t.surface, borderBottomColor: t.border },
                      ]}
                    >
                      {(
                        [
                          ['colTime', styles.colTime],
                          ['colTrap', styles.colTrap],
                          ['colSource', styles.colSource],
                          ['colVersion', styles.colVersion],
                          ['colVarbinds', styles.colVarbinds],
                          ['colSeverity', styles.colSeverity],
                        ] as const
                      )
                        .filter(([key]) => varbindCount || key !== 'colVarbinds')
                        .map(([key, style]) => (
                          <View key={key} style={style}>
                            <Text numberOfLines={1} style={[styles.headText, { color: t.textDim }]}>
                              {translate(`trapsUi.${key}`)}
                            </Text>
                          </View>
                        ))}
                    </View>
                  ) : null
                }
                data={records}
                refreshing={refreshing}
                onRefresh={() => void executeAction('traps:refresh')}
                keyExtractor={(record) => record.id}
                onEndReachedThreshold={0.5}
                onEndReached={() => {
                  if (hasMore) void loadMore().catch(() => undefined);
                }}
                ListFooterComponent={
                  hasMore ? (
                    <View style={styles.footer}>
                      <Button
                        title={translate('trapsUi.loadMore')}
                        small
                        variant="ghost"
                        onPress={() => void loadMore().catch(() => undefined)}
                      />
                    </View>
                  ) : null
                }
                ListEmptyComponent={
                  <EmptyState
                    title={receiver.running ? translate('trapsUi.listening') : translate('trapsUi.noTraps')}
                    hint={translate('trapsUi.startHint')}
                  />
                }
                renderItem={({ item }) => (
                  <SwipeActionRow
                    accessibilityLabel={item.trapName ?? item.trapOid ?? translate('trapsUi.kindTrap')}
                    leftLabel={translate('trapsUi.remove')}
                    rightLabel={item.readAt ? translate('trapsUi.unread') : translate('trapsUi.markRead')}
                    disabled={clearPending || pendingRecordIds.includes(item.id)}
                    onSwipeLeft={() => removeRecord(item.id)}
                    onSwipeRight={() =>
                      void runRecordMutation(item.id, () =>
                        markTrapRead(engine, item.id, !item.readAt, ownsEngine),
                      ).catch(() => undefined)
                    }
                  >
                    <TrapSummaryRow
                      rec={item}
                      table={table}
                      varbindCount={varbindCount}
                      translate={translate}
                      selected={item.id === selected?.id}
                      onPress={() => selectRecord(item)}
                    />
                  </SwipeActionRow>
                )}
              />
            </View>
          }
          secondary={
            selected ? (
              <TrapDetail
                rec={selected}
                disabled={clearPending}
                pending={pendingRecordIds.includes(selected.id)}
                onBack={phone ? () => setSelectedId(null) : undefined}
                onDelete={() => removeRecord(selected.id)}
                onMark={(read) =>
                  runRecordMutation(selected.id, () =>
                    markTrapRead(engine, selected.id, read, ownsEngine),
                  )
                }
              />
            ) : (
              <TrapInspectorEmpty />
            )
          }
        />
      </View>
    </View>
  );
}

function TrapInspectorEmpty() {
  const translate = useTranslate();
  const t = useTheme();
  return (
    <View style={[styles.trapInspectorEmpty, { backgroundColor: t.bg }]}>
      <Text style={[styles.trapInspectorGlyph, { color: t.kind.notification }]}>⚑</Text>
      <Text style={[styles.trapInspectorTitle, { color: t.text }]}>{translate('trapsUi.selectNotification')}</Text>
      <Text style={[styles.trapInspectorHint, { color: t.textDim }]}>
        {translate('trapsUi.selectNotificationHint')}
      </Text>
    </View>
  );
}

function TrapSummaryRow({
  rec,
  table,
  varbindCount,
  translate,
  selected,
  onPress,
}: {
  rec: TrapRecord;
  table: boolean;
  varbindCount: boolean;
  translate: Translate;
  selected: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  const name = rec.trapName ?? rec.trapOid ?? translate('trapsUi.kindTrap');
  const time = new Date(rec.receivedAt).toLocaleTimeString();
  const nameText = (
    <Text
      style={{ color: t.text, fontSize: 13, fontWeight: rec.readAt ? '500' : '800' }}
      numberOfLines={1}
    >
      {rec.readAt ? '' : <Text style={{ color: rec.color ?? t.accent }}>● </Text>}
      {name}
    </Text>
  );
  const severity = rec.severity ? (
    <Pill text={translate(`trapsUi.severity_${rec.severity}`)} color={severityColor(rec, t)} />
  ) : null;
  const cell = { color: t.text, fontSize: 12 };
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={translate('trapsUi.inspect', { name: name, source: rec.sourceAddress })}
      {...a11yState({ selected })}
      style={[
        table ? styles.tableRow : styles.compactRow,
        {
          backgroundColor: selected ? t.accentSoft : 'transparent',
          borderBottomColor: t.border,
          borderStartColor: selected ? t.accent : 'transparent',
        },
      ]}
    >
      {table ? (
        <>
          <View style={styles.colTime}>
            <Text style={cell}>{time}</Text>
          </View>
          <View style={styles.colTrap}>{nameText}</View>
          <View style={styles.colSource}>
            <Text style={cell} numberOfLines={1}>
              {rec.sourceAddress}
            </Text>
          </View>
          <View style={styles.colVersion}>
            <Text style={cell}>{versionLabel(rec.version)}</Text>
          </View>
          {varbindCount ? (
            <View style={styles.colVarbinds}>
              <Text style={cell}>{rec.varbinds.length}</Text>
            </View>
          ) : null}
          <View style={styles.colSeverity}>{severity}</View>
        </>
      ) : (
        <>
          <View style={styles.compactMain}>
            {nameText}
            <Text style={{ color: t.textDim, fontSize: 11 }} numberOfLines={1}>
              {time} · {rec.sourceAddress} · {versionLabel(rec.version)}
            </Text>
          </View>
          {severity}
        </>
      )}
    </Pressable>
  );
}

function TrapDetail({
  rec,
  disabled,
  pending,
  onMark,
  onBack,
  onDelete,
}: {
  rec: TrapRecord;
  disabled: boolean;
  pending: boolean;
  onMark: (read: boolean) => Promise<void>;
  onBack?: () => void;
  onDelete: () => void;
}) {
  const t = useTheme();
  const translate = useTranslate();
  const [width, setWidth] = useState(0);
  const [rawOpen, setRawOpen] = useState(false);
  const table = width >= VARBIND_TABLE_MIN_WIDTH;
  const share = (format: 'json' | 'text') =>
    void shareText(
      serializeTraps([rec], format),
      format === 'json' ? 'trap.json' : 'trap.txt',
    ).catch(() =>
      useAppStore
        .getState()
        .pushToast({ tone: 'error', message: translate('trapsUi.exportFailed') }),
    );
  const replay = () => {
    const payload = trapToNotificationPayload(rec);
    const state = useAppStore.getState();
    state.updateNotification({
      kind: payload.kind,
      trapOid: payload.trapOid,
      upTime: payload.upTime === undefined ? '' : String(payload.upTime),
      varbinds: payload.varbinds,
    });
    state.setTrapMode('send');
    state.setTrapComposerOpen(true);
  };
  const meta = [
    [translate('trapsUi.colSource'), `${rec.sourceAddress}:${rec.sourcePort}`],
    [translate('trapsUi.colVersion'), versionLabel(rec.version)],
    [translate('trapsUi.received'), new Date(rec.receivedAt).toLocaleString()],
  ];
  return (
    <View
      style={[styles.trapDetail, { backgroundColor: t.bg }]}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      <FlatList
        contentContainerStyle={styles.trapDetailContent}
        data={rec.varbinds}
        keyExtractor={(vb, index) => `${vb.oid}-${index}`}
        ListHeaderComponent={
          <View style={styles.trapMeta}>
            {onBack ? (
              <Row>
                <Button title={translate('trapsUi.back')} small variant="ghost" onPress={onBack} />
              </Row>
            ) : null}
            {/* The title has its own row, so actions can never squeeze it. */}
            <View style={styles.titleRow}>
              <View style={styles.titleCopy}>
                <Text
                  accessibilityRole="header"
                  style={[styles.trapDetailTitle, { color: t.text }]}
                >
                  {rec.trapName ?? rec.trapOid ?? translate('trapsUi.kindTrap')}
                </Text>
                <Label tone="dim" size={11}>
                  {translate('trapsUi.subtitle', {
                    version: versionLabel(rec.version),
                    kind: translate(
                      rec.pduType === 166 ? 'trapsUi.kindInform' : 'trapsUi.kindTrap',
                    ),
                  })}
                </Label>
              </View>
              {rec.severity ? (
                <Pill
                  text={translate(`trapsUi.severity_${rec.severity}`)}
                  color={severityColor(rec, t)}
                />
              ) : null}
            </View>
            <Row style={styles.wrap}>
              <Button title={translate('trapsUi.replay')} small variant="ghost" onPress={replay} />
              <Button title="JSON" small variant="ghost" onPress={() => share('json')} />
              <Button title={translate('trapsUi.textFormat')} small variant="ghost" onPress={() => share('text')} />
              <Button
                title={pending ? translate('trapsUi.updating') : rec.readAt ? translate('trapsUi.unread') : translate('trapsUi.read')}
                small
                variant="ghost"
                disabled={disabled || pending}
                onPress={() => void onMark(!rec.readAt).catch(() => undefined)}
              />
              <Button
                title={translate('trapsUi.remove')}
                small
                variant="danger"
                disabled={disabled || pending}
                onPress={onDelete}
              />
            </Row>
            <View style={[styles.metaGrid, { borderColor: t.border }]}>
              {meta.map(([label, value]) => (
                <View key={label} style={styles.metaCell}>
                  <Label tone="dim" size={10}>
                    {label}
                  </Label>
                  <Mono size={12}>{value}</Mono>
                </View>
              ))}
            </View>
            {rec.trapOid ? (
              <Mono dim size={11}>
                {rec.trapOid}
              </Mono>
            ) : null}
            {rec.trapOid && !rec.trapName ? <OidLookupPanel oid={rec.trapOid} compact /> : null}
            {rec.trapDescription ? (
              <Text style={{ color: t.textDim }}>{rec.trapDescription}</Text>
            ) : null}
            {rec.parseError ? <Label tone="error">{rec.parseError}</Label> : null}
            {rec.missingObjects?.length ? (
              <Label tone="error">{translate('trapsUi.missingObjects', { list: rec.missingObjects.join(', ') })}</Label>
            ) : null}
            {rec.extraObjects?.length ? (
              <Label tone="dim">{translate('trapsUi.extraVarbinds', { list: rec.extraObjects.join(', ') })}</Label>
            ) : null}
            <SectionTitle>
              {translate('trapsUi.varbindsCount', { count: rec.varbinds.length })}
            </SectionTitle>
            {table ? (
              <View style={[styles.varbindRow, { borderTopColor: t.border }]}>
                <Text style={[styles.varbindIndex, styles.headText, { color: t.textDim }]}>#</Text>
                {(['oid', 'name', 'type', 'value'] as const).map((key) => (
                  <Text
                    key={key}
                    style={[
                      key === 'type' ? styles.varbindType : styles.varbindCell,
                      styles.headText,
                      { color: t.textDim },
                    ]}
                  >
                    {translate(`trapsUi.${key}`)}
                  </Text>
                ))}
              </View>
            ) : null}
          </View>
        }
        ListFooterComponent={
          rec.rawPduHex ? (
            <View style={styles.rawPdu}>
              <Pressable
                accessibilityRole="button"
                {...a11yState({ expanded: rawOpen })}
                aria-expanded={rawOpen}
                onPress={() => setRawOpen((open) => !open)}
                style={[styles.rawHead, { borderColor: t.border, backgroundColor: t.surface }]}
              >
                <Text style={{ color: t.text, fontWeight: '700' }}>
                  {rawOpen ? '▾' : directionalGlyph('▸')} {translate('trapsUi.rawPdu')}
                </Text>
              </Pressable>
              {rawOpen ? (
                <Mono dim size={10}>
                  {rec.rawPduHex}
                </Mono>
              ) : null}
            </View>
          ) : null
        }
        renderItem={({ item, index }) => {
          const value = item.isError ? item.errorText : String(item.formattedValue ?? item.value);
          const valueColor = { color: item.isError ? t.error : t.text, fontSize: 12 };
          return table ? (
            <View style={[styles.varbindRow, { borderTopColor: t.border }]}>
              <Text style={[styles.varbindIndex, { color: t.textDim, fontSize: 12 }]}>
                {index + 1}
              </Text>
              <View style={styles.varbindCell}>
                <Mono size={11}>{item.oid}</Mono>
              </View>
              <View style={styles.varbindCell}>
                {item.name ? (
                  <Mono size={11}>{item.name}</Mono>
                ) : (
                  <OidLookupPanel oid={item.oid} compact />
                )}
              </View>
              <Text style={[styles.varbindType, { color: t.textDim, fontSize: 11 }]}>
                {item.typeName}
              </Text>
              <Text style={[styles.varbindCell, valueColor]}>{value}</Text>
            </View>
          ) : (
            <View style={[styles.trapVarbind, { borderTopColor: t.border }]}>
              <Mono size={11}>{item.name ?? item.oid}</Mono>
              {item.name ? (
                <Mono dim size={9}>
                  {item.oid}
                </Mono>
              ) : null}
              <Text style={[valueColor, styles.varbindValue]}>{value}</Text>
              {!item.name ? <OidLookupPanel oid={item.oid} compact /> : null}
            </View>
          );
        }}
      />
    </View>
  );
}

function SendWorkspace({
  controller,
  collection,
  executeAction,
}: {
  controller: TrapPersistentCollectionsController;
  collection: TrapPersistentCollectionsSnapshot;
  executeAction: (actionId: string) => Promise<boolean>;
}) {
  const translate = useTranslate();
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  const { supportsSplitView } = useResponsiveLayout();
  const form = useAppStore((s) => s.notification);
  const busy = useAppStore((s) => s.sendBusy);
  const error = useAppStore((s) => s.sendError);
  const history = useAppStore((s) => s.sendHistory);
  const agentProfiles = useAppStore((s) => s.agentProfiles);
  const notificationAgentId = useAppStore((s) => s.notificationAgentId);
  const [presetName, setPresetName] = useState('');
  const destinationAgent = agentProfiles.find((profile) => profile.id === notificationAgentId);
  const destinationSummary = destinationAgent
    ? translate('trapsUi.savedAgent', { name: destinationAgent.name })
    : form.target.host.trim()
      ? `${form.target.host}:${form.target.port || '162'} · ${form.target.version}`
      : translate('trapsUi.noDestination');

  const blocked =
    collection.readiness.phase !== 'ready' ||
    ['error-reverted', 'uncertain', 'conflict'].includes(collection.phase);

  return (
    <FlatList
      style={styles.list}
      contentContainerStyle={[styles.content, supportsSplitView ? styles.sendDesktopContent : null]}
      data={history}
      keyExtractor={(item) => item.id}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <>
          <Card style={styles.card}>
            <View style={styles.cardTitle}>
              <SectionTitle>{translate('trapsUi.craft')}</SectionTitle>
              <Pill text={form.kind.toUpperCase()} color={t.accent} />
            </View>
            <Label tone="dim" size={11}>
              {destinationSummary}
            </Label>
            <Mono dim size={11}>
              {form.trapOid || translate('trapsUi.noTrapOid')} · {translate('trapsUi.varbindTotal', { count: form.varbinds.length })}
            </Mono>
            <Row>
              <Button
                title={busy ? translate('trapsUi.transmitting') : translate('trapsUi.composeTrap')}
                disabled={busy}
                onPress={() => void executeAction('traps:compose')}
              />
            </Row>
            {error ? <Label tone="error">{error}</Label> : null}
          </Card>
          <Card style={styles.card}>
            <SectionTitle>{translate('trapsUi.presets')}</SectionTitle>
            {collection.readiness.phase === 'ready' &&
            ['idle', 'confirmed'].includes(collection.phase) ? null : (
              <Label
                tone={
                  ['error-reverted', 'uncertain', 'conflict'].includes(collection.phase)
                    ? 'error'
                    : 'dim'
                }
              >
                {trapCollectionStatusText(collection)}
              </Label>
            )}
            {['error-reverted', 'conflict'].includes(collection.phase) ? (
              <Row style={styles.wrap}>
                {collection.phase === 'error-reverted' && collection.retryable ? (
                  <Button
                    title={translate('trapsUi.retryFailed')}
                    small
                    onPress={() => void controller.retryFailed().catch(() => undefined)}
                  />
                ) : null}
                <Button
                  title={translate('trapsUi.acknowledge')}
                  small
                  variant="ghost"
                  onPress={() => controller.acknowledge()}
                />
                <Button
                  title={translate('trapsUi.reconcile')}
                  small
                  variant="ghost"
                  onPress={() => void controller.reconcile().catch(() => undefined)}
                />
              </Row>
            ) : collection.phase === 'uncertain' ? (
              <Row style={styles.wrap}>
                <Button
                  title={translate('trapsUi.reconcileEngine')}
                  small
                  onPress={() => void controller.reconcile().catch(() => undefined)}
                />
                {collection.canAcknowledgeUncertainty ? (
                  <Button
                    title={translate('trapsUi.acceptPublic')}
                    small
                    variant="ghost"
                    onPress={() => controller.acknowledgeUncertainty()}
                  />
                ) : null}
              </Row>
            ) : collection.readiness.phase === 'error' ? (
              <Button
                title={translate('trapsUi.retryLoad')}
                small
                onPress={() => void controller.load().catch(() => undefined)}
              />
            ) : null}
            <Row style={styles.wrap}>
              <Field label={translate('trapsUi.presetName')} value={presetName} onChangeText={setPresetName} />
              <Button
                title={translate('trapsUi.savePreset')}
                small
                disabled={
                  !presetName.trim() ||
                  !notificationAgentId ||
                  blocked ||
                  Boolean(controller.statusFor(`preset:save:${presetName.trim()}`))
                }
                onPress={() => {
                  const submittedName = presetName;
                  void controller
                    .savePreset(
                      submittedName,
                      notificationAgentId!,
                      {
                        kind: form.kind,
                        trapOid: form.trapOid,
                        varbinds: form.varbinds,
                        ...(form.upTime.trim() ? { upTime: Number(form.upTime) } : {}),
                        ...(form.agentAddress.trim()
                          ? { agentAddress: form.agentAddress.trim() }
                          : {}),
                        ...(form.target.version === 'v1'
                          ? {
                              v1Enterprise: form.v1Enterprise,
                              v1Generic: Number(form.v1Generic),
                              v1Specific: Number(form.v1Specific),
                            }
                          : {}),
                      },
                      ownsEngine,
                    )
                    .then(async () => {
                      if (!ownsEngine()) return;
                      setPresetName((current) => (current === submittedName ? '' : current));
                    })
                    .catch(() => undefined);
                }}
              />
            </Row>
            {!notificationAgentId ? (
              <Label tone="dim">
                {translate('trapsUi.presetNeedsAgent')}
              </Label>
            ) : null}
            {collection.presets.map((preset) => (
              <Row key={preset.id} style={styles.savedToolRow}>
                <Chip
                  label={preset.name}
                  active={false}
                  onPress={() => {
                    useAppStore.getState().setNotificationAgentId(preset.agentId);
                    useAppStore.getState().updateNotification({
                      kind: preset.payload.kind,
                      trapOid: preset.payload.trapOid,
                      varbinds: preset.payload.varbinds,
                      upTime:
                        preset.payload.upTime === undefined ? '' : String(preset.payload.upTime),
                      agentAddress: preset.payload.agentAddress ?? '',
                      v1Enterprise: preset.payload.v1Enterprise ?? '1.3.6.1.4.1',
                      v1Generic: String(preset.payload.v1Generic ?? 6),
                      v1Specific: String(preset.payload.v1Specific ?? 0),
                    });
                    useAppStore.getState().setTrapComposerOpen(true);
                  }}
                />
                {controller.statusFor(`preset:remove:${preset.id}`) ? (
                  <Label tone="dim" size={10}>
                    {controller.statusFor(`preset:remove:${preset.id}`)}
                  </Label>
                ) : null}
                <Button
                  title={translate('trapsUi.remove')}
                  small
                  variant="danger"
                  disabled={blocked || Boolean(controller.statusFor(`preset:remove:${preset.id}`))}
                  onPress={() =>
                    void controller.removePreset(preset.id, ownsEngine).catch(() => undefined)
                  }
                />
              </Row>
            ))}
          </Card>
          <View style={styles.historyHead}>
            <SectionTitle>{translate('trapsUi.sendHistory')}</SectionTitle>
            <Label tone="dim" size={11}>
              {translate('trapsUi.sessionOnly')}
            </Label>
          </View>
          {!history.length ? (
            <EmptyState
              title={translate('trapsUi.noSent')}
              hint={translate('trapsUi.noSentHint')}
            />
          ) : null}
        </>
      }
      renderItem={({ item }) => (
        <HistoryRow
          item={item}
          busy={busy}
          onRepeat={() => void repeatNotification(engine, item.request, ownsEngine)}
        />
      )}
      ListFooterComponent={<View style={{ height: 20 }} />}
    />
  );
}

function HistoryRow({
  item,
  busy,
  onRepeat,
}: {
  item: NotificationHistoryItem;
  busy: boolean;
  onRepeat: () => void;
}) {
  const translate = useTranslate();
  const t = useTheme();
  return (
    <View style={[styles.historyRow, { borderBottomColor: t.border }]}>
      <View style={{ flex: 1 }}>
        <Row>
          <Pill text={item.request.kind} color={item.error ? t.error : t.ok} />
          <Mono size={11}>{item.request.trapOid}</Mono>
        </Row>
        <Text style={{ color: item.error ? t.error : t.textDim, fontSize: 11, marginTop: 4 }}>
          {item.error ?? translate(item.result?.acknowledged ? 'trapsUi.acknowledged' : 'trapsUi.sent')} ·{' '}
          {'agentId' in item.request
            ? translate('trapsUi.savedAgentRef', { id: item.request.agentId })
            : `${item.request.target.host}:${item.request.target.port ?? 162}`}
        </Text>
      </View>
      <Button title={translate('trapsUi.sendAgain')} small variant="ghost" disabled={busy} onPress={onRepeat} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0 },
  tabBar: { flexDirection: 'row', paddingHorizontal: 8, borderBottomWidth: 1, gap: 4 },
  tab: {
    minHeight: 44,
    minWidth: 64,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 3,
    flexShrink: 1,
  },
  receive: { flex: 1, minHeight: 0, minWidth: 0 },
  bars: { paddingHorizontal: 8, paddingTop: 8, gap: 8, paddingBottom: 8 },
  statusBar: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  statusText: { fontSize: 13, fontWeight: '700' },
  options: { maxHeight: 220 },
  optionsContent: { gap: 8, paddingBottom: 4 },
  toolbarStack: { gap: 6 },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  search: {
    flexGrow: 1,
    flexBasis: 180,
    minWidth: 0,
    minHeight: 40,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  fill: { flex: 1, minHeight: 0 },
  hidden: { display: 'none' },
  filtersPanel: { flexGrow: 0, flexShrink: 1, maxHeight: '45%' },
  footer: { alignItems: 'center', padding: 8 },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 40,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderStartWidth: 3,
    borderStartColor: 'transparent',
  },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 52,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderStartWidth: 3,
  },
  compactMain: { flex: 1, minWidth: 0, gap: 3 },
  headText: { fontSize: 11, fontWeight: '800' },
  colTime: { width: 82 },
  colTrap: { flex: 1.5, minWidth: 0 },
  colSource: { flex: 1, minWidth: 0 },
  colVersion: { width: 52 },
  colVarbinds: { width: 62 },
  colSeverity: { width: 86, alignItems: 'flex-start' },
  clearAction: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  list: { flex: 1 },
  content: { padding: 12 },
  sendDesktopContent: { width: '100%', maxWidth: 980, alignSelf: 'center', padding: 18 },
  sendTopGrid: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  sendGridCard: { flex: 1, minWidth: 0 },
  card: { marginBottom: 12 },
  cardTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  receiverControls: { flexWrap: 'wrap', alignItems: 'center' },
  receiverAction: {
    justifyContent: 'flex-end',
    flexGrow: 0,
    flexShrink: 1,
    flexBasis: 120,
    minWidth: 120,
  },
  wrap: { flexWrap: 'wrap' },
  listHead: { justifyContent: 'space-between', paddingHorizontal: 4, paddingBottom: 6 },
  payloadHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  payloadList: { gap: 8, marginBottom: 10 },
  historyHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 6,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  capturePane: { flex: 1, minWidth: 0, minHeight: 0 },
  captureControls: { padding: 12, paddingBottom: 0 },
  captureToolStack: { gap: 8 },
  savedToolRow: { justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  ruleEditorCard: { gap: 8, marginTop: 8 },
  captureHead: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  captureList: { flex: 1 },
  trapSummaryRow: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  trapInspectorEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 36 },
  trapInspectorGlyph: { fontSize: 40, marginBottom: 12 },
  trapInspectorTitle: { fontSize: 17, fontWeight: '800' },
  trapInspectorHint: {
    fontSize: 12,
    lineHeight: 18,
    maxWidth: 360,
    textAlign: 'center',
    marginTop: 7,
  },
  trapDetail: { flex: 1, minWidth: 0, minHeight: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 },
  titleCopy: { flexGrow: 1, flexShrink: 1, flexBasis: 160, minWidth: 0 },
  trapDetailTitle: { fontSize: 18, fontWeight: '800' },
  trapDetailContent: { padding: 14, paddingBottom: 30 },
  trapMeta: { gap: 8, marginBottom: 2 },
  metaGrid: { flexDirection: 'row', flexWrap: 'wrap', borderWidth: 1, borderRadius: 8 },
  metaCell: { flexGrow: 1, flexBasis: 100, padding: 8, gap: 2 },
  varbindRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  varbindIndex: { width: 22 },
  varbindCell: { flex: 1, minWidth: 0 },
  varbindType: { width: 88 },
  varbindValue: { marginTop: 3 },
  trapVarbind: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 10 },
  rawPdu: { gap: 8, marginTop: 12 },
  rawHead: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    minHeight: 44,
    justifyContent: 'center',
  },
});
