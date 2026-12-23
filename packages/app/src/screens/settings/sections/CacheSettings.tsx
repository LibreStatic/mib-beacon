import { View } from 'react-native';
import { Button, Card, Label, Row, SectionTitle, Text } from '@mibbeacon/ui';
import { resolverCacheClearStatusText } from '../../../resolver-cache-transaction';
import { formatBytes, styles } from '../shared';
import type { SettingsModel } from '../model';
import { useTranslate } from '../../../i18n/context';

export function CacheSettings({ model }: { model: SettingsModel }) {
  const tr = useTranslate();
  const { executeAction, ownsEngine, t, cache, cacheClearController, cacheClearState } = model;
  return (
    <>
      <Card>
        <View style={styles.sectionHead}>
          <View style={styles.sectionHeadCopy}>
            <SectionTitle>{tr('settingsUi.cacheTitle')}</SectionTitle>
            <Text style={{ color: t.text, fontSize: 20, fontWeight: '800' }}>
              {tr('settingsPages.cacheModules', { count: cache?.entries ?? 0 })}
            </Text>
            <Label tone="dim" size={11}>
              {tr('settingsPages.cacheBytes', { bytes: formatBytes(cache?.bytes ?? 0) })}
            </Label>
          </View>
          <Button
            title={tr('settingsPages.clearCache')}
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
              title={tr('settingsPages.retryClear')}
              small
              onPress={() => void cacheClearController.retry(ownsEngine).catch(() => undefined)}
            />
            <Button
              title={tr('settingsPages.dismiss')}
              small
              variant="ghost"
              onPress={() => cacheClearController.acknowledge()}
            />
          </Row>
        ) : null}
        {cacheClearState.phase === 'uncertain' ? (
          <Button
            title={tr('settingsPages.checkCache')}
            small
            variant="ghost"
            onPress={() => void cacheClearController.reconcile(ownsEngine).catch(() => undefined)}
          />
        ) : null}
      </Card>
    </>
  );
}
