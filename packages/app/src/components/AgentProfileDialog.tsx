import { StyleSheet, View } from 'react-native';
import { Button, Dialog, Label } from '@mibbeacon/ui';
import type { EngineInfo } from '@mibbeacon/core/client';
import type { AgentEditorState } from '../agent-profile-form';
import { AgentProfileFormFields } from './AgentProfileFormFields';
import { useTranslate } from '../i18n/context';

interface AgentProfileDialogProps {
  visible: boolean;
  editing?: boolean;
  editor: AgentEditorState;
  info: EngineInfo | null;
  busy?: boolean;
  error?: string | null;
  title?: string;
  subtitle?: string;
  submitTitle?: string;
  onEditorChange: (next: AgentEditorState) => void;
  onSubmit: () => void;
  onClose: () => void;
}

/** SNMP agent profile create/edit form presented as an overlay dialog. */
export function AgentProfileDialog({
  visible,
  editing = false,
  editor,
  info,
  busy = false,
  error = null,
  title,
  subtitle,
  submitTitle,
  onEditorChange,
  onSubmit,
  onClose,
}: AgentProfileDialogProps) {
  const translate = useTranslate();
  return (
    <Dialog
      visible={visible}
      onRequestClose={onClose}
      title={title ?? (editing ? translate('agentsUi.editProfile') : translate('agentsUi.addProfile'))}
      subtitle={subtitle}
      dismissable={!busy}
      footer={
        <>
          {error ? (
            <View style={styles.footerMessage}>
              <Label tone="error">{error}</Label>
            </View>
          ) : null}
          <Button title={translate('agentsUi.cancel')} variant="ghost" disabled={busy} onPress={onClose} />
          <Button
            title={submitTitle ?? (editing ? translate('agentsUi.saveChanges') : translate('agentsUi.createProfileShort'))}
            loading={busy}
            loadingTitle={editing ? translate('agentsUi.saving') : translate('agentsUi.creating')}
            onPress={onSubmit}
          />
        </>
      }
    >
      <AgentProfileFormFields
        editor={editor}
        editing={editing}
        info={info}
        onEditorChange={onEditorChange}
      />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  footerMessage: { flexBasis: '100%', flexShrink: 1 },
});
