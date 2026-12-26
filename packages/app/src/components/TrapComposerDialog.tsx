import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Button,
  Dialog,
  Field,
  Label,
  Row,
  SectionTitle,
  Select,
  StatusPill,
  Text,
  useTheme,
} from '@mibbeacon/ui';
import type { EngineInfo, SnmpVersion } from '@mibbeacon/core/client';
import { varbindInputError } from '../mib-set-editor';
import { useEngine, useEngineOwnership } from '../engine-context';
import { useTranslate } from '../i18n/context';
import { ChoiceField, protocolOptions } from './query/ChoiceField';
import { useAppStore, type AgentForm } from '../store';
import { refreshAgentProfiles, saveAgentProfile, sendNotification } from '../actions';
import {
  agentDraftFromEditor,
  EMPTY_AGENT_EDITOR,
  type AgentEditorState,
} from '../agent-profile-form';
import { AgentProfileDialog } from './AgentProfileDialog';
import { VarbindEditor } from './VarbindEditor';
import { AUTH_PROTOCOLS, PRIV_PROTOCOLS, SECURITY_LEVELS } from '../snmp-protocols';
import { translateNow } from '../i18n/runtime';

const VERSIONS: SnmpVersion[] = ['v1', 'v2c', 'v3'];
const LEVELS = SECURITY_LEVELS;
const AUTHS = AUTH_PROTOCOLS;
const PRIVS = PRIV_PROTOCOLS;

function editorFromNotificationTarget(target: AgentForm): AgentEditorState {
  return {
    ...EMPTY_AGENT_EDITOR,
    name: target.host ? `${target.host} notifications` : translateNow('trapsUi.notificationTarget'),
    host: target.host,
    port: target.port,
    transport: target.transport,
    version: target.version,
    timeoutMs: target.timeoutMs,
    retries: target.retries,
    getBulkNonRepeaters: target.getBulkNonRepeaters,
    getBulkMaxRepetitions: target.getBulkMaxRepetitions,
    community: target.community,
    user: target.v3.user,
    level: target.v3.level,
    authProtocol: target.v3.authProtocol,
    authKey: target.v3.authKey,
    privProtocol: target.v3.privProtocol,
    privKey: target.v3.privKey,
    context: target.v3.context,
    contextEngineId: target.v3.contextEngineId,
  };
}

/**
 * Trap/inform composer presented as an overlay dialog so the send history
 * stays in place behind it. Opened via the store (`trapComposerOpen`) so
 * Browse prefills and trap replays can launch it directly.
 */
export function TrapComposerDialog({ info }: { info: EngineInfo | null }) {
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  const open = useAppStore((s) => s.trapComposerOpen);
  const notificationAgentPort = useAppStore((s) => s.notificationAgentPort);
  const translate = useTranslate();
  const form = useAppStore((s) => s.notification);
  const busy = useAppStore((s) => s.sendBusy);
  const error = useAppStore((s) => s.sendError);
  const agentProfiles = useAppStore((s) => s.agentProfiles);
  const notificationAgentId = useAppStore((s) => s.notificationAgentId);
  const [trapName, setTrapName] = useState<string | null>(null);
  const [targetEditor, setTargetEditor] = useState<AgentEditorState | null>(null);
  const [targetBusy, setTargetBusy] = useState(false);
  const [targetError, setTargetError] = useState<string | null>(null);
  const update = useAppStore.getState().updateNotification;
  const setVarbinds = useAppStore.getState().setNotificationVarbinds;
  const setTarget = (patch: Partial<AgentForm>) => update({ target: { ...form.target, ...patch } });
  const setV3 = (patch: Partial<AgentForm['v3']>) =>
    setTarget({ v3: { ...form.target.v3, ...patch } });
  const close = () => useAppStore.getState().setTrapComposerOpen(false);
  const openTargetEditor = () => {
    setTargetEditor(editorFromNotificationTarget(form.target));
    setTargetError(null);
  };
  const closeTargetEditor = () => {
    if (targetBusy) return;
    setTargetEditor(null);
    setTargetError(null);
  };
  const createNotificationTarget = async () => {
    if (!targetEditor || targetBusy || !ownsEngine()) return;
    setTargetBusy(true);
    setTargetError(null);
    try {
      const { profile: created } = await saveAgentProfile(
        engine,
        null,
        agentDraftFromEditor(targetEditor),
        ownsEngine,
      );
      if (!ownsEngine()) return;
      await refreshAgentProfiles(engine, ownsEngine);
      if (!ownsEngine()) return;
      useAppStore.getState().setNotificationAgentId(created.id);
      // The saved target keeps the port it was composed with, not the default trap port.
      useAppStore.getState().setNotificationAgentPort(targetEditor.port);
      useAppStore
        .getState()
        .pushToast({ tone: 'success', message: translate('trapsUi.targetSaved') });
      setTargetEditor(null);
    } catch (caught) {
      if (ownsEngine()) setTargetError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      if (ownsEngine()) setTargetBusy(false);
    }
  };

  const trapOidError = /^\d+(?:\.\d+)+$/.test(form.trapOid.trim())
    ? null
    : translate('trapsUi.oidNumeric');
  const uptimeError =
    form.upTime.trim() &&
    (!/^\d+$/.test(form.upTime.trim()) || BigInt(form.upTime.trim()) > 4_294_967_295n)
      ? translate('trapsUi.uptimeInteger')
      : null;
  const agentAddressError =
    form.target.version === 'v1' && form.agentAddress.trim()
      ? (() => {
          const parts = form.agentAddress.trim().split('.');
          return parts.length !== 4 ||
            parts.some((part) => !/^\d+$/.test(part) || Number(part) > 255)
            ? translate('trapsUi.v1Address')
            : null;
        })()
      : null;
  const v1EnvelopeError =
    form.target.version === 'v1' &&
    (!/^\d+(?:\.\d+)+$/.test(form.v1Enterprise.trim()) ||
      !/^\d$/.test(form.v1Generic) ||
      Number(form.v1Generic) > 6 ||
      !/^\d+$/.test(form.v1Specific))
      ? translate('trapsUi.v1Fields')
      : null;
  const payloadError = form.varbinds.map(varbindInputError).find(Boolean) ?? null;
  const formValidationError =
    trapOidError ?? uptimeError ?? agentAddressError ?? v1EnvelopeError ?? payloadError;
  const desOff = info != null && !info.ciphers.des;

  useEffect(() => {
    let active = true;
    if (!open || trapOidError) {
      setTrapName(null);
      return () => {
        active = false;
      };
    }
    void engine.mibs
      .resolve(form.trapOid.trim())
      .then((resolved) => {
        if (active) setTrapName(resolved?.name ?? null);
      })
      .catch(() => {
        if (active) setTrapName(null);
      });
    return () => {
      active = false;
    };
  }, [engine, form.trapOid, open, trapOidError]);

  const send = async () => {
    await sendNotification(engine, ownsEngine);
    if (ownsEngine() && !useAppStore.getState().sendError) close();
  };

  return (
    <>
      <Dialog
        visible={open}
        onRequestClose={close}
        title={translate('trapsUi.composeTitle')}
        subtitle={translate('trapsUi.composeSubtitle')}
        dismissable={!busy}
        footer={
          <>
            {error || formValidationError ? (
              <View style={styles.footerMessages}>
                {error ? <Label tone="error">{error}</Label> : null}
                {formValidationError ? <Label tone="error">{formValidationError}</Label> : null}
              </View>
            ) : null}
            <Button
              title={translate('trapsUi.cancel')}
              variant="ghost"
              disabled={busy}
              onPress={close}
            />
            <Button
              title={translate('trapsUi.sendKind', { kind: form.kind })}
              icon="send"
              loading={busy}
              loadingTitle={translate('trapsUi.transmitting')}
              disabled={!!formValidationError}
              onPress={() => void send()}
            />
          </>
        }
      >
        <View style={styles.group}>
          <View style={styles.groupTitle}>
            <SectionTitle>{translate('trapsUi.destination')}</SectionTitle>
            <StatusPill tone="neutral" label="UDP" />
          </View>
          <Select
            label={translate('trapsUi.destination')}
            hideLabel
            searchable={agentProfiles.length > 8}
            value={notificationAgentId ?? ''}
            options={[
              { value: '', label: translate('trapsUi.adHoc') },
              ...agentProfiles.map((profile) => ({ value: profile.id, label: profile.name })),
            ]}
            onChange={(id) => useAppStore.getState().setNotificationAgentId(id || null)}
          />
          <Row style={styles.wrap}>
            <Button
              title={translate('trapsUi.saveUseTarget')}
              icon="save"
              small
              variant="ghost"
              onPress={openTargetEditor}
            />
          </Row>
          {!agentProfiles.length ? (
            <Label tone="dim">{translate('trapsUi.noTargets')}</Label>
          ) : null}
          {notificationAgentId ? (
            <Row>
              <View style={{ flex: 1 }}>
                <Label tone="ok">{translate('trapsUi.credentialsResolved')}</Label>
              </View>
              <View style={{ width: 120 }}>
                <Field
                  label={translate('snmp.trapPort')}
                  value={notificationAgentPort}
                  keyboardType="number-pad"
                  onChangeText={(port) => useAppStore.getState().setNotificationAgentPort(port)}
                />
              </View>
            </Row>
          ) : (
            <Row>
              <Field
                label={translate('trapsUi.host')}
                value={form.target.host}
                placeholder="192.0.2.10"
                onChangeText={(host) => setTarget({ host })}
              />
              <View style={{ width: 88 }}>
                <Field
                  label={translate('trapsUi.port')}
                  value={form.target.port}
                  keyboardType="number-pad"
                  onChangeText={(port) => setTarget({ port })}
                />
              </View>
            </Row>
          )}
          {!notificationAgentId ? (
            <>
              <ChoiceField
                label={translate('trapsUi.versionFilter')}
                value={form.target.version}
                options={VERSIONS.map((version) => ({ value: version, label: version }))}
                onChange={(version) => {
                  setTarget({ version });
                  if (version === 'v1' && form.kind === 'inform') update({ kind: 'trap' });
                }}
              />
              {form.target.version !== 'v3' ? (
                <Field
                  label={translate('trapsUi.community')}
                  value={form.target.community}
                  onChangeText={(community) => setTarget({ community })}
                />
              ) : (
                <>
                  <Field
                    label={translate('trapsUi.user')}
                    value={form.target.v3.user}
                    onChangeText={(user) => setV3({ user })}
                  />
                  <ChoiceField
                    label={translate('trapsUi.securityLevel')}
                    value={form.target.v3.level}
                    options={LEVELS.map((level) => ({ value: level, label: level }))}
                    onChange={(level) => setV3({ level })}
                  />
                  {form.target.v3.level !== 'noAuthNoPriv' ? (
                    <>
                      <ChoiceField
                        label={translate('trapsUi.authProtocol')}
                        value={form.target.v3.authProtocol}
                        options={protocolOptions(AUTHS)}
                        onChange={(authProtocol) => setV3({ authProtocol })}
                      />
                      <Field
                        label={translate('trapsUi.authKey')}
                        secureTextEntry
                        value={form.target.v3.authKey}
                        onChangeText={(authKey) => setV3({ authKey })}
                      />
                    </>
                  ) : null}
                  {form.target.v3.level === 'authPriv' ? (
                    <>
                      <ChoiceField
                        label={translate('trapsUi.privProtocol')}
                        value={form.target.v3.privProtocol}
                        options={protocolOptions(PRIVS).map((option) =>
                          option.value === 'des' && desOff
                            ? {
                                ...option,
                                label: translate('trapsUi.desUnavailable'),
                                disabled: true,
                              }
                            : option,
                        )}
                        onChange={(privProtocol) => setV3({ privProtocol })}
                      />
                      <Field
                        label={translate('trapsUi.privKey')}
                        secureTextEntry
                        value={form.target.v3.privKey}
                        onChangeText={(privKey) => setV3({ privKey })}
                      />
                    </>
                  ) : null}
                </>
              )}
            </>
          ) : null}
        </View>

        <View style={styles.group}>
          <SectionTitle>{translate('trapsUi.envelope')}</SectionTitle>
          <ChoiceField
            label={translate('trapsUi.notificationKind')}
            value={form.kind}
            options={[
              { value: 'trap', label: 'Trap' },
              {
                value: 'inform',
                label: form.target.version === 'v1' ? translate('trapsUi.informV2') : 'Inform',
                disabled: form.target.version === 'v1',
              },
            ]}
            onChange={(kind) => update({ kind })}
          />
          <Field
            label="Trap OID"
            value={form.trapOid}
            onChangeText={(trapOid) => update({ trapOid })}
            placeholder="1.3.6.1.6.3.1.1.5.3"
          />
          {trapName ? (
            <Label tone="ok" size={11}>
              {translate('trapsUi.resolvedAs')} {trapName}
            </Label>
          ) : null}
          <Row style={styles.v1EnvelopeRow}>
            <View style={styles.v1EnvelopeField}>
              <Field
                label={translate('trapsUi.uptimeTicks')}
                value={form.upTime}
                keyboardType="number-pad"
                onChangeText={(upTime) => update({ upTime })}
              />
            </View>
            {form.target.version === 'v1' ? (
              <>
                <View style={styles.v1EnvelopeField}>
                  <Field
                    label={translate('trapsUi.v1AgentAddress')}
                    value={form.agentAddress}
                    onChangeText={(agentAddress) => update({ agentAddress })}
                  />
                </View>
                <View style={styles.v1EnvelopeField}>
                  <Field
                    label={translate('trapsUi.v1Enterprise')}
                    value={form.v1Enterprise}
                    onChangeText={(v1Enterprise) => update({ v1Enterprise })}
                  />
                </View>
                <View style={styles.v1EnvelopeFieldSmall}>
                  <Field
                    label={translate('trapsUi.v1Generic')}
                    value={form.v1Generic}
                    keyboardType="number-pad"
                    onChangeText={(v1Generic) => update({ v1Generic })}
                  />
                </View>
                <View style={styles.v1EnvelopeFieldSmall}>
                  <Field
                    label={translate('trapsUi.v1Specific')}
                    value={form.v1Specific}
                    keyboardType="number-pad"
                    onChangeText={(v1Specific) => update({ v1Specific })}
                  />
                </View>
              </>
            ) : null}
          </Row>
          <Label tone="dim" size={11}>
            {translate('trapsUi.composeTip')}
          </Label>
        </View>

        <View style={styles.group}>
          <View style={styles.payloadHead}>
            <View>
              <SectionTitle>{translate('trapsUi.payloadVarbinds')}</SectionTitle>
              <Text style={{ color: t.textDim, fontSize: 11 }}>
                {translate('trapsUi.customFields', { count: form.varbinds.length })}
              </Text>
            </View>
            <Button
              title={translate('trapsUi.addVarbind')}
              icon="add"
              small
              variant="ghost"
              onPress={() =>
                setVarbinds([...form.varbinds, { oid: '', type: 'OctetString', value: '' }])
              }
            />
          </View>
          <View style={styles.payloadList}>
            {form.varbinds.map((varbind, index) => (
              <VarbindEditor
                key={index}
                compact
                value={varbind}
                onChange={(patch) =>
                  setVarbinds(
                    form.varbinds.map((item, i) => (i === index ? { ...item, ...patch } : item)),
                  )
                }
                onRemove={() => setVarbinds(form.varbinds.filter((_item, i) => i !== index))}
              />
            ))}
          </View>
        </View>
      </Dialog>
      <AgentProfileDialog
        visible={targetEditor !== null}
        editor={targetEditor ?? EMPTY_AGENT_EDITOR}
        error={targetError}
        info={info}
        busy={targetBusy}
        title={translate('trapsUi.createTarget')}
        subtitle={translate('trapsUi.createTargetSubtitle')}
        submitTitle={translate('trapsUi.saveUseTarget')}
        onEditorChange={setTargetEditor}
        onSubmit={() => void createNotificationTarget()}
        onClose={closeTargetEditor}
      />
    </>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8, marginBottom: 10 },
  groupTitle: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  payloadHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  payloadList: { gap: 8 },
  footerMessages: { flexBasis: '100%', flexShrink: 1, gap: 2 },
  v1EnvelopeRow: { flexWrap: 'wrap', alignItems: 'flex-start' },
  // Rows: a growing column with a growing field in it takes the height of all the wrapped lines.
  v1EnvelopeField: { flexDirection: 'row', flexGrow: 1, flexBasis: 180, minWidth: 0 },
  v1EnvelopeFieldSmall: { flexDirection: 'row', flexGrow: 1, flexBasis: 120, minWidth: 0 },
  wrap: { flexWrap: 'wrap' },
});
