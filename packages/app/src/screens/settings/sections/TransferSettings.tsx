import { Button, Card, Field, Label, Row, SectionTitle } from '@mibbeacon/ui';
import { styles } from '../shared';
import type { SettingsModel } from '../model';

export function TransferSettings({ model }: { model: SettingsModel }) {
  const {
    sourceCollectionBlocked,
    importConfiguration,
    exportConfiguration,
    configTransfer,
    setConfigTransfer,
    transferMessage,
  } = model;
  return (
    <>
      <Card>
        <SectionTitle>Import / export custom sources</SectionTitle>
        <Label tone="warn" size={11}>
          Exports are intentionally redacted. Credentials stay in the engine host secret store and
          must be entered again on another engine.
        </Label>
        <Field
          multiline
          value={configTransfer}
          onChangeText={setConfigTransfer}
          placeholder="Exported JSON appears here, or paste a configuration to import…"
        />
        <Row style={styles.wrap}>
          <Button
            title="Generate redacted export"
            small
            variant="ghost"
            onPress={() => void exportConfiguration()}
          />
          <Button
            title="Import pasted config"
            small
            disabled={!configTransfer.trim() || sourceCollectionBlocked}
            onPress={() => void importConfiguration()}
          />
        </Row>
        {transferMessage ? (
          <Label
            tone={
              transferMessage.startsWith('Imported') || transferMessage.startsWith('Export')
                ? 'ok'
                : 'error'
            }
            size={11}
          >
            {transferMessage}
          </Label>
        ) : null}
      </Card>
    </>
  );
}
