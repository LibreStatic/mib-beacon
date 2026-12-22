import { StyleSheet, View } from 'react-native';
import { Button, Chip, Field, Label, Pill, Row, useTheme } from '@mibbeacon/ui';
import { useTranslate } from '../../i18n/context';
import type { PatternPersistentCollectionsController } from '../../pattern-persistent-collections';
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
          <Pill text={patternStopping ? 'STOPPING' : 'RUNNING'} color={t.warn} />
        ) : null
      }
    >
      <Label tone="dim" size={10}>
        Mark repeated requests over the graph and overlay measured response time. Active runs use
        fixed cadence; history mode adds markers without sending traffic.
      </Label>
      <Row style={styles.wrap}>
        <Chip
          label="Active test"
          active={tool.patternMode === 'active'}
          onPress={() => tool.setPatternMode('active')}
        />
        <Chip
          label="Annotate history"
          active={tool.patternMode === 'passive'}
          onPress={() => tool.setPatternMode('passive')}
        />
      </Row>
      <Row style={styles.wrap}>
        <Field label="Name" value={tool.patternName} onChangeText={tool.setPatternName} />
        <Field
          label="Cadence ms"
          value={tool.patternCadence}
          onChangeText={tool.setPatternCadence}
          keyboardType="numeric"
        />
        {tool.patternMode === 'active' ? (
          <Field
            label="Duration ms"
            value={tool.patternDuration}
            onChangeText={tool.setPatternDuration}
            keyboardType="numeric"
          />
        ) : (
          <>
            <Field
              label="Start ISO time"
              value={tool.patternStart}
              onChangeText={tool.setPatternStart}
            />
            <Field label="End ISO time" value={tool.patternEnd} onChangeText={tool.setPatternEnd} />
          </>
        )}
      </Row>
      <Row style={styles.wrap}>
        <Button
          title={tool.patternMode === 'active' ? 'Start pattern' : 'Annotate history'}
          small
          disabled={!selected.length || Boolean(patternHandle) || patternBlocked}
          onPress={onStart}
        />
        {patternHandle ? (
          <Button
            title={patternStopping ? 'Stopping…' : 'Stop'}
            small
            variant="danger"
            disabled={patternStopping || patternBlocked}
            onPress={onStop}
          />
        ) : null}
        <Label tone="dim" size={10}>
          Marker color: {tool.patternTraceColor}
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
            ? `${patternSnapshot.queued} pattern change(s) queued`
            : patternSnapshot.phase === 'updating'
              ? `Updating ${patternSnapshot.active ?? 'patterns'}…`
              : (patternSnapshot.error ?? `Pattern persistence ${patternSnapshot.phase}`)}
        </Label>
      ) : null}
      {patternSnapshot.readiness.phase === 'error' ? (
        <Button
          title="Retry pattern load"
          small
          variant="ghost"
          onPress={() => void patterns.load().catch(report)}
        />
      ) : patternSnapshot.phase === 'uncertain' ? (
        <Button
          title="Reconcile pattern state"
          small
          variant="ghost"
          onPress={() => void patterns.reconcile().catch(report)}
        />
      ) : ['error-reverted', 'conflict'].includes(patternSnapshot.phase) ? (
        <Button
          title="Acknowledge pattern error"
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
                {session.name} · {session.mode} · {session.successCount}/{session.hitCount}{' '}
                successful
              </Label>
              <Button
                title="Delete"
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
