import { Button, SegmentedControl } from '@mibbeacon/ui';
import { PACKET_CONSOLE_PLACEMENTS } from '../../../packet-console';
import { useAppStore } from '../../../store';
import { SettingActions, SettingRow, SettingsBlock } from '../setting-row';
import type { SettingsModel } from '../model';
import { useTranslate } from '../../../i18n/context';

export function LayoutSettings({ model }: { model: SettingsModel }) {
  const tr = useTranslate();
  const { dispatchRegistered } = model;
  const placement = useAppStore((state) => state.packetConsolePlacement);
  return (
    <>
      <SettingsBlock>
        <SettingRow
          label={tr('settingsPages.consolePlacement')}
          hint={tr('settingsPages.consolePlacementHint')}
        >
          <SegmentedControl
            stretch
            label={tr('settingsPages.consolePlacement')}
            value={placement}
            options={PACKET_CONSOLE_PLACEMENTS.map((value) => ({
              value,
              label: tr(`settingsPages.consolePlacement_${value}`),
            }))}
            onChange={(value) => useAppStore.getState().setPacketConsolePlacement(value)}
          />
        </SettingRow>
      </SettingsBlock>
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
