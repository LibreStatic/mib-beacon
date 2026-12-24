import { useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Icon, Label, Mono, Pill, Text, useTheme } from '@mibbeacon/ui';
import { useEngine, useEngineOwnership } from '../engine-context';
import { useTranslate } from '../i18n/context';
import { useAppStore } from '../store';
import {
  cancelActiveParserImport,
  getParserProgressSnapshot,
  subscribeParserProgress,
} from '../file-import';
import { cancelImport } from '../actions';

export function importStateKey<T extends string>(state: T) {
  return state.replaceAll('-', '_') as T extends `${infer Head}-${infer Tail}`
    ? `${Head}_${Tail}`
    : T;
}

const RESOLVER_EVENT_KINDS = [
  'queued',
  'cache-hit',
  'source-attempt',
  'source-found',
  'source-error',
  'source-miss',
  'source-cooldown',
  'failed',
  'done',
] as const;

function isResolverEventKind(kind: string): kind is (typeof RESOLVER_EVENT_KINDS)[number] {
  return (RESOLVER_EVENT_KINDS as readonly string[]).includes(kind);
}

/** Live import progress plus the last import outcome, fed from the shared store. */
export function ImportProgressPanel() {
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const t = useTheme();
  const busy = useAppStore((s) => s.importBusy);
  const lastImport = useAppStore((s) => s.lastImport);
  const importStatus = useAppStore((s) => s.importStatus);
  const progress = useAppStore((s) => s.importProgress);
  const completed = useAppStore((s) => s.importCompleted);
  const total = useAppStore((s) => s.importTotal);
  const translate = useTranslate();
  const stageName = (stage: NonNullable<typeof parser.stage>) =>
    translate(`shellUi.importPanel.stage.${stage}`);
  const stateName = (state: NonNullable<typeof importStatus>['state']) =>
    translate(`shellUi.importPanel.state.${importStateKey(state)}`);
  const eventName = (kind: string) =>
    isResolverEventKind(kind) ? translate(`sourcesUi.event_${kind}`) : kind;
  const parser = useSyncExternalStore(
    subscribeParserProgress,
    getParserProgressSnapshot,
    getParserProgressSnapshot,
  );
  const parserBusy =
    parser.stage === 'queued' || parser.stage === 'parsing' || parser.stage === 'applying';
  const visible = busy || importStatus || parser.stage;
  const parserCount = parser.total > 0 ? `${parser.completed}/${parser.total}` : null;
  return (
    <>
      {visible ? (
        <View
          style={[
            styles.progressPanel,
            { borderColor: t.components.divider, backgroundColor: t.surfaceAlt },
          ]}
        >
          <View style={styles.eyebrowRow}>
            <Label
              tone={parser.stage === 'failed' || importStatus?.state === 'error' ? 'error' : 'dim'}
              size={11}
            >
              {parserBusy
                ? translate('shellUi.importPanel.parser', { stage: stageName(parser.stage!) })
                : busy
                  ? importStatus?.state
                    ? stateName(importStatus.state)
                    : translate('shellUi.importPanel.startingResolver')
                  : parser.stage
                    ? stageName(parser.stage)
                    : importStatus?.state
                      ? stateName(importStatus.state)
                      : translate('shellUi.importPanel.finished')}
            </Label>
            {parserCount ? (
              <Pill text={parserCount} color={t.accent} />
            ) : total > 0 ? (
              <Pill text={`${completed}/${total}`} color={t.accent} />
            ) : null}
          </View>
          {parser.stage ? (
            <>
              <View style={styles.progressRow}>
                <Pill
                  text={translate(`mibs.mode.${parser.mode ?? 'direct'}`)}
                  color={parser.mode === 'fallback' ? t.warn : t.accent}
                />
                <Mono dim size={10} numberOfLines={1}>
                  {[parser.file, parser.message].filter(Boolean).join(' · ') ||
                    translate('shellUi.importPanel.review')}
                </Mono>
              </View>
              <Label tone="dim" size={11}>
                {translate('shellUi.importPanel.reviewHint')}
              </Label>
            </>
          ) : null}
          {progress.slice(-6).map((item) => (
            <View key={item.id} style={styles.progressRow}>
              <Pill text={eventName(item.kind)} />
              <Mono dim size={10} numberOfLines={1}>
                {[item.module, item.sourceId, item.location ?? item.message]
                  .filter(Boolean)
                  .join(' · ')}
              </Mono>
            </View>
          ))}
          {importStatus?.loadedModules.length ? (
            <Label tone="ok" size={11}>
              {translate('shellUi.importPanel.resolved', {
                modules: importStatus.loadedModules.join(', '),
              })}
            </Label>
          ) : null}
          {importStatus?.failures.map((failure, index) => (
            <Label key={`${failure.module}-${index}`} tone="error" size={11}>
              {failure.module ? `${failure.module}: ` : ''}
              {failure.message}
            </Label>
          ))}
          {parserBusy ? (
            <Button
              title={translate('shellUi.importPanel.cancelParser')}
              small
              variant="danger"
              onPress={() => {
                cancelActiveParserImport(translate('shellUi.importPanel.cancelledByUser'));
                if (busy) void cancelImport(engine, ownsEngine);
              }}
            />
          ) : busy ? (
            <Button
              title={translate('shellUi.importPanel.cancelResolution')}
              small
              variant="danger"
              onPress={() => void cancelImport(engine, ownsEngine)}
            />
          ) : null}
        </View>
      ) : null}
      {lastImport ? (
        <View style={styles.importResult}>
          {lastImport.loaded.length ? (
            <Label tone="ok" size={12}>
              {translate('shellUi.importPanel.loaded', { modules: lastImport.loaded.join(', ') })}
            </Label>
          ) : null}
          {lastImport.errors.map((e, i) => (
            <Label key={i} tone="error" size={12}>
              {e.name}: {e.message}
            </Label>
          ))}
        </View>
      ) : null}
    </>
  );
}

/** Why the last import failed, shown on the page: the dialog closes when an import starts. */
export function ImportFailureNotice() {
  const t = useTheme();
  const translate = useTranslate();
  const busy = useAppStore((s) => s.importBusy);
  const lastImport = useAppStore((s) => s.lastImport);
  if (busy || !lastImport?.errors.length) return null;
  const tone = t.components.status.danger;
  return (
    <View accessibilityRole="alert" style={[styles.notice, { backgroundColor: tone.background }]}>
      <Icon name="error" color={tone.foreground} />
      <View style={styles.noticeCopy}>
        {lastImport.errors.slice(0, 3).map((error, index) => (
          <Text key={index} style={{ color: tone.foreground, fontSize: 13 }}>
            {error.name}: {error.message}
          </Text>
        ))}
      </View>
      <Button
        title={translate('mibEditor.viewImport')}
        small
        variant="ghost"
        onPress={() => useAppStore.getState().setBrowserImportOpen(true)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  eyebrowRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  importResult: { marginTop: 4, gap: 4 },
  progressPanel: { borderWidth: 1, borderRadius: 8, padding: 8, gap: 8 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 8,
    margin: 8,
    borderRadius: 8,
  },
  noticeCopy: { flex: 1, minWidth: 0, gap: 4 },
});
