import { Button, Card, Label, Row, SectionTitle } from '@mibbeacon/ui';
import { SelectField } from '../../../components/query/SelectField';
import type { SupportedLocale } from '../../../i18n/types';
import { useAppStore } from '../../../store';
import { LOCALE_OPTIONS, styles } from '../shared';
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
      <Card>
        <SectionTitle>{translate('settings.language')}</SectionTitle>
        <Label tone="dim" size={11}>
          {translate('settings.languageDescription')}
        </Label>
        <SelectField
          label={translate('settings.language')}
          value={
            localePreference.mode === 'system'
              ? translate('settings.system')
              : (LOCALE_OPTIONS.find((option) => option.value === localePreference.locale)?.label ??
                localePreference.locale ??
                '')
          }
          selectedKey={
            localePreference.mode === 'system' ? 'system' : (localePreference.locale ?? 'en')
          }
          options={LOCALE_OPTIONS.map((option) => ({
            key: option.value,
            label: option.value === 'system' ? translate('settings.system') : option.label,
          }))}
          onSelect={(key) =>
            useAppStore
              .getState()
              .setLocalePreference(
                key === 'system'
                  ? { mode: 'system' }
                  : { mode: 'explicit', locale: key as SupportedLocale },
              )
          }
          closeLabel={translate('settingsUi.close')}
        />
        <Label
          tone={
            !localeHydrated || layoutDirectionRestartRequired
              ? 'dim'
              : layoutRestartError
                ? 'error'
                : 'ok'
          }
          size={10}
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
          <Row style={styles.wrap}>
            <Button
              title={translate('settings.layoutDirectionRestartAction')}
              small
              disabled={layoutRestartBusy}
              onPress={() => void dispatchRegistered('settings:restart-layout-direction')}
            />
          </Row>
        ) : null}
        {layoutRestartError ? (
          <Label tone="error" size={10}>
            {translate('settings.layoutDirectionRestartError')} {layoutRestartError}
          </Label>
        ) : null}
      </Card>
    </>
  );
}
