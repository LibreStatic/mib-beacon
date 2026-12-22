import { View } from 'react-native';
import { Button, Card, Label, Row, SectionTitle, Text } from '@mibbeacon/ui';
import { resolverCacheClearStatusText } from '../../../resolver-cache-transaction';
import { formatBytes, styles } from '../shared';
import type { SettingsModel } from '../model';

export function CacheSettings({ model }: { model: SettingsModel }) {
  const { executeAction, ownsEngine, t, cache, cacheClearController, cacheClearState } = model;
  return (
    <>
      <Card>
        <View style={styles.sectionHead}>
          <View style={styles.sectionHeadCopy}>
            <SectionTitle>Dependency cache</SectionTitle>
            <Text style={{ color: t.text, fontSize: 20, fontWeight: '800' }}>
              {cache?.entries ?? 0} modules
            </Text>
            <Label tone="dim" size={11}>
              {formatBytes(cache?.bytes ?? 0)} on the engine host
            </Label>
          </View>
          <Button
            title="Clear cache"
            small
            variant="danger"
            disabled={
              !cache?.entries || ['queued', 'updating', 'uncertain'].includes(cacheClearState.phase)
            }
            onPress={() =>
              void executeAction('settings:clear-resolver-cache').catch(() => undefined)
            }
          />
        </View>
        <View role="status" accessibilityLiveRegion="polite">
          <Text
            style={{
              color:
                cacheClearState.phase === 'success'
                  ? t.ok
                  : cacheClearState.phase === 'confirmed'
                    ? t.textDim
                    : t.warn,
              fontSize: 12,
            }}
          >
            {resolverCacheClearStatusText(cacheClearState)}
          </Text>
        </View>
        {cacheClearState.phase === 'error-reverted' || cacheClearState.phase === 'conflict' ? (
          <Row>
            <Button
              title="Retry clear"
              small
              onPress={() => void cacheClearController.retry(ownsEngine).catch(() => undefined)}
            />
            <Button
              title="Dismiss"
              small
              variant="ghost"
              onPress={() => cacheClearController.acknowledge()}
            />
          </Row>
        ) : null}
        {cacheClearState.phase === 'uncertain' ? (
          <Button
            title="Check engine cache"
            small
            variant="ghost"
            onPress={() => void cacheClearController.reconcile(ownsEngine).catch(() => undefined)}
          />
        ) : null}
      </Card>
    </>
  );
}
