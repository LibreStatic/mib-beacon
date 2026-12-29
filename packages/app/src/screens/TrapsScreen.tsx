import { sentenceCase } from '../sentence-case';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  ScrollView,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import {
  FocusPressable,
  a11yState,
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  Icon,
  IconButton,
  Label,
  ListRow,
  LtrText,
  Menu,
  Mono,
  PageHeader,
  Row,
  SearchField,
  Section,
  Select,
  StatusPill,
  Tabs,
  Text,
  useTheme,
  useHardwareBack,
  FocusFlatList,
  type StatusTone,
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
import { useResponsiveLayout } from '../responsive-context';
import { TRAP_SPLIT_MINIMUMS } from '../responsive-layout';
import type { Translate } from '../i18n/context';
import { serializeTraps, trapToNotificationPayload, trapVersionLabel } from '../trap-export';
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
const VARBIND_TABLE_MIN_WIDTH = 440;
/** Forms stop growing here, so lines stay readable on wide windows. */
const CONTENT_MAX_WIDTH = 980;
/** Below this window height (a phone held sideways) the bars shrink so the list stays usable. */
const SHORT_HEIGHT = 500;
/** The least height for the toolbar, a usable filter form and the list, one above the other. */
const FILTERS_AND_LIST_HEIGHT = 330;
/** A phone wraps the toolbar onto more lines. */
const PHONE_FILTERS_AND_LIST_HEIGHT = 430;
/** Windows taller than this ratio put the inspector under the list instead of beside it. */
const PORTRAIT_RATIO = 1.3;

type TrapSection = 'inbox' | 'rules' | 'users';

function newActionId(): string {
  const random = globalThis.crypto?.randomUUID?.();
  return `automation-${random ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`;
}

const nonEmpty = (values: string[]): string[] | undefined => {
  const kept = values.filter(Boolean);
  return kept.length ? kept : undefined;
};

const splitList = (text: string): string[] | undefined =>
  nonEmpty(text.split(',').map((value) => value.trim()));

const defaultRuleActions = (): AutomationAction[] => [actionDefaults('notify', newActionId())];

function severityTone(severity: TrapRecord['severity']): StatusTone {
  if (severity === 'critical') return 'critical';
  if (severity === 'warning') return 'warning';
  return severity === 'info' ? 'info' : 'neutral';
}

function SeverityPill({ severity }: { severity: TrapRecord['severity'] }) {
  const translate = useTranslate();
  return (
    <StatusPill
      tone={severityTone(severity)}
      label={translate(severity ? `trapsUi.severity_${severity}` : 'trapsUi.severityUnknown')}
    />
  );
}

export function TrapsScreen({ info }: { info: EngineInfo | null }) {
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const short = useWindowDimensions().height < SHORT_HEIGHT;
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
      keyboardAction('traps:show-inbox', translate('trapsUi.showInbox'), 'Traps', () =>
        showSection('inbox'),
      ),
      keyboardAction('traps:show-rules', translate('trapsUi.showRules'), 'Traps', () =>
        showSection('rules'),
      ),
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
  const tabs = (
    <Tabs
      label={translate('trapsUi.sections')}
      value={active}
      onChange={(id) =>
        id === 'send' ? useAppStore.getState().setTrapMode('send') : showSection(id as TrapSection)
      }
      tabs={[
        { key: 'inbox', label: translate('trapsUi.tabInbox'), icon: 'list' },
        { key: 'rules', label: translate('trapsUi.tabRules'), icon: 'filter' },
        { key: 'users', label: translate('trapsUi.tabUsers'), icon: 'users' },
        { key: 'send', label: translate('trapsUi.tabSend'), icon: 'send' },
      ]}
    />
  );
  return (
    <View style={styles.root}>
      <PageHeader title={translate('trapsUi.title')} actions={short ? tabs : undefined}>
        {short ? null : tabs}
      </PageHeader>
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
  const t = useTheme();
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [editingRule, setEditingRule] = useState<TrapRule | null>(null);
  const [editingConfirmedRule, setEditingConfirmedRule] = useState<TrapRule | null>(null);
  const [editingActions, setEditingActions] = useState<AutomationAction[]>([]);
  const [editingError, setEditingError] = useState<string | null>(null);
  const [editingConflict, setEditingConflict] = useState(false);
  // Text drafts, so typing separators or emptying a field never reshapes the stored lists.
  const [editingSources, setEditingSources] = useState('');
  const [editingTexts, setEditingTexts] = useState<string[]>(['']);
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
    setEditingSources((rule.condition.sourcePrefixes ?? []).join(', '));
    setEditingTexts(
      rule.condition.varbindSubstrings?.length ? [...rule.condition.varbindSubstrings] : [''],
    );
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
      condition: {
        ...editingRule.condition,
        sourcePrefixes: splitList(editingSources),
        varbindSubstrings: nonEmpty(editingTexts.map((value) => value.trim())),
      },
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
              ['error-reverted', 'uncertain', 'conflict'].includes(collection.phase)
                ? 'error'
                : 'dim'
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
        <Section title={translate('trapsUi.persistedFilters')} framed>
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
            <Button
              title={translate('trapsUi.apply')}
              small
              onPress={() => void executeAction('traps:apply-filter')}
            />
            <Button
              title={translate('trapsUi.reset')}
              small
              variant="ghost"
              onPress={() => void executeAction('traps:reset-filter')}
            />
          </Row>
          <Row style={styles.wrap}>
            <Field
              label={translate('trapsUi.savedFilterName')}
              value={filterName}
              onChangeText={setFilterName}
            />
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
        </Section>
      ) : null}
      {section === 'users' ? (
        <Section title={translate('trapsUi.usersTitle')} framed>
          <Field
            label={translate('trapsUi.userName')}
            value={userName}
            onChangeText={setUserName}
          />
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
              <View style={styles.grow}>
                <ListRow
                  icon="user"
                  title={translate('trapsUi.userSummary', {
                    name: user.name,
                    level: user.level,
                    auth: translate(user.hasAuthKey ? 'trapsUi.keyStored' : 'trapsUi.none'),
                    priv: translate(user.hasPrivKey ? 'trapsUi.keyStored' : 'trapsUi.none'),
                  })}
                  selected={selectedV3User?.name === user.name}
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
              </View>
              {controller.statusFor(`v3:remove:${user.name}`) ? (
                <Label tone="dim" size={12}>
                  {controller.statusFor(`v3:remove:${user.name}`)}
                </Label>
              ) : null}
              <Button
                title={translate('trapsUi.remove')}
                icon="delete"
                small
                variant="danger"
                disabled={blocked || Boolean(controller.statusFor(`v3:remove:${user.name}`))}
                onPress={() =>
                  void controller.removeV3User(user.name, ownsEngine).catch(() => undefined)
                }
              />
            </Row>
          ))}
        </Section>
      ) : null}
      {section === 'rules' ? (
        <>
          <Section title={translate('trapsUi.severityRules')} framed>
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
                  <View style={styles.rowActions}>
                    <Button
                      title={translate('trapsUi.edit')}
                      icon="edit"
                      small
                      variant="text"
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
                  </View>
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
              <View style={[styles.ruleEditor, { borderTopColor: t.components.divider }]}>
                <Text accessibilityRole="header" style={[styles.subheading, { color: t.text }]}>
                  {translate('trapsUi.editRule', { name: editingRule.name })}
                </Text>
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
                <Field
                  label={translate('trapsUi.sourcePrefixes')}
                  value={editingSources}
                  onChangeText={setEditingSources}
                />
                {editingTexts.map((text, index) => (
                  <Field
                    key={index}
                    label={translate('trapsUi.varbindSubstring')}
                    value={text}
                    onChangeText={(value) =>
                      setEditingTexts((current) =>
                        current.map((item, at) => (at === index ? value : item)),
                      )
                    }
                  />
                ))}
                <Field
                  label={translate('trapsUi.color')}
                  value={editingRule.actions.color ?? ''}
                  onChangeText={(color) =>
                    setEditingRule((current) =>
                      current
                        ? { ...current, actions: { ...current.actions, color: color || undefined } }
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
                  <Button
                    title={translate('trapsUi.cancel')}
                    small
                    variant="ghost"
                    onPress={cancelEditRule}
                  />
                </Row>
              </View>
            ) : null}
          </Section>
          <Section title={translate('trapsUi.newRule')} framed>
            <Field
              label={translate('trapsUi.ruleName')}
              value={ruleName}
              onChangeText={setRuleName}
            />
            <Field label={translate('trapsUi.oidGlob')} value={ruleOid} onChangeText={setRuleOid} />
            <Field
              label={translate('trapsUi.sourcePrefixes')}
              value={ruleSources}
              onChangeText={setRuleSources}
            />
            <Field
              label={translate('trapsUi.varbindSubstring')}
              value={ruleText}
              onChangeText={setRuleText}
            />
            <ChoiceField
              label={translate('trapsUi.severity')}
              value={ruleSeverity}
              options={SEVERITIES.map((severity) => ({
                value: severity,
                label: translate(`trapsUi.severity_${severity}`),
              }))}
              onChange={setRuleSeverity}
            />
            <Field
              label={translate('trapsUi.color')}
              value={ruleColor}
              onChangeText={setRuleColor}
            />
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
          </Section>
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
  // The trap shown beside the list before the user chose one. A phone does not open it.
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [query, setQuery] = useState<TrapQuery>(() => useAppStore.getState().trapQuery);
  const hasMore = useAppStore((s) => s.trapHasMore);
  const [receiveHeight, setReceiveHeight] = useState(0);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const viewport = useWindowDimensions();
  const [width, setWidth] = useState(0);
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
    setPreviewId(null);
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
  const phone = !supportsSplitView;
  const short = viewport.height < SHORT_HEIGHT;
  const selected = records.find((record) => record.id === selectedId) ?? null;
  // A phone inspecting one trap needs the whole height for it.
  const inspecting = phone && selected !== null && selectedId !== previewId;
  // A phone has room for one panel at a time; a rotated one shows it in the place of the list.
  const onePanel = phone || short;
  const filtersShown = filtersOpen && !inspecting && !(onePanel && optionsOpen);
  // The open keyboard and the packet console take height from the page, but not from the window.
  const cramped =
    short ||
    (receiveHeight > 0 &&
      receiveHeight < (phone ? PHONE_FILTERS_AND_LIST_HEIGHT : FILTERS_AND_LIST_HEIGHT));
  const panelReplacesList = !inspecting && cramped && (optionsOpen || filtersShown);
  const togglePanel = (panel: 'options' | 'filters') => {
    const open = panel === 'options' ? !optionsOpen : !filtersShown;
    const replaces = open && (onePanel || cramped);
    if (panel === 'options' || replaces) setOptionsOpen(panel === 'options' && open);
    if (panel === 'filters' || replaces) setFiltersOpen(panel === 'filters' && open);
  };
  // Tall windows (tablet portrait) read better with the inspector under the list.
  const portrait = viewport.height > viewport.width * PORTRAIT_RATIO && viewport.width < 900;
  const inbox = section === 'inbox';
  // Beside the list an empty inspector is wasted space: show the newest trap, without marking it read.
  const firstId = records[0]?.id ?? null;
  useEffect(() => {
    if (phone || !inbox || selected || !firstId) return;
    setSelectedId(firstId);
    setPreviewId(firstId);
  }, [phone, inbox, selected, firstId]);
  const table = listWidth >= TABLE_MIN_WIDTH;
  const varbindCount = listWidth >= VARBIND_COUNT_MIN_WIDTH;
  const counters = (
    <>
      <Text
        style={[styles.statusCount, phone ? styles.statusCountPhone : null, { color: t.textDim }]}
      >
        {translate('trapsUi.stored', { count: receiver.count ?? records.length })}
      </Text>
      <Text
        style={[styles.statusCount, phone ? styles.statusCountPhone : null, { color: t.textDim }]}
      >
        {translate('trapsUi.dropped', { count: receiver.drops ?? 0 })}
      </Text>
    </>
  );
  const receiverText = (
    <Text style={[styles.statusText, { color: t.text }]}>
      {receiverPending
        ? receiverPending === 'starting'
          ? translate('trapsUi.starting')
          : translate('trapsUi.stopping')
        : receiver.running
          ? translate('trapsUi.receivingOn', { port: receiver.port ?? '' })
          : translate('trapsUi.receiverStopped')}
    </Text>
  );
  const receiverStatus = (
    <View style={phone ? styles.receiverStatusPhone : styles.receiverStatus}>
      <Row style={phone ? styles.receiverControlsPhone : styles.receiverControls}>
        <View style={[styles.dot, { backgroundColor: receiver.running ? t.ok : t.textDim }]} />
        {phone ? (
          <View style={styles.receiverCopyPhone}>
            {receiverText}
            {short ? null : <View style={styles.receiverCounts}>{counters}</View>}
          </View>
        ) : (
          <>
            {receiverText}
            {short ? null : counters}
          </>
        )}
        <View style={phone ? null : styles.receiverAction}>
          <Button
            title={translate(receiver.running ? 'trapsUi.stop' : 'trapsUi.start')}
            icon={receiver.running ? 'stop' : 'play'}
            small
            variant={receiver.running ? 'quiet' : 'primary'}
            disabled={Boolean(receiverPending)}
            onPress={() => void executeAction('traps:toggle-receiver')}
          />
        </View>
        <IconButton
          icon="settings"
          label={translate('trapsUi.options')}
          expanded={optionsOpen}
          onPress={() => togglePanel('options')}
        />
      </Row>
    </View>
  );
  const listTools = (
    <View
      style={[
        styles.listTools,
        phone && !short
          ? styles.listToolsPhone
          : short
            ? styles.listToolsShort
            : styles.listToolsGrow,
      ]}
    >
      <SearchField
        style={phone && !short ? styles.searchPhone : styles.search}
        label={translate('trapsUi.searchPlaceholder')}
        placeholder={translate('trapsUi.searchPlaceholder')}
        value={query.search ?? ''}
        onChangeText={search}
        autoCapitalize="none"
      />
      <Select
        label={translate('trapsUi.severity')}
        hideLabel
        style={phone && !short ? styles.severityPhone : undefined}
        value={query.severity ?? 'all'}
        options={[
          { value: 'all' as const, label: translate('trapsUi.allSeverities') },
          ...SEVERITIES.map((severity) => ({
            value: severity,
            label: translate(`trapsUi.severity_${severity}`),
          })),
        ]}
        onChange={(severity) =>
          void applyQuery({
            ...query,
            severity: severity === 'all' ? undefined : severity,
          }).catch(() => undefined)
        }
      />
      <View style={styles.listButtons}>
        {phone ? (
          <Button
            icon="filter"
            variant="quiet"
            title={translate('trapsUi.filters')}
            small
            expanded={filtersShown}
            onPress={() => togglePanel('filters')}
          />
        ) : (
          <IconButton
            icon="filter"
            variant="quiet"
            label={translate('trapsUi.filters')}
            expanded={filtersShown}
            onPress={() => togglePanel('filters')}
          />
        )}
        <Menu
          label={translate('trapsUi.export')}
          icon="export"
          items={(['csv', 'json'] as const).map((format) => ({
            key: format,
            label: translate(format === 'csv' ? 'trapsUi.exportCsv' : 'trapsUi.exportJson'),
            disabled: !records.length,
            onPress: () => void executeAction(`traps:export-${format}`),
          }))}
          renderTrigger={
            phone
              ? (open, expanded) => (
                  <Button
                    icon="export"
                    variant="quiet"
                    title={translate('trapsUi.export')}
                    small
                    expanded={expanded}
                    onPress={open}
                  />
                )
              : undefined
          }
        />
      </View>
    </View>
  );
  const bars = (
    <View style={[styles.bars, cramped && optionsOpen ? styles.shortBars : null]}>
      <View style={[styles.toolbar, { borderColor: t.components.divider, backgroundColor: t.bg }]}>
        {receiverStatus}
        {listTools}
      </View>
      {err ? (
        <Label tone="error" size={12}>
          {err}
        </Label>
      ) : null}
      {receiver.degraded ? (
        <Label tone="warn" size={12}>
          {translate('snmp.receiverIpv4Only')}
        </Label>
      ) : null}
      {optionsOpen ? (
        <ScrollView
          style={[
            styles.options,
            cramped ? styles.shortOptions : null,
            { borderColor: t.components.divider },
          ]}
          contentContainerStyle={styles.optionsContent}
          keyboardShouldPersistTaps="handled"
        >
          {short ? <Row style={styles.wrap}>{counters}</Row> : null}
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
          <Label tone="dim" size={12}>
            {translate('trapsUi.portHint', { bound: receiver.transports?.join(' + ') || '—' })}
          </Label>
        </ScrollView>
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
  const onLayout = (event: LayoutChangeEvent) => {
    setWidth(event.nativeEvent.layout.width);
    setReceiveHeight(event.nativeEvent.layout.height);
  };
  const removeRecord = (id: string) =>
    void runRecordMutation(id, () => deleteTrap(engine, id, ownsEngine)).catch(() => undefined);
  const deleteAll = records.length ? (
    <View style={[styles.listFoot, { borderTopColor: t.components.divider }]}>
      <Text
        style={[styles.statusCount, phone ? styles.statusCountPhone : null, { color: t.textDim }]}
      >
        {translate('trapsUi.loaded', { count: records.length })}
      </Text>
      <Button
        title={
          clearPending
            ? translate('trapsUi.clearing')
            : pendingRecordIds.length
              ? translate('trapsUi.recordPending')
              : translate('trapsUi.clearCaptured')
        }
        accessibilityLabel={
          pendingRecordIds.length && !clearPending ? translate('trapsUi.clearBlocked') : undefined
        }
        icon="delete"
        small
        variant="danger"
        disabled={clearPending || pendingRecordIds.length > 0}
        onPress={() => void executeAction('traps:clear-capture')}
      />
    </View>
  ) : null;
  const list = (
    <View
      style={[styles.capturePane, { borderColor: t.components.divider }]}
      onLayout={(event) => setListWidth(event.nativeEvent.layout.width)}
    >
      <FocusFlatList
        style={styles.captureList}
        // The header scrolls with the rows' width, so columns stay aligned.
        stickyHeaderIndices={table && records.length ? [0] : undefined}
        ListHeaderComponent={
          table && records.length ? (
            <View
              style={[
                styles.tableRow,
                {
                  backgroundColor: t.components.table.headerBackground,
                  borderBottomColor: t.components.divider,
                },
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
                    <Text
                      numberOfLines={1}
                      style={[styles.headText, { color: t.components.table.headerForeground }]}
                    >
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
          <>
            {hasMore ? (
              <View style={styles.footer}>
                <Button
                  title={translate('trapsUi.loadMore')}
                  small
                  variant="text"
                  onPress={() => void loadMore().catch(() => undefined)}
                />
              </View>
            ) : null}
            {short ? deleteAll : null}
          </>
        }
        ListEmptyComponent={
          <EmptyState
            icon="flag"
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
      {short ? null : deleteAll}
    </View>
  );
  const inspector = selected ? (
    <TrapDetail
      rec={selected}
      disabled={clearPending}
      pending={pendingRecordIds.includes(selected.id)}
      onBack={inbox && inspecting ? () => setSelectedId(null) : undefined}
      onDelete={() => removeRecord(selected.id)}
      onMark={(read) =>
        runRecordMutation(selected.id, () => markTrapRead(engine, selected.id, read, ownsEngine))
      }
    />
  ) : (
    <TrapInspectorEmpty />
  );
  return (
    <View style={styles.receive} onLayout={onLayout}>
      {inbox && !inspecting ? bars : null}
      {/* Mounted once for every section, so drafts survive switching tabs. */}
      <ScrollView
        style={
          !inbox || (filtersShown && cramped)
            ? styles.fill
            : filtersShown
              ? styles.filtersPanel
              : styles.hidden
        }
        contentContainerStyle={[
          styles.captureControls,
          width > CONTENT_MAX_WIDTH ? styles.readable : null,
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {toolsCard}
      </ScrollView>
      <View
        style={
          !inbox || panelReplacesList
            ? styles.hidden
            : [styles.panes, cramped || optionsOpen ? null : styles.tallPanes]
        }
      >
        {short ? (
          // Fixed halves: there is no room to resize, and both panes must keep a width. One pane at
          // a time when the packet console takes the width, without losing the scroll positions.
          <View style={styles.shortPanes}>
            <View style={inspecting ? styles.hidden : styles.pane}>{list}</View>
            <View style={phone && !inspecting ? styles.hidden : styles.pane}>{inspector}</View>
          </View>
        ) : (
          <ContainerAwareSplitWorkspace
            workspace="traps"
            {...TRAP_SPLIT_MINIMUMS}
            minPrimary={260}
            minSecondary={300}
            splitEnabled={supportsSplitView && !portrait}
            preservePrimary
            stackOnFallback={Boolean(selected)}
            inactivePane={phone ? (inspecting ? 'secondary' : 'primary') : undefined}
            primary={list}
            secondary={inspector}
          />
        )}
      </View>
    </View>
  );
}

function TrapInspectorEmpty() {
  const translate = useTranslate();
  const t = useTheme();
  return (
    <View style={[styles.trapDetail, styles.surface, { borderColor: t.components.divider }]}>
      <EmptyState
        icon="flag"
        title={translate('trapsUi.selectNotification')}
        hint={translate('trapsUi.selectNotificationHint')}
      />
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
  const foreground = selected ? t.components.selected.foreground : t.text;
  const muted = selected ? t.components.selected.mutedForeground : t.textDim;
  const nameText = (
    <Text
      style={[styles.rowName, { color: foreground, fontWeight: rec.readAt ? '400' : '700' }]}
      numberOfLines={1}
    >
      {rec.readAt ? '' : <Text style={{ color: rec.color ?? t.accent }}>● </Text>}
      {name}
    </Text>
  );
  const cell = [styles.cellText, { color: foreground }];
  return (
    <FocusPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={translate('trapsUi.inspect', { name: name, source: rec.sourceAddress })}
      {...a11yState({ selected })}
      style={(state) => [
        table ? styles.tableRow : styles.compactRow,
        {
          backgroundColor: selected
            ? t.components.selected.background
            : (state as { hovered?: boolean }).hovered || state.pressed
              ? t.components.hover.background
              : t.bg,
          borderBottomColor: t.components.divider,
          borderStartColor: selected ? t.components.selected.border : 'transparent',
        },
      ]}
    >
      {table ? (
        <>
          <View style={styles.colTime}>
            <Text style={cell} numberOfLines={1}>
              {time}
            </Text>
          </View>
          <View style={styles.colTrap}>{nameText}</View>
          <View style={styles.colSource}>
            <Text style={cell} numberOfLines={1}>
              {rec.sourceAddress}
            </Text>
          </View>
          <View style={styles.colVersion}>
            <Text style={cell}>{trapVersionLabel(rec.version)}</Text>
          </View>
          {varbindCount ? (
            <View style={styles.colVarbinds}>
              <Text style={cell}>{rec.varbinds.length}</Text>
            </View>
          ) : null}
          <View style={styles.colSeverity}>
            <SeverityPill severity={rec.severity} />
          </View>
        </>
      ) : (
        <>
          <Icon name="file" color={selected ? foreground : t.accent} />
          <View style={styles.compactMain}>
            {nameText}
            <Text style={[styles.rowMeta, { color: muted }]} numberOfLines={1}>
              {time} · {rec.sourceAddress} · {trapVersionLabel(rec.version)}
            </Text>
          </View>
          <SeverityPill severity={rec.severity} />
        </>
      )}
    </FocusPressable>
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
  useHardwareBack(onBack);
  const [width, setWidth] = useState(0);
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
    [translate('trapsUi.colVersion'), trapVersionLabel(rec.version)],
    [translate('trapsUi.received'), new Date(rec.receivedAt).toLocaleString()],
  ];
  const headCell = [styles.headText, { color: t.components.table.headerForeground }];
  return (
    <View
      style={[
        styles.trapDetail,
        styles.surface,
        { borderColor: t.components.divider, backgroundColor: t.bg },
      ]}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      <FlatList
        // Tab skips the rows that Android detaches while they are off the screen.
        removeClippedSubviews={false}
        contentContainerStyle={styles.trapDetailContent}
        data={rec.varbinds}
        keyExtractor={(vb, index) => `${vb.oid}-${index}`}
        ListHeaderComponent={
          <View style={styles.trapMeta}>
            {onBack ? (
              <Row>
                <Button
                  title={translate('trapsUi.back')}
                  icon="arrow-left"
                  small
                  variant="text"
                  onPress={onBack}
                />
              </Row>
            ) : null}
            {/* The title has its own row, so actions can never squeeze it. */}
            <View style={styles.titleRow}>
              <View style={styles.titleCopy}>
                <Text
                  accessibilityRole="header"
                  style={[styles.trapDetailTitle, { color: t.accent }]}
                >
                  {rec.trapName ?? rec.trapOid ?? translate('trapsUi.kindTrap')}
                </Text>
                <Text style={[styles.rowMeta, { color: t.textDim }]}>
                  {translate('trapsUi.subtitle', {
                    version: trapVersionLabel(rec.version),
                    kind: translate(
                      rec.pduType === 166 ? 'trapsUi.kindInform' : 'trapsUi.kindTrap',
                    ),
                  })}
                </Text>
              </View>
              <SeverityPill severity={rec.severity} />
            </View>
            <Row style={styles.wrap}>
              <Button
                title={translate('trapsUi.replay')}
                icon="send"
                small
                variant="quiet"
                onPress={replay}
              />
              <Button
                title="JSON"
                icon="download"
                small
                variant="text"
                onPress={() => share('json')}
              />
              <Button
                title={translate('trapsUi.textFormat')}
                icon="download"
                small
                variant="text"
                onPress={() => share('text')}
              />
              <Button
                title={
                  pending
                    ? translate('trapsUi.updating')
                    : rec.readAt
                      ? translate('trapsUi.unread')
                      : translate('trapsUi.read')
                }
                icon={rec.readAt ? 'eye-off' : 'eye'}
                small
                variant="text"
                disabled={disabled || pending}
                onPress={() => void onMark(!rec.readAt).catch(() => undefined)}
              />
              <Button
                title={translate('trapsUi.remove')}
                icon="delete"
                small
                variant="danger"
                disabled={disabled || pending}
                onPress={onDelete}
              />
            </Row>
            <View style={[styles.metaGrid, { borderColor: t.components.divider }]}>
              {meta.map(([label, value]) => (
                <View key={label} style={styles.metaCell}>
                  <Text style={[styles.rowMeta, { color: t.textDim }]}>{label}</Text>
                  <LtrText style={[styles.metaValue, { color: t.text }]}>{value}</LtrText>
                </View>
              ))}
            </View>
            {rec.trapOid ? (
              <Mono dim size={12}>
                {rec.trapOid}
              </Mono>
            ) : null}
            {rec.trapOid && !rec.trapName ? <OidLookupPanel oid={rec.trapOid} compact /> : null}
            {rec.trapDescription ? (
              <Text style={{ color: t.textDim }}>
                {rec.trapDescription.replace(/\s+/g, ' ').trim()}
              </Text>
            ) : null}
            {rec.parseError ? <Label tone="error">{rec.parseError}</Label> : null}
            {rec.missingObjects?.length ? (
              <Label tone="error">
                {translate('trapsUi.missingObjects', { list: rec.missingObjects.join(', ') })}
              </Label>
            ) : null}
            {rec.extraObjects?.length ? (
              <Label tone="dim">
                {translate('trapsUi.extraVarbinds', { list: rec.extraObjects.join(', ') })}
              </Label>
            ) : null}
            <Text accessibilityRole="header" style={[styles.subheading, { color: t.text }]}>
              {translate('trapsUi.varbindsCount', { count: rec.varbinds.length })}
            </Text>
            {table ? (
              <View
                style={[
                  styles.varbindRow,
                  {
                    backgroundColor: t.components.table.headerBackground,
                    borderTopColor: t.components.divider,
                  },
                ]}
              >
                <Text style={[styles.varbindIndex, headCell]}>#</Text>
                <Text style={[styles.varbindObject, headCell]}>
                  {translate('trapsUi.name')} / {translate('trapsUi.oid')}
                </Text>
                <Text style={[styles.varbindType, headCell]}>{translate('trapsUi.type')}</Text>
                <Text style={[styles.varbindCell, headCell]}>{translate('trapsUi.value')}</Text>
              </View>
            ) : null}
          </View>
        }
        ListFooterComponent={
          rec.rawPduHex ? (
            <View style={styles.rawPdu}>
              <Section title={translate('trapsUi.rawPdu')} collapsible defaultOpen={false} framed>
                <Mono dim size={12}>
                  {rec.rawPduHex}
                </Mono>
              </Section>
            </View>
          ) : null
        }
        renderItem={({ item, index }) => {
          const value = item.isError ? item.errorText : String(item.formattedValue ?? item.value);
          const valueColor = { color: item.isError ? t.error : t.text, fontSize: 13 };
          return table ? (
            <View style={[styles.varbindRow, { borderTopColor: t.components.divider }]}>
              <Text style={[styles.varbindIndex, styles.cellText, { color: t.textDim }]}>
                {index + 1}
              </Text>
              <View style={styles.varbindObject}>
                {item.name ? (
                  <LtrText style={[styles.cellText, { color: t.text }]}>{item.name}</LtrText>
                ) : null}
                <Mono dim={Boolean(item.name)} size={12}>
                  {item.oid}
                </Mono>
                {item.name ? null : <OidLookupPanel oid={item.oid} compact />}
              </View>
              <Text style={[styles.varbindType, styles.rowMeta, { color: t.textDim }]}>
                {item.typeName}
              </Text>
              <Text style={[styles.varbindCell, valueColor]}>{value}</Text>
            </View>
          ) : (
            <View style={[styles.trapVarbind, { borderTopColor: t.components.divider }]}>
              <Mono size={12}>{item.name ?? item.oid}</Mono>
              {item.name ? (
                <Mono dim size={11}>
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
  const { supportsSplitView } = useResponsiveLayout();
  const t = useTheme();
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
      // Tab skips the rows that Android detaches while they are off the screen.
      removeClippedSubviews={false}
      style={styles.list}
      contentContainerStyle={[styles.content, supportsSplitView ? styles.sendDesktopContent : null]}
      data={history}
      keyExtractor={(item) => item.id}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <>
          <Section
            title={translate('trapsUi.craft')}
            actions={<StatusPill tone="info" label={sentenceCase(form.kind)} />}
            framed
            style={styles.card}
          >
            <Label tone="dim" size={13}>
              {destinationSummary}
            </Label>
            <Mono dim size={11}>
              {form.trapOid || translate('trapsUi.noTrapOid')} ·{' '}
              {translate('trapsUi.varbindTotal', { count: form.varbinds.length })}
            </Mono>
            <Row>
              <Button
                title={busy ? translate('trapsUi.transmitting') : translate('trapsUi.composeTrap')}
                icon="send"
                disabled={busy}
                onPress={() => void executeAction('traps:compose')}
              />
            </Row>
            {error ? <Label tone="error">{error}</Label> : null}
          </Section>
          <Section title={translate('trapsUi.presets')} framed style={styles.card}>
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
              <Field
                label={translate('trapsUi.presetName')}
                value={presetName}
                onChangeText={setPresetName}
              />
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
              <Label tone="dim">{translate('trapsUi.presetNeedsAgent')}</Label>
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
          </Section>
          <View style={styles.historyHead}>
            <Text accessibilityRole="header" style={[styles.subheading, { color: t.text }]}>
              {translate('trapsUi.sendHistory')}
            </Text>
            <Label tone="dim" size={12}>
              {translate('trapsUi.sessionOnly')}
            </Label>
          </View>
          {!history.length ? (
            <EmptyState
              icon="history"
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
          <StatusPill tone={item.error ? 'danger' : 'success'} label={item.request.kind} />
          <Mono size={11}>{item.request.trapOid}</Mono>
        </Row>
        <Text style={{ color: item.error ? t.error : t.textDim, fontSize: 12, marginTop: 4 }}>
          {item.error ??
            translate(item.result?.acknowledged ? 'trapsUi.acknowledged' : 'trapsUi.sent')}{' '}
          ·{' '}
          {'agentId' in item.request
            ? translate('trapsUi.savedAgentRef', { id: item.request.agentId })
            : `${item.request.target.host}:${item.request.target.port ?? 162}`}
        </Text>
      </View>
      <Button
        title={translate('trapsUi.sendAgain')}
        icon="refresh"
        small
        variant="ghost"
        disabled={busy}
        onPress={onRepeat}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexShrink: 1, minHeight: 0 },
  receive: { flex: 1, flexShrink: 1, minHeight: 0, minWidth: 0 },
  bars: { padding: 8, gap: 8 },
  shortBars: { flexShrink: 1, minHeight: 0 },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    columnGap: 16,
    rowGap: 4,
  },
  receiverStatus: { flexShrink: 1, maxWidth: '100%' },
  receiverControls: { flexWrap: 'wrap', alignItems: 'center', columnGap: 12 },
  receiverStatusPhone: { width: '100%' },
  receiverControlsPhone: { alignItems: 'center', gap: 8 },
  receiverCopyPhone: { flex: 1, minWidth: 0, gap: 2 },
  receiverCounts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 },
  receiverAction: {
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
    flexGrow: 0,
    flexShrink: 1,
    // Not a basis: the row would measure its content without it, and wrap Options onto a new line.
    flexBasis: 'auto',
    width: 120,
  },
  listTools: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, minWidth: 0 },
  listButtons: { flexDirection: 'row', gap: 8 },
  // Wide enough for all the tools on one line; otherwise the whole group moves below the status.
  // Widths instead of a basis: Yoga keeps the old basis when a rotation changes the style.
  listToolsGrow: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', width: 460 },
  listToolsPhone: { width: '100%' },
  searchPhone: { width: '100%' },
  severityPhone: { flexGrow: 1, flexShrink: 1, flexBasis: 110, minWidth: 0 },
  listToolsShort: { flexGrow: 1, flexBasis: 'auto', width: 300 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  statusText: { fontSize: 14, fontWeight: '600' },
  statusCount: { fontSize: 13 },
  statusCountPhone: { fontSize: 12 },
  options: { maxHeight: 220, borderWidth: 1, borderRadius: 8 },
  shortOptions: { flexShrink: 1, minHeight: 0 },
  optionsContent: { gap: 8, padding: 8 },
  search: { flexGrow: 1, flexBasis: 'auto', width: 150, minWidth: 0 },
  fill: { flex: 1, flexShrink: 1, minHeight: 0 },
  panes: { flex: 1, flexShrink: 1, minHeight: 0, paddingHorizontal: 8, paddingBottom: 8 },
  // The filters give way first, so that the list stays in view above them.
  tallPanes: { minHeight: 160 },
  shortPanes: { flex: 1, flexShrink: 1, minHeight: 0, flexDirection: 'row', gap: 8 },
  pane: { flex: 1, flexShrink: 1, minWidth: 0, minHeight: 0 },
  hidden: { display: 'none' },
  filtersPanel: { flexGrow: 0, flexShrink: 1, maxHeight: '45%' },
  readable: { width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' },
  footer: { alignItems: 'center', padding: 8 },
  listFoot: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderTopWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderStartWidth: 3,
    borderStartColor: 'transparent',
  },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 56,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderStartWidth: 3,
  },
  compactMain: { flex: 1, minWidth: 0, gap: 2 },
  rowName: { fontSize: 14 },
  rowMeta: { fontSize: 12 },
  cellText: { fontSize: 13 },
  headText: { fontSize: 13, fontWeight: '600' },
  subheading: { fontSize: 16, fontWeight: '600' },
  colTime: { width: 84 },
  colTrap: { flex: 1.5, minWidth: 0 },
  colSource: { flex: 1, minWidth: 0 },
  colVersion: { width: 56 },
  colVarbinds: { width: 66 },
  colSeverity: { width: 92, alignItems: 'flex-start' },
  list: { flex: 1 },
  content: { padding: 12 },
  sendDesktopContent: { width: '100%', maxWidth: 980, alignSelf: 'center', padding: 18 },
  card: { marginBottom: 12 },
  grow: { flex: 1, minWidth: 0 },
  rowActions: { flexDirection: 'row', gap: 8, marginStart: 'auto' },
  wrap: { flexWrap: 'wrap' },
  historyHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 8,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  capturePane: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    minHeight: 0,
    borderWidth: 1,
    borderRadius: 8,
    overflow: 'hidden',
  },
  captureControls: { padding: 8, gap: 8 },
  captureToolStack: { gap: 12 },
  savedToolRow: { justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  ruleEditor: { gap: 8, marginTop: 8, paddingTop: 12, borderTopWidth: 1 },
  captureList: { flex: 1 },
  surface: { borderWidth: 1, borderRadius: 8 },
  trapDetail: { flex: 1, flexShrink: 1, minWidth: 0, minHeight: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 },
  titleCopy: { flexGrow: 1, flexShrink: 1, flexBasis: 160, minWidth: 0 },
  trapDetailTitle: { fontSize: 20, fontWeight: '700' },
  trapDetailContent: { padding: 12, paddingBottom: 24 },
  trapMeta: { gap: 8 },
  metaGrid: { flexDirection: 'row', flexWrap: 'wrap', borderTopWidth: 1, borderBottomWidth: 1 },
  metaCell: { flexGrow: 1, flexBasis: 120, paddingVertical: 8, paddingEnd: 8, gap: 2 },
  metaValue: { fontSize: 14, fontWeight: '600' },
  varbindRow: {
    flexDirection: 'row',
    gap: 8,
    padding: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  varbindIndex: { width: 22 },
  varbindCell: { flex: 1, minWidth: 0 },
  varbindObject: { flex: 2, minWidth: 0 },
  varbindType: { width: 72 },
  varbindValue: { marginTop: 3 },
  trapVarbind: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 10 },
  rawPdu: { marginTop: 12 },
});
