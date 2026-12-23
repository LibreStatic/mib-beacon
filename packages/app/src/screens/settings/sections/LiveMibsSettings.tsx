import { useTranslate } from '../../../i18n/context';
import { View } from 'react-native';
import { Button, Label, Pill, SegmentedControl, Select } from '@mibbeacon/ui';
import { QueryResultLimitSetting } from '../../../components/query/QueryResultLimitSetting';
import {
  LIVE_MIB_GLOBAL_SCOPE,
  liveMibAgentScopeKey,
  liveMibSettingsStatusText,
} from '../../../live-mib-settings-transaction';
import { SettingToggle, styles } from '../shared';
import { SettingActions, SettingField, SettingRow, SettingsBlock } from '../setting-row';
import type { SettingsModel } from '../model';

export function LiveMibsSettings({ model }: { model: SettingsModel }) {
  const tr = useTranslate();
  const {
    engine,
    t,
    agentProfiles,
    liveController,
    liveScopeKey,
    liveState,
    liveReadiness,
    liveOverrides,
    effectiveLiveSettings,
    liveNumericForm,
    liveNumericValidation,
    editLiveSetting,
    editLiveNumericSetting,
    liveTransport,
    dispatchRegistered,
    liveAgentId,
    setLiveAgentId,
  } = model;
  return (
    <>
      <QueryResultLimitSetting />
      <SettingsBlock
        description={tr('settingsPages.liveIntro')}
        actions={
          <Pill
            text={
              liveAgentId
                ? tr('settingsPages.liveAgentOverride')
                : tr('settingsPages.liveGlobalDefault')
            }
            color={liveAgentId ? t.accent : t.textDim}
          />
        }
      >
        <SettingRow label={tr('settingsPages.liveScope')}>
          <Select
            label={tr('settingsPages.liveScope')}
            hideLabel
            value={liveAgentId ?? ''}
            options={[
              { value: '', label: tr('settingsPages.liveGlobalDefaults') },
              ...agentProfiles.map((profile) => ({ value: profile.id, label: profile.name })),
            ]}
            onChange={(key) => setLiveAgentId(key || null)}
          />
        </SettingRow>
        {liveAgentId ? (
          <Button
            title={tr('settingsPages.liveResetOverrides')}
            small
            variant="ghost"
            disabled={
              liveReadiness.phase !== 'ready' ||
              !liveOverrides ||
              ['queued', 'updating', 'uncertain'].includes(liveState.phase)
            }
            onPress={() => {
              const scopeKey = liveMibAgentScopeKey(liveAgentId);
              liveController.edit(scopeKey, null);
              void liveController.save(scopeKey, liveTransport(scopeKey));
            }}
          />
        ) : null}

        {liveReadiness.phase !== 'ready' ? (
          <View style={styles.sectionGroup}>
            <Label tone={liveReadiness.phase === 'error' ? 'error' : 'dim'} size={11}>
              {liveReadiness.phase === 'error'
                ? tr('settingsPages.liveScopeFailed', { error: liveReadiness.error })
                : tr('settingsPages.liveLoading')}
            </Label>
            {liveReadiness.phase === 'error' ? (
              <Button
                title={tr('settingsPages.liveRetryLoading')}
                small
                variant="ghost"
                onPress={() => {
                  if (liveAgentId) {
                    const scopeKey = liveMibAgentScopeKey(liveAgentId);
                    void liveController
                      .load(scopeKey, () => engine.liveMibs.agentOverrides.get(liveAgentId))
                      .catch(() => undefined);
                  } else {
                    void liveController
                      .load(LIVE_MIB_GLOBAL_SCOPE, () => engine.liveMibs.settings.get())
                      .catch(() => undefined);
                  }
                }}
              />
            ) : null}
          </View>
        ) : (
          <>
            <SettingRow label={tr('settingsPages.liveRefreshStrategy')}>
              <SegmentedControl
                stretch
                label={tr('settingsPages.liveRefreshStrategy')}
                value={effectiveLiveSettings.refreshMode}
                options={(['adaptive', 'fixed', 'manual'] as const).map((value) => ({
                  value: value,
                  label: tr(`settingsPages.refresh_${value}`),
                }))}
                onChange={(value) => editLiveSetting({ refreshMode: value })}
              />
            </SettingRow>
            <View>
              <SettingField
                label={tr('settingsPages.liveInterval')}
                value={liveNumericForm.values.refreshIntervalMs}
                keyboardType="numeric"
                editable={!['uncertain', 'error-reverted'].includes(liveState.phase)}
                onChangeText={(value) => editLiveNumericSetting('refreshIntervalMs', value)}
              />
              <SettingField
                label={tr('settingsPages.liveStaleAfter')}
                value={liveNumericForm.values.staleAfterMs}
                keyboardType="numeric"
                editable={!['uncertain', 'error-reverted'].includes(liveState.phase)}
                onChangeText={(value) => editLiveNumericSetting('staleAfterMs', value)}
              />
            </View>
            <SettingToggle
              label={tr('settingsPages.livePauseHidden')}
              hint={tr('settingsPages.livePauseHiddenHint')}
              value={effectiveLiveSettings.pauseWhenHidden}
              disabled={['uncertain', 'error-reverted'].includes(liveState.phase)}
              onChange={(pauseWhenHidden) => editLiveSetting({ pauseWhenHidden })}
            />

            <SettingRow label={tr('settingsPages.liveWorkers')}>
              <SegmentedControl
                stretch
                label={tr('settingsPages.liveWorkers')}
                value={effectiveLiveSettings.scanConcurrency}
                options={[1, 2, 4, 8].map((scanConcurrency) => ({
                  value: scanConcurrency,
                  label: String(
                    scanConcurrency === 1
                      ? tr('settingsPages.liveSequential')
                      : tr('settingsPages.liveConcurrent', { scanConcurrency }),
                  ),
                }))}
                onChange={(scanConcurrency) => editLiveSetting({ scanConcurrency })}
              />
            </SettingRow>
            {effectiveLiveSettings.scanConcurrency > 1 ? (
              <Label tone="warn" size={10}>
                {tr('settingsPages.liveConcurrentNote')}
              </Label>
            ) : null}
            <SettingToggle
              label={tr('settingsPages.liveShowReadOnly')}
              hint={tr('settingsPages.liveShowReadOnlyHint')}
              value={effectiveLiveSettings.showReadOnly}
              disabled={['uncertain', 'error-reverted'].includes(liveState.phase)}
              onChange={(showReadOnly) => editLiveSetting({ showReadOnly })}
            />

            <SettingRow label={tr('settingsPages.liveWriteTrigger')}>
              <SegmentedControl
                stretch
                label={tr('settingsPages.liveWriteTrigger')}
                value={effectiveLiveSettings.writeMode}
                options={(['confirm', 'blur', 'change'] as const).map((writeMode) => ({
                  value: writeMode,
                  label: String(
                    writeMode === 'confirm'
                      ? tr('settingsPages.liveConfirmSet')
                      : writeMode === 'blur'
                        ? tr('settingsPages.liveSendBlur')
                        : tr('settingsPages.liveSendChange'),
                  ),
                }))}
                onChange={(writeMode) => editLiveSetting({ writeMode })}
              />
            </SettingRow>
            {effectiveLiveSettings.writeMode === 'change' ? (
              <SettingField
                label={tr('settingsPages.liveDebounce')}
                value={liveNumericForm.values.writeDebounceMs}
                keyboardType="numeric"
                editable={!['uncertain', 'error-reverted'].includes(liveState.phase)}
                onChangeText={(value) => editLiveNumericSetting('writeDebounceMs', value)}
              />
            ) : null}
            <SettingToggle
              label={tr('settingsPages.liveVerifySets')}
              hint={tr('settingsPages.liveVerifySetsHint')}
              value={effectiveLiveSettings.verifyWrites}
              disabled={['uncertain', 'error-reverted'].includes(liveState.phase)}
              onChange={(verifyWrites) => editLiveSetting({ verifyWrites })}
            />

            <SettingRow label={tr('settingsPages.liveTwoState')}>
              <SegmentedControl
                stretch
                label={tr('settingsPages.liveTwoState')}
                value={effectiveLiveSettings.booleanEditor}
                options={(['auto', 'switch', 'select'] as const).map((booleanEditor) => ({
                  value: booleanEditor,
                  label: tr(`settingsPages.liveBoolean_${booleanEditor}`),
                }))}
                onChange={(booleanEditor) => editLiveSetting({ booleanEditor })}
              />
            </SettingRow>
            <SettingToggle
              label={tr('settingsPages.livePreferFormatted')}
              hint={tr('settingsPages.livePreferFormattedHint')}
              value={effectiveLiveSettings.preferFormattedValues}
              disabled={['uncertain', 'error-reverted'].includes(liveState.phase)}
              onChange={(preferFormattedValues) => editLiveSetting({ preferFormattedValues })}
            />
            <SettingField
              label={tr('settingsPages.liveAutoCollapse')}
              value={liveNumericForm.values.documentAutoCollapseThreshold}
              keyboardType="numeric"
              editable={!['uncertain', 'error-reverted'].includes(liveState.phase)}
              onChangeText={(value) =>
                editLiveNumericSetting('documentAutoCollapseThreshold', value)
              }
            />

            <SettingToggle
              label={tr('settingsPages.liveFileTransfer')}
              hint={tr('settingsPages.liveFileTransferHint')}
              value={effectiveLiveSettings.managedTransfersEnabled}
              disabled={['uncertain', 'error-reverted'].includes(liveState.phase)}
              onChange={(managedTransfersEnabled) => editLiveSetting({ managedTransfersEnabled })}
            />
            <SettingField
              label={tr('settingsPages.liveMaxUpload')}
              value={liveNumericForm.values.maximumUploadBytes}
              keyboardType="numeric"
              editable={!['uncertain', 'error-reverted'].includes(liveState.phase)}
              onChangeText={(value) => editLiveNumericSetting('maximumUploadBytes', value)}
            />
            {!liveNumericValidation.valid ? (
              <Label tone="error" size={11}>
                {liveNumericValidation.reason}
              </Label>
            ) : null}
            <SettingActions>
              <Button
                title={tr('settingsPages.saveChanges')}
                small
                disabled={liveState.phase !== 'dirty' || !liveNumericValidation.valid}
                onPress={() => void dispatchRegistered('settings:save-live-mibs')}
              />
              <Button
                title={tr('settingsPages.cancelRevert')}
                small
                variant="ghost"
                disabled={!liveController.canCancel(liveScopeKey)}
                onPress={() => void dispatchRegistered('settings:cancel-live-mibs')}
              />
              {liveState.phase === 'error-reverted' ? (
                <>
                  <Button
                    title={tr('settingsPages.retry')}
                    small
                    variant="ghost"
                    onPress={() => void dispatchRegistered('settings:retry-live-mibs')}
                  />
                  <Button
                    title={tr('settingsPages.acknowledge')}
                    small
                    variant="ghost"
                    onPress={() => void dispatchRegistered('settings:acknowledge-live-mibs')}
                  />
                </>
              ) : null}
              {liveState.phase === 'uncertain' ? (
                <Button
                  title={tr('settingsPages.checkRemote')}
                  small
                  variant="ghost"
                  onPress={() => void dispatchRegistered('settings:reconcile-live-mibs')}
                />
              ) : null}
            </SettingActions>
            <Label
              tone={
                ['success', 'confirmed'].includes(liveState.phase)
                  ? 'ok'
                  : ['error-reverted', 'conflict'].includes(liveState.phase)
                    ? 'error'
                    : liveState.phase === 'dirty'
                      ? 'warn'
                      : 'dim'
              }
              size={11}
            >
              {liveMibSettingsStatusText(liveState)}
            </Label>
          </>
        )}
      </SettingsBlock>
    </>
  );
}
