import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Button,
  Field,
  IconButton,
  Label,
  SegmentedControl,
  Select,
  ThemedSwitch,
} from '@mibbeacon/ui';
import { useTranslate } from '../../../i18n/context';
import { DEFAULT_PATTERN_TRACE_COLOR, isPatternTraceColor } from '../../../pattern-trace-settings';
import { useAppStore } from '../../../store';
import { applyTheme } from '../../../theme-apply';
import type { SettingsModel } from '../model';
import { SettingRow, SettingsBlock } from '../setting-row';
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
  const [hexRejected, setHexRejected] = useState(false);
  const themeSelect = (scheme: 'dark' | 'light', selectedId: string, label: string) => {
    const themes = availableThemes.filter((theme) => theme.scheme === scheme);
    const name = (theme: (typeof themes)[number]) =>
      `${theme.label}${theme.highContrast ? ' · HC' : ''}`;
    return (
      <SettingRow label={label}>
        <Select
          label={label}
          hideLabel
          placeholder={selectedId}
          value={selectedId}
          options={themes.map((theme) => ({ value: theme.id, label: name(theme) }))}
          onChange={(id) => applyTheme({ id, scheme })}
        />
      </SettingRow>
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
        <SettingRow label={translate('settingsUi.colorMode')}>
          <SegmentedControl
            stretch
            label={translate('settingsUi.colorMode')}
            value={themeMode}
            options={(['system', 'light', 'dark'] as const).map((value) => ({
              value,
              label: translate(`settingsUi.${value}`),
            }))}
            onChange={(value) => useAppStore.getState().setThemeMode(value)}
          />
        </SettingRow>
        {themeSelect('dark', darkThemeId, translate('settingsUi.darkTheme'))}
        {themeSelect('light', lightThemeId, translate('settingsUi.lightTheme'))}
        <SettingRow label={translate('settingsUi.density')}>
          <SegmentedControl
            stretch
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
            stretch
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
          inline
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
          <View style={local.end}>
            <Button
              icon="upload"
              title={translate(themeImportBusy ? 'settingsUi.importing' : 'settingsUi.importTheme')}
              small
              variant="ghost"
              disabled={themeImportBusy}
              onPress={() => void importThemes()}
            />
          </View>
        </SettingRow>
        {themeImportMessage ? (
          <Label tone={themeImportMessage.tone} size={12}>
            {themeImportMessage.text}
          </Label>
        ) : null}
        <SettingRow
          label={translate('settingsUi.browsePalette')}
          hint={translate('settingsUi.browseHint')}
        >
          <View style={local.end}>
            <IconButton
              icon="command"
              label={translate('settingsUi.browsePalette')}
              variant="quiet"
              onPress={onBrowseThemes}
            />
          </View>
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
                onChangeText={(value) => {
                  setHexRejected(false);
                  setPatternTraceColorDraft(value);
                }}
                onBlur={() => {
                  if (isPatternTraceColor(patternTraceColorDraft)) {
                    useAppStore.getState().setPatternTraceColor(patternTraceColorDraft);
                  } else {
                    setHexRejected(true);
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
                setHexRejected(false);
                setPatternTraceColorDraft(DEFAULT_PATTERN_TRACE_COLOR);
                useAppStore.getState().setPatternTraceColor(DEFAULT_PATTERN_TRACE_COLOR);
              }}
            />
          </View>
        </SettingRow>
        {hexRejected ? (
          <View accessibilityRole="alert">
            <Label tone="error" size={12}>
              {translate('settingsUi.hexInvalid')}
            </Label>
          </View>
        ) : null}
        {installedThemes.length ? (
          <View style={local.installed}>
            <SettingsBlock title={translate('settingsUi.installedThemes')}>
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
                  inline
                >
                  <Button
                    title={translate('settingsUi.remove')}
                    small
                    variant="danger"
                    onPress={() => useAppStore.getState().removeTheme(theme.id)}
                  />
                </SettingRow>
              ))}
            </SettingsBlock>
          </View>
        ) : null}
        <View style={local.notes}>
          <Label tone="dim" size={12}>
            {`${translate('settingsUi.appearanceIntro')} ${translate('settingsUi.bundledNote')}`}
          </Label>
          <Label tone="dim" size={12}>
            {`WCAG 2.2 AA · ${translate('settingsUi.contrastNote')}`}
          </Label>
        </View>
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
  layout: { flexDirection: 'row', flexWrap: 'wrap', gap: 24, alignItems: 'flex-start' },
  rows: { flexGrow: 1, flexShrink: 1, flexBasis: 360, maxWidth: 680, minWidth: 0 },
  end: { alignItems: 'flex-end' },
  color: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: 8,
  },
  hex: { width: 110 },
  installed: { paddingTop: 16 },
  notes: { paddingTop: 12, gap: 4 },
});
