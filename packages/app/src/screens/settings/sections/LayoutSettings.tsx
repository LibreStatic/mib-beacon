import { Button } from '@mibbeacon/ui';
import { SettingActions, SettingsBlock } from '../setting-row';
import type { SettingsModel } from '../model';
import { useTranslate } from '../../../i18n/context';

export function LayoutSettings({ model }: { model: SettingsModel }) {
  const tr = useTranslate();
  const { dispatchRegistered } = model;
  return (
    <>
      <SettingsBlock description={tr('settingsPages.layoutNote')}>
        <SettingActions>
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
        </SettingActions>
      </SettingsBlock>
    </>
  );
}
