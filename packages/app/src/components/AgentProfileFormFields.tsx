import { StyleSheet, View } from 'react-native';
import { Field, Label, Row } from '@mibbeacon/ui';
import { ChoiceField, protocolOptions } from './query/ChoiceField';
import type { EngineInfo, SnmpVersion } from '@mibbeacon/core/client';
import type { AgentEditorState } from '../agent-profile-form';
import { AUTH_PROTOCOLS, PRIV_PROTOCOLS, SECURITY_LEVELS } from '../snmp-protocols';
import { useTranslate } from '../i18n/context';

const VERSIONS: SnmpVersion[] = ['v1', 'v2c', 'v3'];
const LEVELS = SECURITY_LEVELS;
const AUTHS = AUTH_PROTOCOLS;
const PRIVS = PRIV_PROTOCOLS;

export interface AgentProfileFormFieldsProps {
  editor: AgentEditorState;
  editing?: boolean;
  info: EngineInfo | null;
  onEditorChange: (next: AgentEditorState) => void;
}

/** The SNMP agent profile form fields, without container, title, or submit row. */
export function AgentProfileFormFields({
  editor,
  editing = false,
  info,
  onEditorChange,
}: AgentProfileFormFieldsProps) {
  const translate = useTranslate();
  const update = <K extends keyof AgentEditorState>(key: K, value: AgentEditorState[K]) =>
    onEditorChange({ ...editor, [key]: value });

  return (
    <View style={styles.fields}>
      <Row>
        <Field label={translate('agentsUi.name')} value={editor.name} onChangeText={(value) => update('name', value)} />
        <Field label={translate('agentsUi.host')} value={editor.host} onChangeText={(value) => update('host', value)} />
      </Row>
      <Row>
        <Field label={translate('agentsUi.port')} keyboardType="number-pad" value={editor.port} onChangeText={(value) => update('port', value)} />
        <Field label={translate('agentsUi.timeoutMs')} keyboardType="number-pad" value={editor.timeoutMs} onChangeText={(value) => update('timeoutMs', value)} />
        <Field label={translate('agentsUi.retries')} keyboardType="number-pad" value={editor.retries} onChangeText={(value) => update('retries', value)} />
      </Row>
      <Row style={styles.wrap}>
        <ChoiceField
          label={translate('agentsUi.transport')}
          value={editor.transport}
          options={protocolOptions(['udp4', 'udp6'] as const)}
          onChange={(transport) => update('transport', transport)}
        />
        <ChoiceField
          label={translate('agentsUi.snmpVersion')}
          value={editor.version}
          options={VERSIONS.map((version) => ({ value: version, label: version }))}
          onChange={(version) => update('version', version)}
        />
      </Row>
      <Row>
        <Field label={translate('agentsUi.nonRepeaters')} keyboardType="number-pad" value={editor.getBulkNonRepeaters} onChangeText={(value) => update('getBulkNonRepeaters', value)} />
        <Field label={translate('agentsUi.maxRepetitions')} keyboardType="number-pad" value={editor.getBulkMaxRepetitions} onChangeText={(value) => update('getBulkMaxRepetitions', value)} />
      </Row>
      {editor.version !== 'v3' ? (
        <Field
          label={editing ? translate('agentsUi.communityKeep') : translate('agentsUi.community')}
          value={editor.community}
          onChangeText={(value) => update('community', value)}
          secureTextEntry
        />
      ) : (
        <View style={styles.stack}>
          <Field label={translate('agentsUi.user')} value={editor.user} onChangeText={(value) => update('user', value)} />
          <ChoiceField
            label={translate('agentsUi.securityLevel')}
            value={editor.level}
            options={LEVELS.map((level) => ({ value: level, label: level }))}
            onChange={(level) => update('level', level)}
          />
          {editor.level !== 'noAuthNoPriv' ? (
            <>
              <ChoiceField
                label={translate('agentsUi.authProtocol')}
                value={editor.authProtocol}
                options={protocolOptions(AUTHS)}
                onChange={(protocol) => update('authProtocol', protocol)}
              />
              <Field label={editing ? translate('agentsUi.authPassKeep') : translate('agentsUi.authPass')} value={editor.authKey} onChangeText={(value) => update('authKey', value)} secureTextEntry />
            </>
          ) : null}
          {editor.level === 'authPriv' ? (
            <>
              <ChoiceField
                label={translate('agentsUi.privProtocol')}
                value={editor.privProtocol}
                options={protocolOptions(PRIVS).map((option) => {
                  const unavailable =
                    info &&
                    ((option.value === 'des' && !info.ciphers.des) ||
                      (option.value === 'aes' && !info.ciphers.aes128) ||
                      (option.value.startsWith('aes256') && !info.ciphers.aes256));
                  return unavailable
                    ? { ...option, label: `${option.label} (n/a)`, disabled: true }
                    : option;
                })}
                onChange={(protocol) => update('privProtocol', protocol)}
              />
              <Field label={editing ? translate('agentsUi.privPassKeep') : translate('agentsUi.privPass')} value={editor.privKey} onChangeText={(value) => update('privKey', value)} secureTextEntry />
            </>
          ) : null}
          <Row>
            <Field label={translate('agentsUi.contextName')} value={editor.context} onChangeText={(value) => update('context', value)} />
            <Field label={translate('agentsUi.contextEngineId')} value={editor.contextEngineId} onChangeText={(value) => update('contextEngineId', value)} />
          </Row>
        </View>
      )}
      <Label tone="dim" size={11}>{translate('agentsUi.writeOnly')}</Label>
    </View>
  );
}

const styles = StyleSheet.create({
  fields: { gap: 8 },
  stack: { gap: 8 },
  wrap: { flexWrap: 'wrap' },
});
