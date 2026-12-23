import { Button, Card, Field, Label, Row, SectionTitle } from '@mibbeacon/ui';
import { styles } from '../shared';
import type { SettingsModel } from '../model';
import { useTranslate } from '../../../i18n/context';

export function TransferSettings({ model }: { model: SettingsModel }) {
  const tr = useTranslate();
  const {
    sourceCollectionBlocked,
    importConfiguration,
    exportConfiguration,
    configTransfer,
    setConfigTransfer,
    transferMessage,
    transferSucceeded,
  } = model;
  return (
    <>
      <Card>
        <SectionTitle>{tr('settingsPages.transferHeading')}</SectionTitle>
        <Label tone="warn" size={11}>
          {tr('settingsPages.transferNote')}
        </Label>
        <Field
          multiline
          value={configTransfer}
          onChangeText={setConfigTransfer}
          placeholder={tr('settingsPages.transferPlaceholder')}
        />
        <Row style={styles.wrap}>
          <Button
            title={tr('settingsPages.generateExport')}
            small
            variant="ghost"
            onPress={() => void exportConfiguration()}
          />
          <Button
            title={tr('settingsPages.importPasted')}
            small
            disabled={!configTransfer.trim() || sourceCollectionBlocked}
            onPress={() => void importConfiguration()}
          />
        </Row>
        {transferMessage ? (
          <Label tone={transferSucceeded ? 'ok' : 'error'} size={11}>
            {transferMessage}
          </Label>
        ) : null}
      </Card>
    </>
  );
}
