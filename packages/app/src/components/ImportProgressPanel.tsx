import { useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Label, Mono, Pill, useTheme } from '@mibbeacon/ui';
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
          style={[styles.progressPanel, { borderColor: t.border, backgroundColor: t.surfaceAlt }]}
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

const styles = StyleSheet.create({
  eyebrowRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  importResult: { marginTop: 4, gap: 2 },
  progressPanel: { borderWidth: 1, borderRadius: 9, padding: 9, gap: 6 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
});
