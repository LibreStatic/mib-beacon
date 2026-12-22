import { StyleSheet, View } from 'react-native';
import { Button, Card, Field, Label, Pill, SegmentedControl, ThemedSwitch } from '@mibbeacon/ui';
import { SelectField } from '../../../components/query/SelectField';
import { useTranslate } from '../../../i18n/context';
import { DEFAULT_PATTERN_TRACE_COLOR, isPatternTraceColor } from '../../../pattern-trace-settings';
import { useAppStore } from '../../../store';
import { applyTheme } from '../../../theme-apply';
import type { SettingsModel } from '../model';
import { SettingRow } from '../setting-row';
import { styles } from '../shared';
import { ThemePreview } from '../theme-preview';

export function AppearanceSettings({ model }: { model: SettingsModel }) {
  const {
    onBrowseThemes,
    t,
    themeMode,
    lightThemeId,
    darkThemeId,
    installedThemes,
    openVsxThemeCatalogEnabled,
    densityMode,
    motionPreference,
    motionResolution,
    motionSystemReducedMotion,
    patternTraceColor,
    availableThemes,
    importThemes,
    patternTraceColorDraft,
    setPatternTraceColorDraft,
    themeImportBusy,
    themeImportMessage,
    mode,
  } = model;
  const translate = useTranslate();
  const themeSelect = (scheme: 'dark' | 'light', selectedId: string, label: string) => {
    const themes = availableThemes.filter((theme) => theme.scheme === scheme);
    const name = (theme: (typeof themes)[number]) =>
      `${theme.label}${theme.highContrast ? ' · HC' : ''}`;
    const selected = themes.find((theme) => theme.id === selectedId);
    return (
      <SelectField
        label={label}
        value={selected ? name(selected) : selectedId}
        selectedKey={selectedId}
        options={themes.map((theme) => ({ key: theme.id, label: name(theme) }))}
        onSelect={(id) => applyTheme({ id, scheme })}
        closeLabel={translate('settingsUi.close')}
      />
    );
  };
  const motionNote =
    motionPreference === 'system'
      ? translate(
          motionSystemReducedMotion
            ? 'settingsUi.motionSystemReduced'
            : 'settingsUi.motionSystemFull',
        )
      : translate(
          motionResolution === 'reduce' ? 'settingsUi.motionReduced' : 'settingsUi.motionFull',
        );

  return (
    <View style={local.layout}>
      <View style={local.rows}>
        <Card>
          <Label tone="dim" size={11}>
            {translate('settingsUi.appearanceIntro')}
          </Label>
          <SettingRow label={translate('settingsUi.colorMode')}>
            <SegmentedControl
              label={translate('settingsUi.colorMode')}
              value={themeMode}
              options={(['system', 'light', 'dark'] as const).map((value) => ({
                value,
                label: translate(`settingsUi.${value}`),
              }))}
              onChange={(value) => useAppStore.getState().setThemeMode(value)}
            />
          </SettingRow>
          <View style={local.select}>
            {themeSelect('dark', darkThemeId, translate('settingsUi.darkTheme'))}
          </View>
          <View style={local.select}>
            {themeSelect('light', lightThemeId, translate('settingsUi.lightTheme'))}
          </View>
          <Label tone="dim" size={10}>
            {translate('settingsUi.bundledNote')}
          </Label>
          <SettingRow label={translate('settingsUi.density')}>
            <SegmentedControl
              label={translate('settingsUi.density')}
              value={densityMode}
              options={(['auto', 'compact', 'comfortable'] as const).map((value) => ({
                value,
                label: translate(`settingsUi.${value}`),
              }))}
              onChange={(value) => useAppStore.getState().setDensityMode(value)}
            />
          </SettingRow>
          <SettingRow label={translate('settingsUi.motion')} hint={motionNote}>
            <SegmentedControl
              label={translate('settingsUi.motion')}
              value={motionPreference}
              options={(['system', 'reduce', 'full'] as const).map((value) => ({
                value,
                label: translate(`settingsUi.${value}`),
              }))}
              onChange={(value) => useAppStore.getState().setMotionPreference(value)}
            />
          </SettingRow>
          <SettingRow
            label={translate('settingsUi.catalog')}
            hint={translate('settingsUi.catalogHint')}
          >
            <ThemedSwitch
              accessibilityLabel={translate('settingsUi.catalog')}
              value={openVsxThemeCatalogEnabled}
              onValueChange={(enabled) =>
                useAppStore.getState().setOpenVsxThemeCatalogEnabled(enabled)
              }
            />
          </SettingRow>
          <SettingRow label={translate('settingsUi.importTheme')} hint="JSON / JSONC / VSIX">
            <Button
              title={translate(themeImportBusy ? 'settingsUi.importing' : 'settingsUi.importTheme')}
              small
              variant="ghost"
              disabled={themeImportBusy}
              onPress={() => void importThemes()}
            />
          </SettingRow>
          {themeImportMessage ? (
            <Label tone={themeImportMessage.tone} size={11}>
              {themeImportMessage.text}
            </Label>
          ) : null}
          {installedThemes.length ? (
            <View style={styles.themeInstallList}>
              <Label size={11}>{translate('settingsUi.installedThemes')}</Label>
              {installedThemes.map((theme) => (
                <SettingRow
                  key={theme.id}
                  label={theme.label}
                  hint={`${
                    theme.provenance?.extensionId ??
                    theme.provenance?.fileName ??
                    translate('settingsUi.localFile')
                  }${theme.provenance?.version ? ` · ${theme.provenance.version}` : ''} · ${
                    theme.provenance?.license ?? translate('settingsUi.noLicense')
                  }`}
                >
                  <Button
                    title={translate('settingsUi.remove')}
                    small
                    variant="ghost"
                    onPress={() => useAppStore.getState().removeTheme(theme.id)}
                  />
                </SettingRow>
              ))}
            </View>
          ) : null}
          <SettingRow
            label={translate('settingsUi.browsePalette')}
            hint={translate('settingsUi.browseHint')}
          >
            <Button title="⌘" small variant="ghost" onPress={onBrowseThemes} />
          </SettingRow>
          <SettingRow
            label={translate('settingsUi.patternColor')}
            hint={translate('settingsUi.patternNote')}
          >
            <View style={local.color}>
              <View
                accessibilityRole="image"
                accessibilityLabel={translate('settingsUi.patternColorPreview', {
                  color: patternTraceColor,
                })}
                style={[
                  styles.patternColorPreview,
                  { backgroundColor: patternTraceColor, borderColor: t.border },
                ]}
              />
              <View style={local.hex}>
                <Field
                  accessibilityLabel={translate('settingsUi.hexColor')}
                  value={patternTraceColorDraft}
                  onChangeText={setPatternTraceColorDraft}
                  onBlur={() => {
                    if (isPatternTraceColor(patternTraceColorDraft)) {
                      useAppStore.getState().setPatternTraceColor(patternTraceColorDraft);
                    } else {
                      setPatternTraceColorDraft(patternTraceColor);
                    }
                  }}
                />
              </View>
              <Button
                title={translate('settingsUi.reset')}
                small
                variant="ghost"
                onPress={() => {
                  setPatternTraceColorDraft(DEFAULT_PATTERN_TRACE_COLOR);
                  useAppStore.getState().setPatternTraceColor(DEFAULT_PATTERN_TRACE_COLOR);
                }}
              />
            </View>
          </SettingRow>
          <Pill text="WCAG 2.2 AA" color={t.ok} />
          <Label tone="dim" size={10}>
            {translate('settingsUi.contrastNote')}
          </Label>
        </Card>
      </View>
      {mode === 'expanded' ? (
        <ThemePreview
          title={translate('settingsUi.preview')}
          sample={translate('settingsUi.previewText')}
          action={translate('settingsUi.previewAction')}
        />
      ) : null}
    </View>
  );
}

const local = StyleSheet.create({
  layout: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'flex-start' },
  rows: { flexGrow: 1, flexShrink: 1, flexBasis: 320, minWidth: 0 },
  select: { paddingVertical: 4 },
  color: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  hex: { width: 110 },
});
