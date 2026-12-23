import { useTranslate } from '../../i18n/context';
import { RELEASE_INFO } from '../../generated/release-info';
import type { SettingsSectionId } from '../../settings-navigation';
import type { SettingsModel } from './model';
import { LOCALE_OPTIONS } from './shared';

/** The current value of each category, shown next to it in the phone list. */
export function useCategorySummaries(
  model: SettingsModel,
): Partial<Record<SettingsSectionId, string>> {
  const translate = useTranslate();
  const onOff = (value: boolean) => translate(value ? 'settingsUi.on' : 'settingsUi.off');
  const theme = model.availableThemes.find(
    (item) => item.id === (model.themeMode === 'light' ? model.lightThemeId : model.darkThemeId),
  );
  const preference = model.localePreference;
  return {
    appearance:
      model.themeMode === 'system' || !theme
        ? translate(`settingsUi.${model.themeMode}`)
        : theme.label,
    language:
      preference.mode === 'system'
        ? translate('settingsUi.system')
        : LOCALE_OPTIONS.find((option) => option.value === preference.locale)?.label,
    notifications: onOff(
      model.notificationPreferences.trapRules || model.notificationPreferences.watchAlerts,
    ),
    liveMibs: translate(`settingsPages.refresh_${model.effectiveLiveSettings.refreshMode}`),
    privacy: model.resolverDraft.externalConsentRemembered
      ? undefined
      : translate('settingsPages.askEveryTime'),
    sources: translate('settingsUi.sourceCount', { count: model.externalSources.length }),
    updates: onOff(model.automaticChecks),
    about: RELEASE_INFO.version,
  };
}
