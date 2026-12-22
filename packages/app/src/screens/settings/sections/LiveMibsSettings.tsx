import { SelectField } from '../../../components/query/SelectField';
import { useTranslate } from '../../../i18n/context';
import { View } from 'react-native';
import {
  Button,
  Card,
  Field,
  Label,
  Pill,
  Row,
  SectionTitle,
  SegmentedControl,
} from '@mibbeacon/ui';
import { QueryResultLimitSetting } from '../../../components/query/QueryResultLimitSetting';
import {
  LIVE_MIB_GLOBAL_SCOPE,
  liveMibAgentScopeKey,
  liveMibSettingsStatusText,
} from '../../../live-mib-settings-transaction';
import { SettingToggle, styles } from '../shared';
import type { SettingsModel } from '../model';

export function LiveMibsSettings({ model }: { model: SettingsModel }) {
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
  const translate = useTranslate();
  return (
    <>
      <QueryResultLimitSetting />
      <Card>
        <View style={styles.sectionHead}>
          <View style={styles.sectionHeadCopy}>
            <SectionTitle>Live MIBs</SectionTitle>
            <Label tone="dim" size={11}>
              Safe global defaults with optional overrides for each saved agent.
            </Label>
          </View>
          <Pill
            text={liveAgentId ? 'AGENT OVERRIDE' : 'GLOBAL DEFAULT'}
            color={liveAgentId ? t.accent : t.textDim}
          />
        </View>

        <SelectField
          label="Configuration scope"
          value={
            agentProfiles.find((profile) => profile.id === liveAgentId)?.name ?? 'Global defaults'
          }
          selectedKey={liveAgentId ?? ''}
          options={[
            { key: '', label: 'Global defaults' },
            ...agentProfiles.map((profile) => ({ key: profile.id, label: profile.name })),
          ]}
          onSelect={(key) => setLiveAgentId(key || null)}
          closeLabel={translate('settingsUi.close')}
        />
        {liveAgentId ? (
          <Button
            title="Reset agent overrides"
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
                ? `Unable to load this scope: ${liveReadiness.error}`
                : 'Loading authoritative Live MIB settings…'}
            </Label>
            {liveReadiness.phase === 'error' ? (
              <Button
                title="Retry loading"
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
            <Label size={11}>Refresh strategy</Label>
            <SegmentedControl
              label="Refresh strategy"
              value={effectiveLiveSettings.refreshMode}
              options={(['adaptive', 'fixed', 'manual'] as const).map((value) => ({
                value: value,
                label: String(value),
              }))}
              onChange={(value) => editLiveSetting({ refreshMode: value })}
            />
            <Row style={styles.wrap}>
              <Field
                label="Refresh interval (ms)"
                value={liveNumericForm.values.refreshIntervalMs}
                keyboardType="numeric"
                editable={!['uncertain', 'error-reverted'].includes(liveState.phase)}
                onChangeText={(value) => editLiveNumericSetting('refreshIntervalMs', value)}
              />
              <Field
                label="Stale after (ms)"
                value={liveNumericForm.values.staleAfterMs}
                keyboardType="numeric"
                editable={!['uncertain', 'error-reverted'].includes(liveState.phase)}
                onChangeText={(value) => editLiveNumericSetting('staleAfterMs', value)}
              />
            </Row>
            <SettingToggle
              label="Pause adaptive polling while hidden"
              hint="Avoid background device load when the Live MIBs workspace is not visible."
              value={effectiveLiveSettings.pauseWhenHidden}
              disabled={['uncertain', 'error-reverted'].includes(liveState.phase)}
              onChange={(pauseWhenHidden) => editLiveSetting({ pauseWhenHidden })}
            />

            <Label size={11}>Scan workers</Label>
            <SegmentedControl
              label="Scan workers"
              value={effectiveLiveSettings.scanConcurrency}
              options={[1, 2, 4, 8].map((scanConcurrency) => ({
                value: scanConcurrency,
                label: String(
                  scanConcurrency === 1 ? '1 · sequential' : `${scanConcurrency} · concurrent`,
                ),
              }))}
              onChange={(scanConcurrency) => editLiveSetting({ scanConcurrency })}
            />
            {effectiveLiveSettings.scanConcurrency > 1 ? (
              <Label tone="warn" size={10}>
                Concurrent scans open multiple SNMP sessions to this agent. Reduce the setting if
                the device drops requests or becomes CPU constrained.
              </Label>
            ) : null}
            <SettingToggle
              label="Show read-only objects"
              hint="Off keeps the document tree focused on editable values. Locked values remain available when enabled."
              value={effectiveLiveSettings.showReadOnly}
              disabled={['uncertain', 'error-reverted'].includes(liveState.phase)}
              onChange={(showReadOnly) => editLiveSetting({ showReadOnly })}
            />

            <Label size={11}>Write trigger</Label>
            <SegmentedControl
              label="Write trigger"
              value={effectiveLiveSettings.writeMode}
              options={(['confirm', 'blur', 'change'] as const).map((writeMode) => ({
                value: writeMode,
                label: String(
                  writeMode === 'confirm'
                    ? 'Confirm every Set'
                    : writeMode === 'blur'
                      ? 'Send on blur'
                      : 'Send on change',
                ),
              }))}
              onChange={(writeMode) => editLiveSetting({ writeMode })}
            />
            {effectiveLiveSettings.writeMode === 'change' ? (
              <Field
                label="Change debounce (0–2000 ms)"
                value={liveNumericForm.values.writeDebounceMs}
                keyboardType="numeric"
                editable={!['uncertain', 'error-reverted'].includes(liveState.phase)}
                onChangeText={(value) => editLiveNumericSetting('writeDebounceMs', value)}
              />
            ) : null}
            <SettingToggle
              label="Verify successful Sets"
              hint="Read the value back from the device before showing the edit as confirmed."
              value={effectiveLiveSettings.verifyWrites}
              disabled={['uncertain', 'error-reverted'].includes(liveState.phase)}
              onChange={(verifyWrites) => editLiveSetting({ verifyWrites })}
            />

            <Label size={11}>Two-state values</Label>
            <SegmentedControl
              label="Two-state values"
              value={effectiveLiveSettings.booleanEditor}
              options={(['auto', 'switch', 'select'] as const).map((booleanEditor) => ({
                value: booleanEditor,
                label: String(booleanEditor),
              }))}
              onChange={(booleanEditor) => editLiveSetting({ booleanEditor })}
            />
            <SettingToggle
              label="Prefer formatted values"
              hint="Use enum labels and DISPLAY-HINT output while preserving raw values underneath."
              value={effectiveLiveSettings.preferFormattedValues}
              disabled={['uncertain', 'error-reverted'].includes(liveState.phase)}
              onChange={(preferFormattedValues) => editLiveSetting({ preferFormattedValues })}
            />
            <Field
              label="Auto-collapse object after instances"
              value={liveNumericForm.values.documentAutoCollapseThreshold}
              keyboardType="numeric"
              editable={!['uncertain', 'error-reverted'].includes(liveState.phase)}
              onChangeText={(value) =>
                editLiveNumericSetting('documentAutoCollapseThreshold', value)
              }
            />

            <SettingToggle
              label="Enable managed file-transfer workflows"
              hint="Required for vendor adapters that stage a file outside the SNMP message. Off by default."
              value={effectiveLiveSettings.managedTransfersEnabled}
              disabled={['uncertain', 'error-reverted'].includes(liveState.phase)}
              onChange={(managedTransfersEnabled) => editLiveSetting({ managedTransfersEnabled })}
            />
            <Field
              label="Maximum staged upload bytes"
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
            <Row style={styles.wrap}>
              <Button
                title="Save changes"
                small
                disabled={liveState.phase !== 'dirty' || !liveNumericValidation.valid}
                onPress={() => void dispatchRegistered('settings:save-live-mibs')}
              />
              <Button
                title="Cancel / revert"
                small
                variant="ghost"
                disabled={!liveController.canCancel(liveScopeKey)}
                onPress={() => void dispatchRegistered('settings:cancel-live-mibs')}
              />
              {liveState.phase === 'error-reverted' ? (
                <>
                  <Button
                    title="Retry"
                    small
                    variant="ghost"
                    onPress={() => void dispatchRegistered('settings:retry-live-mibs')}
                  />
                  <Button
                    title="Acknowledge"
                    small
                    variant="ghost"
                    onPress={() => void dispatchRegistered('settings:acknowledge-live-mibs')}
                  />
                </>
              ) : null}
              {liveState.phase === 'uncertain' ? (
                <Button
                  title="Check remote value"
                  small
                  variant="ghost"
                  onPress={() => void dispatchRegistered('settings:reconcile-live-mibs')}
                />
              ) : null}
            </Row>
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
      </Card>
    </>
  );
}
