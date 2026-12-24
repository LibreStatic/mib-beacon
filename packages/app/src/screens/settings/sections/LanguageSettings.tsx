import { Button, Label, Select } from '@mibbeacon/ui';
import type { SupportedLocale } from '../../../i18n/types';
import { useAppStore } from '../../../store';
import { LOCALE_OPTIONS } from '../shared';
import { SettingActions, SettingRow, SettingsBlock } from '../setting-row';
import type { SettingsModel } from '../model';

export function LanguageSettings({ model }: { model: SettingsModel }) {
  const {
    localePreference,
    localeHydrated,
    translate,
    layoutDirectionRestartRequired,
    dispatchRegistered,
    layoutRestartBusy,
    layoutRestartError,
  } = model;
  const saveError = useAppStore((state) => state.preferenceSaveError);
  return (
    <>
      <SettingsBlock>
        <SettingRow
          label={translate('settings.language')}
          hint={translate('settings.languageDescription')}
        >
          <Select
            label={translate('settings.language')}
            hideLabel
            value={
              localePreference.mode === 'system' ? 'system' : (localePreference.locale ?? 'en')
            }
            options={LOCALE_OPTIONS.map((option) => ({
              value: option.value,
              label: option.value === 'system' ? translate('settings.system') : option.label,
            }))}
            onChange={(key) =>
              useAppStore
                .getState()
                .setLocalePreference(
                  key === 'system'
                    ? { mode: 'system' }
                    : { mode: 'explicit', locale: key as SupportedLocale },
                )
            }
          />
        </SettingRow>
        <Label
          tone={
            !localeHydrated || layoutDirectionRestartRequired
              ? 'dim'
              : layoutRestartError
                ? 'error'
                : 'ok'
          }
          size={12}
        >
          {!localeHydrated
            ? translate('settings.languageLoading')
            : layoutDirectionRestartRequired
              ? translate('settings.layoutDirectionRestartRequired')
              : saveError
                ? ''
                : translate('settings.languageReady')}
        </Label>
        {layoutDirectionRestartRequired ? (
          <SettingActions>
            <Button
              title={translate('settings.layoutDirectionRestartAction')}
              small
              disabled={layoutRestartBusy}
              onPress={() => void dispatchRegistered('settings:restart-layout-direction')}
            />
          </SettingActions>
        ) : null}
        {layoutRestartError ? (
          <Label tone="error" size={10}>
            {translate('settings.layoutDirectionRestartError')} {layoutRestartError}
          </Label>
        ) : null}
      </SettingsBlock>
    </>
  );
}
