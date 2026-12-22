import { Button, Card, Label, Row, SectionTitle } from '@mibbeacon/ui';
import { styles } from '../shared';
import type { SettingsModel } from '../model';

export function LayoutSettings({ model }: { model: SettingsModel }) {
  const { dispatchRegistered } = model;
  return (
    <>
      <Card>
        <SectionTitle>Layout</SectionTitle>
        <Label tone="dim" size={11}>
          Reset persisted split-pane ratios and packet dock sizing back to the responsive defaults.
          Current panes keep working; the defaults apply as panes remount or resize.
        </Label>
        <Row style={styles.wrap}>
          <Button
            title="Reset split panes"
            small
            variant="ghost"
            onPress={() => void dispatchRegistered('settings:reset-split-layout')}
          />
          <Button
            title="Reset packet dock"
            small
            variant="ghost"
            onPress={() => void dispatchRegistered('settings:reset-packet-dock')}
          />
        </Row>
      </Card>
    </>
  );
}
