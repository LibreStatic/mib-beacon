import { View } from 'react-native';
import { Button, Card, Label, Pill, Row, SectionTitle, Text } from '@mibbeacon/ui';
import { CapabilityGate } from '../../../components/CapabilityGate';
import { DiagnosticsExport } from '../../../components/DiagnosticsExport';
import { AutomationSettingsCards } from '../../../components/AutomationSettingsCards';
import { resolverSettingsStatusText } from '../../../resolver-settings-transaction';
import { SettingToggle, styles } from '../shared';
import type { SettingsModel } from '../model';
import { settingsSectionFor } from '../../../settings-target';
import { useTranslate } from '../../../i18n/context';

export function PrivacySettings({ model }: { model: SettingsModel }) {
  const tr = useTranslate();
  const {
    host,
    info,
    i18n,
    scrollToSection,
    automationOffset,
    engine,
    ownsEngine,
    t,
    resolverController,
    resolverState,
    resolverReadiness,
    resolverDraft,
    resolverAvailability,
    dispatchRegistered,
  } = model;
  return (
    <>
      <View style={styles.hero}>
        <View style={styles.heroCopy}>
          <Text style={[styles.heroTitle, { color: t.text }]}>
            {tr('settingsPages.resolverRoom')}
          </Text>
          <Text style={{ color: t.textDim, fontSize: 12 }}>
            {tr('settingsPages.resolverRoomSubtitle')}
          </Text>
        </View>
        <Pill text={resolverAvailability.text} color={resolverAvailability.color} />
      </View>

      <Card>
        <SectionTitle>{tr('settingsPages.privacyHeading')}</SectionTitle>
        {resolverReadiness.phase === 'loading' || resolverReadiness.phase === 'unloaded' ? (
          <Label tone="dim" size={11}>
            {tr('settingsPages.resolverSettingsLoading')}
          </Label>
        ) : resolverReadiness.phase === 'error' ? (
          <>
            <Label tone="error" size={11}>
              {tr('settingsPages.resolverSettingsFailed', { error: resolverReadiness.error })}
            </Label>
            <Button
              title={tr('settingsPages.liveRetryLoading')}
              small
              variant="ghost"
              onPress={() =>
                void resolverController
                  .load(() => engine.resolver.settings.get())
                  .catch(() => undefined)
              }
            />
          </>
        ) : (
          <>
            <SettingToggle
              label={tr('settingsPages.enableResolver')}
              hint={tr('settingsPages.enableResolverHint')}
              value={resolverDraft.enabled}
              disabled={['uncertain', 'error-reverted'].includes(resolverState.phase)}
              onChange={(enabled) => resolverController.edit({ enabled })}
            />
            <SettingToggle
              label={tr('settingsPages.autoResolve')}
              hint={tr('settingsPages.autoResolveHint')}
              value={resolverDraft.autoResolveImports}
              disabled={
                !resolverDraft.enabled ||
                ['uncertain', 'error-reverted'].includes(resolverState.phase)
              }
              onChange={(autoResolveImports) => resolverController.edit({ autoResolveImports })}
            />
            <View style={styles.settingRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ color: t.text, fontSize: 13, fontWeight: '700' }}>
                  {tr('settingsPages.externalConsent')}
                </Text>
                <Text style={{ color: t.textDim, fontSize: 11, lineHeight: 16 }}>
                  {tr('settingsPages.consentNote')}
                </Text>
              </View>
              {resolverDraft.externalConsentRemembered ? (
                <Button
                  title={tr('settingsPages.revoke')}
                  small
                  variant="danger"
                  disabled={['uncertain', 'error-reverted'].includes(resolverState.phase)}
                  onPress={() => resolverController.edit({ externalConsentRemembered: false })}
                />
              ) : (
                <Pill text={tr('settingsPages.askEveryTime')} color={t.textDim} />
              )}
            </View>
            <Label
              tone={
                resolverState.phase === 'error-reverted' ||
                resolverState.phase === 'uncertain' ||
                resolverState.phase === 'conflict'
                  ? 'error'
                  : 'dim'
              }
              size={11}
            >
              {resolverSettingsStatusText(resolverState)}
            </Label>
            <Row style={styles.wrap}>
              <Button
                title={tr('settingsPages.saveChanges')}
                small
                disabled={resolverState.phase !== 'dirty'}
                onPress={() => void dispatchRegistered('settings:save-resolver')}
              />
              <Button
                title={tr('settingsPages.cancelRevert')}
                small
                variant="ghost"
                disabled={!resolverController.canCancel()}
                onPress={() => void dispatchRegistered('settings:cancel-resolver')}
              />
              {resolverState.phase === 'error-reverted' ? (
                <>
                  <Button
                    title={tr('settingsPages.retry')}
                    small
                    variant="ghost"
                    onPress={() => void dispatchRegistered('settings:retry-resolver')}
                  />
                  <Button
                    title={tr('settingsPages.acknowledge')}
                    small
                    variant="ghost"
                    onPress={() => void dispatchRegistered('settings:acknowledge-resolver')}
                  />
                </>
              ) : null}
              {resolverState.phase === 'uncertain' ? (
                <Button
                  title={tr('settingsPages.checkRemote')}
                  small
                  variant="ghost"
                  onPress={() => void dispatchRegistered('settings:reconcile-resolver')}
                />
              ) : null}
            </Row>
          </>
        )}
      </Card>
      <View
        style={styles.sectionGroup}
        onLayout={(event) => {
          automationOffset.current = event.nativeEvent.layout.y;
        }}
      >
        <AutomationSettingsCards />
      </View>
      <CapabilityGate
        capability="diagnosticsExport"
        availability={
          info?.capabilities.diagnosticsExport ?? {
            state: 'requires-configuration',
            reason: tr('settingsPages.capsLoading'),
            settingsTarget: 'runtime',
          }
        }
        onOpenSettings={(target) => scrollToSection(settingsSectionFor(target))}
      >
        <DiagnosticsExport
          engine={engine}
          ownsEngine={ownsEngine}
          info={info}
          i18n={i18n}
          saveFile={host?.savePacketCapture}
        />
      </CapabilityGate>
    </>
  );
}
