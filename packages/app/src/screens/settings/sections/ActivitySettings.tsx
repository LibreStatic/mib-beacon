import { View } from 'react-native';
import { Button, Card, Field, Label, Mono, Pill, Row, SectionTitle, Text } from '@mibbeacon/ui';
import { packetRetentionStatusText } from '../../../packet-retention-transaction';
import { styles } from '../shared';
import type { SettingsModel } from '../model';

export function ActivitySettings({ model }: { model: SettingsModel }) {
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
      <Card>
        <SectionTitle>Packet capture storage</SectionTitle>
        <Label tone="dim" size={11}>
          The live console keeps a bounded RAM feed. Final packet records are also stored as rolling
          JSON Lines text up to this limit; 0 disables disk persistence.
        </Label>
        {packetRetentionReadiness.phase === 'loading' ||
        packetRetentionReadiness.phase === 'unloaded' ? (
          <Label tone="dim" size={11}>
            Loading the authoritative packet retention status…
          </Label>
        ) : packetRetentionReadiness.phase === 'error' ? (
          <>
            <Label tone="error" size={11}>
              Packet retention could not be loaded. {packetRetentionReadiness.error}
            </Label>
            <Button
              title="Retry loading"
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
            <Row style={styles.wrap}>
              <Field
                label="Retention (MiB, 0–256)"
                value={packetRetention}
                onChangeText={(text) => packetRetentionController.edit(text)}
                editable={!['uncertain', 'error-reverted'].includes(packetRetentionState.phase)}
                keyboardType="number-pad"
              />
              <Button
                title="Save limit"
                small
                disabled={
                  packetRetentionState.phase !== 'dirty' || !packetRetentionValidation.valid
                }
                onPress={() => void dispatchRegistered('settings:save-packet-retention')}
              />
              <Button
                title="Cancel / revert"
                small
                variant="ghost"
                disabled={!packetRetentionController.canCancel()}
                onPress={() => void dispatchRegistered('settings:cancel-packet-retention')}
              />
              {packetRetentionState.phase === 'error-reverted' ? (
                <>
                  <Button
                    title="Retry"
                    small
                    variant="ghost"
                    onPress={() => void dispatchRegistered('settings:retry-packet-retention')}
                  />
                  <Button
                    title="Acknowledge"
                    small
                    variant="ghost"
                    onPress={() => void dispatchRegistered('settings:acknowledge-packet-retention')}
                  />
                </>
              ) : null}
              {packetRetentionState.phase === 'uncertain' ? (
                <Button
                  title="Check remote value"
                  small
                  variant="ghost"
                  onPress={() => void dispatchRegistered('settings:reconcile-packet-retention')}
                />
              ) : null}
              <Button
                title="Open packet console"
                small
                variant="ghost"
                onPress={() => void dispatchRegistered('settings:open-packet-console')}
              />
              {authoritativePacketStatus?.persistence === 'degraded' ? (
                <Button
                  title={
                    packetStatusOperation.phase === 'updating'
                      ? 'Retrying disk writes…'
                      : 'Retry disk writes'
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
            </Row>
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
                Disk-write retry {packetStatusOperation.phase}. {packetStatusOperation.error}
              </Label>
            ) : null}
          </>
        )}
        <Row style={styles.wrap}>
          <Pill
            text={(authoritativePacketStatus?.persistence ?? 'loading').toUpperCase()}
            color={
              authoritativePacketStatus?.persistence === 'degraded'
                ? t.error
                : authoritativePacketStatus?.persistence === 'disabled'
                  ? t.textDim
                  : t.ok
            }
          />
          <Label tone="dim" size={10}>
            {((authoritativePacketStatus?.persistedBytes ?? 0) / 1024 / 1024).toFixed(2)} MiB
            persisted
          </Label>
        </Row>
        {authoritativePacketStatus?.warning ? (
          <Label tone="error" size={11}>
            {authoritativePacketStatus.warning}
          </Label>
        ) : null}
        <Label tone="warn" size={10}>
          Raw SNMP can contain community strings and unencrypted values. PCAPNG exports keep exact
          UDP payload bytes and mark reconstructed IP/UDP headers in packet comments.
        </Label>
      </Card>
      <Card>
        <SectionTitle>Recent resolver activity</SectionTitle>
        {!history.length ? (
          <Label tone="dim" size={12}>
            No resolver operations yet.
          </Label>
        ) : null}
        {history.slice(0, 30).map((entry) => (
          <View key={entry.handleId} style={[styles.historyRow, { borderBottomColor: t.border }]}>
            <Pill
              text={entry.status}
              color={entry.status === 'done' ? t.ok : entry.status === 'partial' ? t.warn : t.error}
            />
            <View style={{ flex: 1 }}>
              <Mono dim size={10} numberOfLines={1}>
                {entry.handleId}
              </Mono>
              <Text style={{ color: t.textDim, fontSize: 10 }}>
                {new Date(entry.finishedAt).toLocaleString()}
              </Text>
            </View>
          </View>
        ))}
      </Card>
    </>
  );
}
