import { sentenceCase } from '../../../sentence-case';
import { View } from 'react-native';
import { Button, Label, Mono, Pill, Row, Text } from '@mibbeacon/ui';
import { packetRetentionStatusText } from '../../../packet-retention-transaction';
import { styles } from '../shared';
import { SettingActions, SettingField, SettingsBlock } from '../setting-row';
import type { SettingsModel } from '../model';
import { useTranslate } from '../../../i18n/context';
import { activeLocale } from '../../../i18n/runtime';
import { importStateKey } from '../../../components/ImportProgressPanel';

export function ActivitySettings({ model }: { model: SettingsModel }) {
  const tr = useTranslate();
  const {
    t,
    history,
    packetRetentionLifetime,
    packetRetentionController,
    packetRetentionState,
    packetRetentionReadiness,
    packetRetentionValidation,
    packetRetention,
    authoritativePacketStatus,
    packetStatusOperation,
    dispatchRegistered,
  } = model;
  return (
    <>
      <SettingsBlock
        title={tr('settingsPages.packetStorage')}
        description={tr('settingsPages.packetStorageNote')}
      >
        {packetRetentionReadiness.phase === 'loading' ||
        packetRetentionReadiness.phase === 'unloaded' ? (
          <Label tone="dim" size={11}>
            {tr('settingsPages.retentionLoading')}
          </Label>
        ) : packetRetentionReadiness.phase === 'error' ? (
          <>
            <Label tone="error" size={11}>
              {tr('settingsPages.retentionFailed', { error: packetRetentionReadiness.error })}
            </Label>
            <Button
              title={tr('settingsPages.liveRetryLoading')}
              small
              variant="ghost"
              onPress={() =>
                void packetRetentionController
                  .load(() => packetRetentionLifetime.engine.packets.status())
                  .catch(() => undefined)
              }
            />
          </>
        ) : (
          <>
            <SettingField
              label={tr('settingsPages.retentionLabel')}
              value={packetRetention}
              onChangeText={(text) => packetRetentionController.edit(text)}
              editable={!['uncertain', 'error-reverted'].includes(packetRetentionState.phase)}
              keyboardType="number-pad"
            />
            <SettingActions>
              <Button
                title={tr('settingsPages.saveLimit')}
                small
                disabled={
                  packetRetentionState.phase !== 'dirty' || !packetRetentionValidation.valid
                }
                onPress={() => void dispatchRegistered('settings:save-packet-retention')}
              />
              <Button
                title={tr('settingsPages.cancelRevert')}
                small
                variant="ghost"
                disabled={!packetRetentionController.canCancel()}
                onPress={() => void dispatchRegistered('settings:cancel-packet-retention')}
              />
              {packetRetentionState.phase === 'error-reverted' ? (
                <>
                  <Button
                    title={tr('settingsPages.retry')}
                    small
                    variant="ghost"
                    onPress={() => void dispatchRegistered('settings:retry-packet-retention')}
                  />
                  <Button
                    title={tr('settingsPages.acknowledge')}
                    small
                    variant="ghost"
                    onPress={() => void dispatchRegistered('settings:acknowledge-packet-retention')}
                  />
                </>
              ) : null}
              {packetRetentionState.phase === 'uncertain' ? (
                <Button
                  title={tr('settingsPages.checkRemote')}
                  small
                  variant="ghost"
                  onPress={() => void dispatchRegistered('settings:reconcile-packet-retention')}
                />
              ) : null}
              <Button
                title={tr('settingsPages.openConsole')}
                small
                variant="ghost"
                onPress={() => void dispatchRegistered('settings:open-packet-console')}
              />
              {authoritativePacketStatus?.persistence === 'degraded' ? (
                <Button
                  title={
                    packetStatusOperation.phase === 'updating'
                      ? tr('settingsPages.retryingDisk')
                      : tr('settingsPages.retryDisk')
                  }
                  small
                  variant="ghost"
                  disabled={packetStatusOperation.phase === 'updating'}
                  onPress={() =>
                    void packetRetentionController.runStatusOperation(
                      () => packetRetentionLifetime.engine.packets.retryPersistence(),
                      () => packetRetentionLifetime.engine.packets.status(),
                    )
                  }
                />
              ) : null}
            </SettingActions>
            {!packetRetentionValidation.valid ? (
              <Label tone="error" size={11}>
                {packetRetentionValidation.reason}
              </Label>
            ) : null}
            <Label
              tone={
                ['error-reverted', 'uncertain', 'conflict'].includes(packetRetentionState.phase)
                  ? 'error'
                  : packetRetentionState.phase === 'dirty'
                    ? 'warn'
                    : ['confirmed', 'success'].includes(packetRetentionState.phase)
                      ? 'ok'
                      : 'dim'
              }
              size={11}
            >
              {packetRetentionStatusText(packetRetentionState)}
            </Label>
            {packetStatusOperation.phase === 'error' ||
            packetStatusOperation.phase === 'uncertain' ? (
              <Label tone="error" size={11}>
                {tr('settingsPages.diskRetryStatus', {
                  phase: tr(`settingsPages.diskPhase_${packetStatusOperation.phase}`),
                  error: packetStatusOperation.error,
                })}
              </Label>
            ) : null}
          </>
        )}
        <Row style={styles.wrap}>
          <Pill
            text={sentenceCase(authoritativePacketStatus?.persistence ?? 'loading')}
            color={
              authoritativePacketStatus?.persistence === 'degraded'
                ? t.error
                : authoritativePacketStatus?.persistence === 'disabled'
                  ? t.textDim
                  : t.ok
            }
          />
          <Label tone="dim" size={10}>
            {tr('settingsPages.persisted', {
              value: ((authoritativePacketStatus?.persistedBytes ?? 0) / 1024 / 1024).toFixed(2),
            })}
          </Label>
        </Row>
        {authoritativePacketStatus?.warning ? (
          <Label tone="error" size={11}>
            {authoritativePacketStatus.warning}
          </Label>
        ) : null}
        <Label tone="warn" size={10}>
          {tr('settingsPages.rawSnmpWarning')}
        </Label>
      </SettingsBlock>
      <SettingsBlock title={tr('settingsPages.resolverActivity')}>
        {!history.length ? (
          <Label tone="dim" size={12}>
            {tr('settingsPages.noResolverOps')}
          </Label>
        ) : null}
        {history.slice(0, 30).map((entry) => (
          <View key={entry.handleId} style={[styles.historyRow, { borderBottomColor: t.border }]}>
            <Pill
              text={tr(`shellUi.importPanel.state.${importStateKey(entry.status)}`)}
              color={entry.status === 'done' ? t.ok : entry.status === 'partial' ? t.warn : t.error}
            />
            <View style={{ flex: 1 }}>
              <Mono dim size={10} numberOfLines={1}>
                {entry.handleId}
              </Mono>
              <Text style={{ color: t.textDim, fontSize: 10 }}>
                {new Date(entry.finishedAt).toLocaleString(activeLocale())}
              </Text>
            </View>
          </View>
        ))}
      </SettingsBlock>
    </>
  );
}
