import { View } from 'react-native';
import { Button, Text } from '@mibbeacon/ui';
import { resolverCacheClearStatusText } from '../../../resolver-cache-transaction';
import { formatBytes } from '../shared';
import { SettingActions, SettingRow, SettingsBlock } from '../setting-row';
import type { SettingsModel } from '../model';
import { useTranslate } from '../../../i18n/context';

export function CacheSettings({ model }: { model: SettingsModel }) {
  const tr = useTranslate();
  const { executeAction, ownsEngine, t, cache, cacheClearController, cacheClearState } = model;
  return (
    <>
      <SettingsBlock>
        <SettingRow
          label={tr('settingsPages.cacheModules', { count: cache?.entries ?? 0 })}
          hint={tr('settingsPages.cacheBytes', { bytes: formatBytes(cache?.bytes ?? 0) })}
          inline
        >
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
        </SettingRow>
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
          <SettingActions>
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
          </SettingActions>
        ) : null}
        {cacheClearState.phase === 'uncertain' ? (
          <Button
            title={tr('settingsPages.checkCache')}
            small
            variant="ghost"
            onPress={() => void cacheClearController.reconcile(ownsEngine).catch(() => undefined)}
          />
        ) : null}
      </SettingsBlock>
    </>
  );
}
