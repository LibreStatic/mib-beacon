import { Button, Card, Label, Row, SectionTitle } from '@mibbeacon/ui';
import { styles } from '../shared';
import type { SettingsModel } from '../model';
import { useTranslate } from '../../../i18n/context';

export function LayoutSettings({ model }: { model: SettingsModel }) {
  const tr = useTranslate();
  const { dispatchRegistered } = model;
  return (
    <>
      <Card>
        <SectionTitle>{tr('settingsUi.layoutTitle')}</SectionTitle>
        <Label tone="dim" size={11}>
          {tr('settingsPages.layoutNote')}
        </Label>
        <Row style={styles.wrap}>
          <Button
            title={tr('settingsPages.resetSplit')}
            small
            variant="ghost"
            onPress={() => void dispatchRegistered('settings:reset-split-layout')}
          />
          <Button
            title={tr('settingsPages.resetDock')}
            small
            variant="ghost"
            onPress={() => void dispatchRegistered('settings:reset-packet-dock')}
          />
        </Row>
      </Card>
    </>
  );
}
