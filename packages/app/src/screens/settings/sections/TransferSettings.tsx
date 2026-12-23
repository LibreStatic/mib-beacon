import { Button, Field, Label } from '@mibbeacon/ui';
import { SettingActions, SettingsBlock } from '../setting-row';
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
      <SettingsBlock title={tr('settingsPages.transferHeading')}>
        <Label tone="warn" size={12}>
          {tr('settingsPages.transferNote')}
        </Label>
        <Field
          accessibilityLabel={tr('settingsPages.transferHeading')}
          multiline
          value={configTransfer}
          onChangeText={setConfigTransfer}
          placeholder={tr('settingsPages.transferPlaceholder')}
        />
        <SettingActions>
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
        </SettingActions>
        {transferMessage ? (
          <Label tone={transferSucceeded ? 'ok' : 'error'} size={11}>
            {transferMessage}
          </Label>
        ) : null}
      </SettingsBlock>
    </>
  );
}
