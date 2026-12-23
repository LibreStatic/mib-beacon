import { StyleSheet, View } from 'react-native';
import { Button, Chip, Field, Label, Pill, Row, useTheme } from '@mibbeacon/ui';
import { useTranslate } from '../../i18n/context';
import {
  patternChangeName,
  type PatternPersistentCollectionsController,
} from '../../pattern-persistent-collections';
import { Disclosure, type GraphsToolState } from './GraphsTool';
import { styles, type ToolContext } from './shared';

export function PatternTracer({
  tool,
  context,
  patterns,
  selected,
  patternHandle,
  patternStopping,
  patternBlocked,
  onStart,
  onStop,
}: {
  tool: GraphsToolState;
  context: ToolContext;
  patterns: PatternPersistentCollectionsController;
  selected: string[];
  patternHandle: string | null;
  patternStopping: boolean;
  patternBlocked: boolean;
  onStart: () => void;
  onStop: () => void;
}) {
  const t = useTheme();
  const translate = useTranslate();
  const { ownsEngine, report } = context;
  const patternSnapshot = patterns.snapshot();
  const chartPatterns = patternSnapshot.sessions.filter((session) =>
    session.seriesIds.some((id) => selected.includes(id)),
  );
  const failed =
    patternSnapshot.readiness.phase === 'error' ||
    ['error-reverted', 'uncertain', 'conflict'].includes(patternSnapshot.phase);
  return (
    <Disclosure
      title={translate('toolsUi.patternTracer')}
      initiallyOpen={false}
      // A running or failed trace must not hide behind a closed panel.
      forceOpen={Boolean(patternHandle) || failed}
      badge={
        patternHandle ? (
          <Pill
            text={
              patternStopping
                ? translate('toolScreens.stopping')
                : translate('toolScreens.runningUpper')
            }
            color={t.warn}
          />
        ) : null
      }
    >
      <Label tone="dim" size={10}>
        {translate('toolScreens.patternIntro')}
      </Label>
      <Row style={styles.wrap}>
        <Chip
          label={translate('toolScreens.activeTest')}
          active={tool.patternMode === 'active'}
          onPress={() => tool.setPatternMode('active')}
        />
        <Chip
          label={translate('toolScreens.annotate')}
          active={tool.patternMode === 'passive'}
          onPress={() => tool.setPatternMode('passive')}
        />
      </Row>
      <Row style={styles.wrap}>
        <Field
          label={translate('toolScreens.name')}
          value={tool.patternName}
          onChangeText={tool.setPatternName}
        />
        <Field
          label={translate('toolScreens.cadenceMs')}
          value={tool.patternCadence}
          onChangeText={tool.setPatternCadence}
          keyboardType="numeric"
        />
        {tool.patternMode === 'active' ? (
          <Field
            label={translate('toolScreens.durationMs')}
            value={tool.patternDuration}
            onChangeText={tool.setPatternDuration}
            keyboardType="numeric"
          />
        ) : (
          <>
            <Field
              label={translate('toolScreens.startIso')}
              value={tool.patternStart}
              onChangeText={tool.setPatternStart}
            />
            <Field
              label={translate('toolScreens.endIso')}
              value={tool.patternEnd}
              onChangeText={tool.setPatternEnd}
            />
          </>
        )}
      </Row>
      <Row style={styles.wrap}>
        <Button
          title={
            tool.patternMode === 'active'
              ? translate('toolScreens.startPatternShort')
              : translate('toolScreens.annotate')
          }
          small
          disabled={!selected.length || Boolean(patternHandle) || patternBlocked}
          onPress={onStart}
        />
        {patternHandle ? (
          <Button
            title={
              patternStopping
                ? translate('toolScreens.stoppingButton')
                : translate('toolScreens.stop')
            }
            small
            variant="danger"
            disabled={patternStopping || patternBlocked}
            onPress={onStop}
          />
        ) : null}
        <Label tone="dim" size={10}>
          {translate('toolScreens.markerColor', { color: tool.patternTraceColor })}
        </Label>
      </Row>
      {patternSnapshot.phase !== 'confirmed' ? (
        <Label
          tone={
            ['error-reverted', 'uncertain', 'conflict'].includes(patternSnapshot.phase)
              ? 'error'
              : 'dim'
          }
          size={10}
        >
          {patternSnapshot.phase === 'queued'
            ? translate('toolScreens.patternsQueued', { count: patternSnapshot.queued })
            : patternSnapshot.phase === 'updating'
              ? translate('toolScreens.updatingPatterns', {
                  name: patternSnapshot.active
                    ? patternChangeName(patternSnapshot.active)
                    : translate('toolScreens.patterns'),
                })
              : (patternSnapshot.error ??
                translate('toolScreens.patternPersistence', {
                  phase: translate(`toolScreens.patternPhase_${patternSnapshot.phase}`),
                }))}
        </Label>
      ) : null}
      {patternSnapshot.readiness.phase === 'error' ? (
        <Button
          title={translate('toolScreens.retryPatterns')}
          small
          variant="ghost"
          onPress={() => void patterns.load().catch(report)}
        />
      ) : patternSnapshot.phase === 'uncertain' ? (
        <Button
          title={translate('toolScreens.reconcilePatterns')}
          small
          variant="ghost"
          onPress={() => void patterns.reconcile().catch(report)}
        />
      ) : ['error-reverted', 'conflict'].includes(patternSnapshot.phase) ? (
        <Button
          title={translate('toolScreens.ackPatternError')}
          small
          variant="ghost"
          onPress={() => patterns.acknowledge()}
        />
      ) : null}
      {chartPatterns.length ? (
        <Row style={local.list}>
          {chartPatterns.map((session) => (
            <Row key={session.id} style={local.row}>
              <View style={[local.dot, { backgroundColor: session.color }]} />
              <Label size={10}>
                {translate('toolScreens.successful', {
                  name: session.name,
                  mode: session.mode,
                  success: session.successCount,
                  total: session.hitCount,
                })}
              </Label>
              <Button
                title={translate('toolScreens.delete')}
                small
                variant="danger"
                disabled={patternBlocked}
                onPress={() => void patterns.remove(session.id, ownsEngine).catch(report)}
              />
            </Row>
          ))}
        </Row>
      ) : null}
    </Disclosure>
  );
}

const local = StyleSheet.create({
  list: { flexDirection: 'column', alignItems: 'stretch', gap: 6 },
  row: { alignItems: 'center', gap: 6 },
  dot: { width: 9, height: 9, borderRadius: 5 },
});
