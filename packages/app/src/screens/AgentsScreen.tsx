import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  Card,
  Chip,
  Dialog,
  Field,
  Label,
  Mono,
  Pill,
  Row,
  SectionTitle,
  SegmentedControl,
  Text,
  useTheme,
} from '@mibbeacon/ui';
import type { AgentProfile, AgentTestResult, EngineInfo } from '@mibbeacon/core/client';
import { useEngine, useEngineOwnership } from '../engine-context';
import {
  deleteAgentProfile,
  refreshAgentGroups,
  refreshAgentProfiles,
  saveAgentProfile,
  testAgentProfile,
} from '../actions';
import { useAppStore } from '../store';
import { useResponsiveLayout } from '../responsive-context';
import { WorkspaceHeader } from '../components/WorkspaceHeader';
import { AgentProfileDialog } from '../components/AgentProfileDialog';
import { agentDraftFromEditor, editAgentProfile, EMPTY_AGENT_EDITOR } from '../agent-profile-form';
import {
  agentCollectionStatusText,
  agentPersistentCollectionsController,
} from '../agent-persistent-collections';
import {
  useRegisteredActionDispatcher,
  useRegisteredCatalogActions,
} from '../action-registry-react';
import { keyboardAction } from '../keyboard-action-catalog';
import { useTranslate } from '../i18n/context';

type AgentManagementSection = 'profiles' | 'groups';

export function AgentsScreen({ info }: { info: EngineInfo | null }) {
  const translate = useTranslate();
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  const { mode } = useResponsiveLayout();
  const profiles = useAppStore((state) => state.agentProfiles);
  const groups = useAppStore((state) => state.agentGroups);
  const [managementSection, setManagementSection] = useState<AgentManagementSection>('profiles');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editor, setEditor] = useState(EMPTY_AGENT_EDITOR);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorBusy, setEditorBusy] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<AgentProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [testState, setTestState] = useState<{
    profileId: string;
    result: AgentTestResult | null;
    error: string | null;
  } | null>(null);
  const [groupName, setGroupName] = useState('');
  const [groupMembers, setGroupMembers] = useState<string[]>([]);
  const collections = agentPersistentCollectionsController(engine, ownsEngine);
  const collectionState = useSyncExternalStore(
    collections.subscribe,
    collections.snapshot,
    collections.snapshot,
  );
  const reportActionError = useCallback((message: string) => setError(message), []);
  const dispatchAction = useRegisteredActionDispatcher(reportActionError);
  const canAcknowledgeRecovery =
    collectionState.phase === 'error-reverted' ||
    collectionState.phase === 'conflict' ||
    (collectionState.phase === 'uncertain' && collectionState.canAcknowledgeUncertainty === true);
  const collectionBlocked = [
    'queued',
    'updating',
    'error-reverted',
    'uncertain',
    'conflict',
  ].includes(collectionState.phase);

  const refreshGroups = useCallback(
    () => refreshAgentGroups(engine, ownsEngine),
    [engine, ownsEngine],
  );
  useEffect(() => {
    void refreshAgentProfiles(engine, ownsEngine).catch(() => undefined);
    void refreshGroups().catch(() => undefined);
  }, [engine, ownsEngine, refreshGroups]);

  const reset = useCallback(() => {
    setEditingId(null);
    setEditor(EMPTY_AGENT_EDITOR);
    setError(null);
  }, []);
  const openCreate = useCallback(() => {
    reset();
    setEditorOpen(true);
  }, [reset]);
  const agentActions = useMemo(
    () => [
      keyboardAction('agents:refresh', translate('agentsUi.refreshAgents'), 'Agents', () =>
        Promise.all([refreshAgentProfiles(engine, ownsEngine), refreshGroups()]).then(
          () => undefined,
        ),
      ),
      keyboardAction('agents:new-profile', translate('agentsUi.createProfile'), 'Agents', openCreate, {
        enabled: collectionBlocked
          ? { value: false, reason: translate('agentsUi.storageNotReady') }
          : { value: true },
        glyph: '+',
      }),
      keyboardAction('agents:show-profiles', translate('agentsUi.showProfiles'), 'Agents', () =>
        setManagementSection('profiles'),
      ),
      keyboardAction('agents:show-groups', translate('agentsUi.showGroups'), 'Agents', () =>
        setManagementSection('groups'),
      ),
      keyboardAction(
        'agents:reconcile',
        translate('agentsUi.reconcileState'),
        'Agents',
        () => collections.reconcile(),
        {
          enabled: ['uncertain', 'conflict'].includes(collectionState.phase)
            ? { value: true }
            : { value: false, reason: translate('agentsUi.noReconcile') },
        },
      ),
      keyboardAction(
        'agents:retry',
        translate('agentsUi.retryChange'),
        'Agents',
        () => collections.retryFailed(),
        {
          enabled:
            collectionState.phase === 'error-reverted' && collectionState.retryable
              ? { value: true }
              : { value: false, reason: translate('agentsUi.noRetry') },
        },
      ),
      keyboardAction(
        'agents:acknowledge',
        translate('agentsUi.acknowledgeError'),
        'Agents',
        () => {
          if (collectionState.phase === 'uncertain') collections.acknowledgeUncertainty();
          else collections.acknowledge();
        },
        {
          enabled: canAcknowledgeRecovery
            ? { value: true }
            : { value: false, reason: translate('agentsUi.noAcknowledge') },
        },
      ),
    ],
    [
      canAcknowledgeRecovery,
      collectionBlocked,
      collectionState,
      collections,
      engine,
      openCreate,
      ownsEngine,
      refreshGroups,
      translate,
    ],
  );
  useRegisteredCatalogActions('agents', agentActions);
  const closeEditor = () => {
    setEditorOpen(false);
    reset();
  };

  const save = async () => {
    if (collectionBlocked) return;
    setEditorBusy(true);
    setError(null);
    try {
      const draft = agentDraftFromEditor(editor);
      const outcome = await saveAgentProfile(engine, editingId, draft, ownsEngine);
      if (!ownsEngine()) return;
      const state = useAppStore.getState();
      state.pushToast({
        tone: 'success',
        message: editingId ? translate('agentsUi.profileSaved') : translate('agentsUi.profileCreated'),
      });
      closeEditor();
      if (outcome.refreshError) {
        state.pushToast({
          tone: 'warn',
          message:
            translate('agentsUi.savedNotRefreshed'),
        });
      }
    } catch (caught) {
      if (!ownsEngine()) return;
      setEditor((current) => ({ ...current, community: '', authKey: '', privKey: '' }));
      const originalMessage = caught instanceof Error ? caught.message : String(caught);
      let message = editingId
        ? originalMessage
        : translate('agentsUi.createUnconfirmed', { message: originalMessage });
      if (editingId) {
        try {
          await collections.reconcile();
          if (!ownsEngine()) return;
          const confirmed = collections
            .snapshot()
            .profiles.find((profile) => profile.id === editingId);
          if (confirmed) {
            setEditor(editAgentProfile(confirmed));
            message = translate('agentsUi.restoredProfile', { message: originalMessage });
          } else {
            closeEditor();
            message = translate('agentsUi.profileGone', { message: originalMessage });
          }
        } catch {
          if (!ownsEngine()) return;
          message = translate('agentsUi.saveUnconfirmed', { message: originalMessage });
        }
      }
      if (!ownsEngine()) return;
      setError(message);
      useAppStore.getState().pushToast({ tone: 'error', message });
    } finally {
      if (ownsEngine()) setEditorBusy(false);
    }
  };

  const runTest = async (id: string) => {
    setTestingId(id);
    setTestState(null);
    try {
      const { result, refreshError } = await testAgentProfile(engine, id, ownsEngine);
      if (!ownsEngine()) return;
      setTestState({ profileId: id, result, error: null });
      if (refreshError) {
        useAppStore.getState().pushToast({
          tone: 'warn',
          message: translate('agentsUi.testNotRefreshed'),
        });
      }
    } catch (caught) {
      if (!ownsEngine()) return;
      const detail = caught as { message?: string; hint?: string };
      setTestState({
        profileId: id,
        result: null,
        error: `${detail.message ?? String(caught)}${detail.hint ? ` — ${detail.hint}` : ''}`,
      });
    } finally {
      if (ownsEngine()) setTestingId(null);
    }
  };

  const confirmDeleteProfile = async (profile: AgentProfile) => {
    setDeletingId(profile.id);
    let message: string | null = null;
    let refreshWarning = false;
    try {
      const outcome = await deleteAgentProfile(engine, profile.id, ownsEngine);
      if (!ownsEngine()) return;
      refreshWarning = outcome.refreshErrors.length > 0;
    } catch (caught) {
      if (!ownsEngine()) return;
      const originalMessage = caught instanceof Error ? caught.message : String(caught);
      message = translate('agentsUi.deleteUnconfirmed', { message: originalMessage });
      await Promise.allSettled([refreshAgentProfiles(engine, ownsEngine), refreshGroups()]);
      if (!ownsEngine()) return;
      if (!useAppStore.getState().agentProfiles.some(({ id }) => id === profile.id)) {
        message = null;
      }
    } finally {
      if (ownsEngine()) setDeletingId(null);
    }

    if (!ownsEngine()) return;
    if (message) {
      useAppStore.getState().pushToast({ tone: 'error', message });
      return;
    }
    if (useAppStore.getState().selectedAgentId === profile.id) {
      useAppStore.getState().selectAgentProfile(null);
    }
    if (editingId === profile.id) closeEditor();
    if (testState?.profileId === profile.id) setTestState(null);
    setDeleteCandidate(null);
    useAppStore.getState().pushToast({ tone: 'success', message: translate('agentsUi.profileDeleted') });
    if (refreshWarning) {
      useAppStore.getState().pushToast({
        tone: 'warn',
        message: translate('agentsUi.deletedNotRefreshed'),
      });
    }
  };

  const remove = (profile: AgentProfile) => setDeleteCandidate(profile);

  const compact = mode === 'compact';
  const showProfiles = !compact || managementSection === 'profiles';
  const showGroups = !compact || managementSection === 'groups';

  return (
    <View style={styles.root}>
      <WorkspaceHeader
        title={translate('agentsUi.agents')}
        subtitle={translate('agentsUi.subtitle')}
        actions={<Pill text={translate('agentsUi.savedCount', { count: profiles.length })} color={t.accent} />}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <View accessibilityLiveRegion="polite">
          <Label
            tone={
              collectionState.phase === 'error-reverted' || collectionState.phase === 'conflict'
                ? 'error'
                : 'dim'
            }
          >
            {['ready', 'confirmed', 'idle'].includes(collectionState.phase)
              ? ''
              : agentCollectionStatusText(collectionState)}
          </Label>
        </View>
        {['error-reverted', 'uncertain', 'conflict'].includes(collectionState.phase) ? (
          <Row style={styles.wrap}>
            <Button
              title={translate('agentsUi.reconcile')}
              small
              variant="ghost"
              onPress={() => void dispatchAction('agents:reconcile')}
            />
            {collectionState.phase === 'error-reverted' && collectionState.retryable ? (
              <Button title={translate('agentsUi.retry')} small onPress={() => void dispatchAction('agents:retry')} />
            ) : null}
            {collectionState.phase === 'uncertain' && collectionState.canAcknowledgeUncertainty ? (
              <Button
                title={translate('agentsUi.acknowledgeUncertainty')}
                small
                variant="ghost"
                onPress={() => void dispatchAction('agents:acknowledge')}
              />
            ) : collectionState.phase !== 'uncertain' ? (
              <Button
                title={translate('agentsUi.acknowledge')}
                small
                variant="ghost"
                onPress={() => void dispatchAction('agents:acknowledge')}
              />
            ) : null}
          </Row>
        ) : null}
        {compact ? (
          <SegmentedControl
            label={translate('agentsUi.section')}
            value={managementSection}
            options={[
              {
                value: 'profiles',
                label: translate('agentsUi.profilesCount', { total: profiles.length }),
              },
              { value: 'groups', label: translate('agentsUi.groupsCount', { total: groups.length }) },
            ]}
            onChange={(section) =>
              void dispatchAction(
                section === 'profiles' ? 'agents:show-profiles' : 'agents:show-groups',
              )
            }
          />
        ) : null}
        {showProfiles ? (
          <Card style={styles.card}>
            <View style={styles.heading}>
              <SectionTitle>{translate('agentsUi.savedAgents')}</SectionTitle>
              <Button
                title={translate('agentsUi.newProfile')}
                small
                variant="ghost"
                onPress={() => void dispatchAction('agents:new-profile')}
              />
            </View>
            {profiles.length === 0 ? (
              <View style={styles.stack}>
                <Label tone="dim">{translate('agentsUi.noProfiles')}</Label>
                <Row>
                  <Button
                    title={translate('agentsUi.addProfile')}
                    small
                    onPress={() => void dispatchAction('agents:new-profile')}
                  />
                </Row>
              </View>
            ) : (
              profiles.map((profile) => (
                <View key={profile.id} style={[styles.profileRow, { borderColor: t.border }]}>
                  <View style={styles.profileCopy}>
                    <Text style={{ color: t.text, fontWeight: '700' }}>{profile.name}</Text>
                    <Mono dim size={11}>
                      {profile.host}:{profile.port} · {profile.transport} · {profile.version}
                    </Mono>
                    <Label tone="dim" size={10}>
                      {profile.lastUsedAt
                        ? translate('agentsUi.lastUsed', { when: new Date(profile.lastUsedAt).toLocaleString() })
                        : translate('agentsUi.neverUsed')}
                    </Label>
                  </View>
                  <Row style={styles.wrap}>
                    <Button
                      title={translate('agentsUi.edit')}
                      small
                      disabled={deletingId === profile.id}
                      onPress={() => {
                        setEditingId(profile.id);
                        setEditor(editAgentProfile(profile));
                        setError(null);
                        setEditorOpen(true);
                      }}
                    />
                    <Button
                      title={translate('agentsUi.test')}
                      small
                      variant="ghost"
                      loading={testingId === profile.id}
                      loadingTitle={translate('agentsUi.testing')}
                      disabled={testingId !== null || deletingId === profile.id}
                      onPress={() => void runTest(profile.id)}
                    />
                    <Button
                      title={translate('agentsUi.delete')}
                      small
                      variant="danger"
                      loading={deletingId === profile.id}
                      loadingTitle={translate('agentsUi.deleting')}
                      disabled={deletingId !== null || testingId === profile.id}
                      onPress={() => remove(profile)}
                    />
                  </Row>
                  {testState?.profileId === profile.id ? (
                    testState.error ? (
                      <View style={[styles.result, { borderColor: t.error }]}>
                        <Label tone="error">{testState.error}</Label>
                      </View>
                    ) : testState.result ? (
                      <View style={[styles.result, { borderColor: t.ok }]}>
                        <Label tone="ok">
                          {translate('agentsUi.connected', { ms: testState.result.latencyMs })}
                        </Label>
                        {testState.result.varbinds.map((varbind) => (
                          <Mono key={varbind.oid} size={11}>
                            {varbind.name ?? varbind.oid} = {String(varbind.value)}
                          </Mono>
                        ))}
                      </View>
                    ) : null
                  ) : null}
                </View>
              ))
            )}
          </Card>
        ) : null}

        {showGroups ? (
          <Card style={styles.card}>
            <SectionTitle>{translate('agentsUi.groupsTitle')}</SectionTitle>
            <Field label={translate('agentsUi.groupName')} value={groupName} onChangeText={setGroupName} />
            {!profiles.length ? (
              <Label tone="dim">{translate('agentsUi.needProfile')}</Label>
            ) : null}
            <Row style={styles.wrap}>
              {profiles.map((profile) => (
                <Chip
                  key={profile.id}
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
            {!groupMembers.length ? (
              <Label tone="warn" size={11}>
                {translate('agentsUi.selectOne')}
              </Label>
            ) : null}
            <Button
              title={translate('agentsUi.createGroup')}
              small
              disabled={!groupName.trim() || !groupMembers.length || collectionBlocked}
              onPress={() =>
                void collections
                  .createGroup({ name: groupName, agentIds: groupMembers }, ownsEngine)
                  .then(async () => {
                    if (!ownsEngine()) return;
                    setGroupName('');
                    setGroupMembers([]);
                    await refreshGroups();
                  })
                  .catch((caught) => {
                    if (!ownsEngine()) return;
                    useAppStore.getState().pushToast({
                      tone: 'error',
                      message: caught instanceof Error ? caught.message : String(caught),
                    });
                  })
              }
            />
            {groups.map((group) => (
              <View key={group.id} style={[styles.groupRow, { borderColor: t.border }]}>
                <View style={styles.profileCopy}>
                  <Text style={{ color: t.text, fontWeight: '700' }}>{group.name}</Text>
                  <Label tone="dim" size={11}>
                    {translate('agentsUi.memberCount', { count: group.agentIds.length })}
                  </Label>
                </View>
                <Button
                  title={translate('agentsUi.delete')}
                  small
                  variant="danger"
                  disabled={collectionBlocked}
                  onPress={() =>
                    void collections
                      .deleteGroup(group.id, ownsEngine)
                      .then(refreshGroups)
                      .catch((caught) => {
                        if (!ownsEngine()) return;
                        useAppStore.getState().pushToast({
                          tone: 'error',
                          message: caught instanceof Error ? caught.message : String(caught),
                        });
                      })
                  }
                />
              </View>
            ))}
          </Card>
        ) : null}
      </ScrollView>
      <AgentProfileDialog
        visible={editorOpen}
        editing={Boolean(editingId)}
        editor={editor}
        error={error}
        info={info}
        busy={editorBusy || collectionBlocked}
        onEditorChange={setEditor}
        onSubmit={() => void save()}
        onClose={() => {
          // Closing resets the form: not while a save could still fail and need it.
          if (!editorBusy) closeEditor();
        }}
      />
      <Dialog
        visible={Boolean(deleteCandidate)}
        title={translate('agentsUi.deleteTitle')}
        subtitle={deleteCandidate?.name}
        scrollable={false}
        dismissable={deletingId === null}
        onRequestClose={() => {
          if (deletingId === null) setDeleteCandidate(null);
        }}
        footer={
          <>
            <Button
              title={translate('agentsUi.cancel')}
              variant="ghost"
              disabled={deletingId !== null}
              onPress={() => setDeleteCandidate(null)}
            />
            <Button
              title={translate('agentsUi.delete')}
              variant="danger"
              loading={deletingId !== null}
              loadingTitle={translate('agentsUi.deleting')}
              onPress={() => {
                if (deleteCandidate) void confirmDeleteProfile(deleteCandidate);
              }}
            />
          </>
        }
      >
        <Label tone="warn">
          {translate('agentsUi.deleteBody')}
        </Label>
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minWidth: 0, minHeight: 0 },
  content: { padding: 14, paddingBottom: 40 },
  card: { marginBottom: 14 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  profileRow: { borderWidth: 1, borderRadius: 10, padding: 10, marginTop: 8, gap: 8 },
  profileCopy: { flex: 1, minWidth: 180, gap: 2 },
  groupRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  result: { borderWidth: 1, borderRadius: 10, padding: 10, marginTop: 10, gap: 4 },
  wrap: { flexWrap: 'wrap' },
  stack: { gap: 8 },
});
