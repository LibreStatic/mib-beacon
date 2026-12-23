import { useTranslate } from '../../../i18n/context';
import { View } from 'react-native';
import { Card, Label, SectionTitle, Button } from '@mibbeacon/ui';
import { CapabilityGate } from '../../../components/CapabilityGate';
import { capabilityLabel } from '../../../capabilities';
import { CAPABILITY_KEYS, styles } from '../shared';
import type { SettingsModel } from '../model';
import { settingsSectionFor } from '../../../settings-target';

export function RuntimeSettings({ model }: { model: SettingsModel }) {
  const tr = useTranslate();
  const { info, infoStatus, onRetryInfo, scrollToSection, translate, parserMode } = model;
  const translateValues = useTranslate();
  return (
    <>
      {infoStatus && infoStatus.phase !== 'confirmed' ? (
        <View accessibilityLiveRegion="polite">
          <Label tone={infoStatus.phase === 'updating' ? 'dim' : 'error'} size={11}>
            {infoStatus.phase === 'updating'
              ? translate('settingsUi.infoUpdating')
              : infoStatus.phase === 'uncertain'
                ? tr('settingsPages.infoUncertain', { reason: infoStatus.error ?? '' })
                : translateValues('settingsUi.infoFailed', { reason: infoStatus.error ?? '' })}
          </Label>
          {infoStatus.phase === 'updating' || !onRetryInfo ? null : (
            <Button
              title={translate('settingsUi.recoveryRetry')}
              small
              variant="ghost"
              onPress={onRetryInfo}
            />
          )}
        </View>
      ) : null}
      <Card>
        <SectionTitle>{tr('settingsPages.runtimeCaps')}</SectionTitle>
        <Label tone="dim" size={11}>
          {tr('settingsPages.runtimeCapsNote')}
        </Label>
        {info ? (
          <>
            <Label size={11}>{tr('settingsPages.hostName', { host: info.host })}</Label>
            <Label size={11}>
              {translate('mibs.parserMode')}: {translate(`mibs.mode.${parserMode ?? 'idle'}`)}
            </Label>
            <View style={styles.capabilityList}>
              {CAPABILITY_KEYS.map((key) => {
                const availability = info.capabilities[key];
                return (
                  <View key={key} style={styles.capabilityRow}>
                    <Label size={11}>{capabilityLabel(key)}</Label>
                    <CapabilityGate
                      capability={key}
                      availability={availability}
                      onOpenSettings={(target) => scrollToSection(settingsSectionFor(target))}
                    >
                      <Label tone="ok" size={11}>
                        {tr('settingsPages.available')}
                      </Label>
                    </CapabilityGate>
                  </View>
                );
              })}
            </View>
          </>
        ) : (
          <CapabilityGate
            capability="backgroundRuntime"
            availability={{
              state: 'requires-configuration',
              reason: tr('settingsPages.capsLoading'),
              settingsTarget: 'runtime',
            }}
            onOpenSettings={(target) => scrollToSection(settingsSectionFor(target))}
          />
        )}
      </Card>
    </>
  );
}
