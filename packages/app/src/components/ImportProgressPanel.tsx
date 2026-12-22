import { useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Label, Mono, Pill, useTheme } from '@mibbeacon/ui';
import { useEngine, useEngineOwnership } from '../engine-context';
import { useAppStore } from '../store';
import { cancelActiveParserImport, getParserProgressSnapshot, subscribeParserProgress } from '../file-import';
import { cancelImport } from '../actions';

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
  const parser = useSyncExternalStore(
    subscribeParserProgress,
    getParserProgressSnapshot,
    getParserProgressSnapshot,
  );
  const parserBusy = parser.stage === 'queued' || parser.stage === 'parsing' || parser.stage === 'applying';
  const visible = busy || importStatus || parser.stage;
  const parserCount = parser.total > 0 ? `${parser.completed}/${parser.total}` : null;
  return (
    <>
      {visible ? (
        <View
          style={[styles.progressPanel, { borderColor: t.border, backgroundColor: t.surfaceAlt }]}
        >
          <View style={styles.eyebrowRow}>
            <Label tone={parser.stage === 'failed' || importStatus?.state === 'error' ? 'error' : 'dim'} size={11}>
              {parserBusy
                ? `parser ${parser.stage}`
                : busy
                  ? (importStatus?.state ?? 'starting resolver')
                  : (parser.stage ?? importStatus?.state ?? 'finished')}
            </Label>
            {parserCount ? <Pill text={parserCount} color={t.accent} /> : total > 0 ? <Pill text={`${completed}/${total}`} color={t.accent} /> : null}
          </View>
          {parser.stage ? (
            <>
              <View style={styles.progressRow}>
                <Pill text={parser.mode ?? 'direct'} color={parser.mode === 'fallback' ? t.warn : t.accent} />
                <Mono dim size={10} numberOfLines={1}>
                  {[parser.file, parser.message].filter(Boolean).join(' · ') || 'Parser review'}
                </Mono>
              </View>
              <Label tone="dim" size={11}>
                Confirmed catalog remains visible; the review is applied atomically by the engine.
              </Label>
            </>
          ) : null}
          {progress.slice(-6).map((item) => (
            <View key={item.id} style={styles.progressRow}>
              <Pill text={item.kind.replaceAll('-', ' ')} />
              <Mono dim size={10} numberOfLines={1}>
                {[item.module, item.sourceId, item.location ?? item.message]
                  .filter(Boolean)
                  .join(' · ')}
              </Mono>
            </View>
          ))}
          {importStatus?.loadedModules.length ? (
            <Label tone="ok" size={11}>
              Resolved: {importStatus.loadedModules.join(', ')}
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
              title="Cancel parser"
              small
              variant="danger"
              onPress={() => {
                cancelActiveParserImport('Parser cancelled by the user');
                if (busy) void cancelImport(engine, ownsEngine);
              }}
            />
          ) : busy ? (
            <Button
              title="Cancel resolution"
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
              Loaded: {lastImport.loaded.join(', ')}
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
