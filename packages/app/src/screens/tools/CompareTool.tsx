import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { WalkDiffRow, WalkSnapshotSummary } from '@mibbeacon/core/client';
import {
  Button,
  Card,
  Chip,
  Field,
  Label,
  Mono,
  Pill,
  Row,
  SectionTitle,
  useTheme,
} from '@mibbeacon/ui';
import { useTranslate } from '../../i18n/context';
import { shareText } from '../../share-text';
import {
  errorMessage,
  styles,
  ToolTargetSelector,
  type RunToolStart,
  type ToolContext,
} from './shared';

export function useCompareTool(
  { engine, ownsEngine, report }: ToolContext,
  runToolStart: RunToolStart,
) {
  const [agentA, setAgentA] = useState('');
  const [agentB, setAgentB] = useState('');
  const [oid, setOid] = useState('1.3.6.1.2.1');
  const [rows, setRows] = useState<WalkDiffRow[]>([]);
  const [handle, setHandle] = useState<string | null>(null);
  const [differencesOnly, setDifferencesOnly] = useState(true);
  const [walkA, setWalkA] = useState('');
  const [walkB, setWalkB] = useState('');
  const [keyColumn, setKeyColumn] = useState('');
  const [unrecognized, setUnrecognized] = useState<{ a: number; b: number } | null>(null);
  const [snapshots, setSnapshots] = useState<WalkSnapshotSummary[]>([]);
  const [snapshotA, setSnapshotA] = useState('');
  const [snapshotB, setSnapshotB] = useState('');
  const [error, setError] = useState<string | null>(null);
  const handleRef = useRef<string | null>(null);

  useEffect(() => {
    const off = engine.events.subscribe('tools', (event) => {
      if (!ownsEngine() || !handleRef.current || event.handleId !== handleRef.current) return;
      if (event.kind === 'compare-result') setRows(event.payload as WalkDiffRow[]);
      if (event.kind === 'error') setError((event.payload as { message: string }).message);
      if (['done', 'cancelled', 'error'].includes(event.kind)) setHandle(null);
    });
    return () => {
      off();
      if (handleRef.current)
        void engine.tools.compare.cancel(handleRef.current).catch(() => undefined);
    };
  }, [engine, ownsEngine]);

  /** A new comparison starts from nothing, so a failure cannot leave old rows on screen. */
  const reset = () => {
    setRows([]);
    setUnrecognized(null);
    setError(null);
  };
  const toggleAgent = (id: string) => {
    if (id === agentA) setAgentA('');
    else if (id === agentB) setAgentB('');
    else if (!agentA) setAgentA(id);
    else setAgentB(id);
  };
  const toggleSnapshot = (id: string) => {
    if (id === snapshotA) setSnapshotA('');
    else if (id === snapshotB) setSnapshotB('');
    else if (!snapshotA) setSnapshotA(id);
    else setSnapshotB(id);
  };
  const addTarget = (id: string) => {
    if (!agentA) setAgentA(id);
    else setAgentB(id);
  };
  const start = () => {
    reset();
    return runToolStart(
      'tools-compare',
      () => engine.tools.compare.start({ agentAId: agentA, agentBId: agentB, baseOid: oid }),
      (id) => engine.tools.compare.cancel(id),
      (id) => {
        handleRef.current = id;
        setHandle(id);
      },
    );
  };
  const cancel = () => (handle ? engine.tools.compare.cancel(handle) : undefined);
  const compareSnapshots = () => {
    reset();
    void engine.tools.compare
      .snapshots(snapshotA, snapshotB)
      .then((next) => ownsEngine() && setRows(next))
      .catch((caught) => ownsEngine() && setError(errorMessage(caught)));
  };
  const compareText = () => {
    reset();
    const column = keyColumn.trim();
    void engine.tools.compare
      .textReport(walkA, walkB, column ? { keyColumnOid: column } : undefined)
      .then((result) => {
        if (!ownsEngine()) return;
        setRows(result.rows);
        setUnrecognized({ a: result.unrecognizedA, b: result.unrecognizedB });
      })
      .catch((caught) => ownsEngine() && report(caught));
  };

  return {
    agentA,
    agentB,
    toggleAgent,
    addTarget,
    oid,
    setOid,
    rows,
    handle,
    differencesOnly,
    setDifferencesOnly,
    walkA,
    setWalkA,
    walkB,
    setWalkB,
    keyColumn,
    setKeyColumn,
    unrecognized,
    snapshots,
    setSnapshots,
    snapshotA,
    snapshotB,
    toggleSnapshot,
    error,
    start,
    cancel,
    compareSnapshots,
    compareText,
  };
}

export function CompareTool({
  tool,
  context,
  onAddTarget,
  onStart,
  onCancel,
}: {
  tool: ReturnType<typeof useCompareTool>;
  context: ToolContext;
  onAddTarget: () => void;
  onStart: () => void;
  onCancel: () => void;
}) {
  const translate = useTranslate();
  const { agentA, agentB } = tool;
  return (
    <>
      <ToolTargetSelector
        agents={context.agents}
        description={translate('toolScreens.compareNeeds')}
        emptyTitle={translate('toolScreens.startComparison')}
        onAddTarget={onAddTarget}
        onToggle={tool.toggleAgent}
        selected={[agentA, agentB].filter(Boolean)}
        title={translate('toolScreens.stepTwoTargets')}
      />
      <Card>
        <SectionTitle>{translate('toolScreens.stepLive')}</SectionTitle>
        {agentA && agentB ? (
          <>
            <Field
              label={translate('toolScreens.subtreeOid')}
              value={tool.oid}
              onChangeText={tool.setOid}
            />
            <Row>
              <Button
                title={
                  tool.handle
                    ? translate('toolScreens.comparing')
                    : translate('toolScreens.compareWalks')
                }
                disabled={Boolean(tool.handle)}
                onPress={onStart}
              />
              <Button
                title={translate('toolScreens.cancel')}
                variant="ghost"
                disabled={!tool.handle}
                onPress={onCancel}
              />
            </Row>
          </>
        ) : (
          <Label tone="dim">{translate('toolScreens.compareAbove')}</Label>
        )}
      </Card>
      <Card>
        <SectionTitle>{translate('toolScreens.snapshotDiff')}</SectionTitle>
        <Row style={styles.wrap}>
          {tool.snapshots.map((snapshot) => (
            <Chip
              key={snapshot.id}
              label={snapshot.name}
              active={snapshot.id === tool.snapshotA || snapshot.id === tool.snapshotB}
              onPress={() => tool.toggleSnapshot(snapshot.id)}
            />
          ))}
        </Row>
        <Button
          title={translate('toolScreens.compareSnapshots')}
          disabled={!tool.snapshotA || !tool.snapshotB}
          onPress={tool.compareSnapshots}
        />
        {!tool.snapshotA || !tool.snapshotB ? (
          <Label tone="dim">{translate('toolsUi.needSnapshots')}</Label>
        ) : null}
      </Card>
      <Card>
        <SectionTitle>{translate('toolScreens.offlineDiff')}</SectionTitle>
        <Field
          label={translate('toolScreens.walkA')}
          value={tool.walkA}
          onChangeText={tool.setWalkA}
          multiline
        />
        <Field
          label={translate('toolScreens.walkB')}
          value={tool.walkB}
          onChangeText={tool.setWalkB}
          multiline
        />
        <Field
          label={translate('toolsUi.keyColumn')}
          value={tool.keyColumn}
          onChangeText={tool.setKeyColumn}
        />
        <Label tone="dim" size={10}>
          {translate('toolsUi.keyColumnHint')}
        </Label>
        <Button title={translate('toolScreens.parseDiff')} onPress={tool.compareText} />
        {tool.unrecognized && (tool.unrecognized.a || tool.unrecognized.b) ? (
          <Label tone="error">
            {translate('toolsUi.unrecognized', {
              a: tool.unrecognized.a,
              b: tool.unrecognized.b,
            })}
          </Label>
        ) : null}
      </Card>
      {tool.error ? (
        <Card>
          <View accessibilityRole="alert">
            <Label tone="error">
              {translate('toolsUi.toolFailed', {
                tool: translate('toolsUi.toolCompare'),
                message: tool.error,
              })}
            </Label>
          </View>
        </Card>
      ) : null}
      <DiffTable
        rows={tool.rows}
        differencesOnly={tool.differencesOnly}
        onToggle={() => tool.setDifferencesOnly((value) => !value)}
        onExportError={(cause) =>
          context.report(
            new Error(translate('toolsUi.exportFailed', { message: errorMessage(cause) })),
          )
        }
      />
    </>
  );
}

const csvCell = (value: string) => `"${value.replaceAll('"', '""')}"`;

function DiffTable({
  rows,
  differencesOnly,
  onToggle,
  onExportError,
}: {
  rows: WalkDiffRow[];
  differencesOnly: boolean;
  onToggle: () => void;
  onExportError: (cause: unknown) => void;
}) {
  const t = useTheme();
  const translate = useTranslate();
  const visible = differencesOnly ? rows.filter((row) => row.status !== 'equal') : rows;
  return (
    <Card>
      <Row style={[styles.between, styles.wrap]}>
        <SectionTitle>{translate('toolScreens.diffRows', { count: visible.length })}</SectionTitle>
        <Row>
          <Chip
            label={translate('toolScreens.differencesOnly')}
            active={differencesOnly}
            onPress={onToggle}
          />
          <Button
            title="CSV"
            small
            variant="ghost"
            onPress={() =>
              void shareText(
                [
                  'oid,name,status,value_a,value_b',
                  ...visible.map((row) =>
                    [row.oid, row.name ?? '', row.status, row.valueA ?? '', row.valueB ?? '']
                      .map(csvCell)
                      .join(','),
                  ),
                ].join('\n'),
                'walk-diff.csv',
              ).catch(onExportError)
            }
          />
        </Row>
      </Row>
      {visible.slice(0, 5_000).map((row) => (
        <View key={row.oid} style={[local.diffRow, { borderBottomColor: t.border }]}>
          <Pill
            text={row.status}
            color={
              row.status === 'equal'
                ? t.semantic.diff.equal
                : row.status === 'different'
                  ? t.semantic.diff.changed
                  : row.status === 'only-a'
                    ? t.semantic.diff.removed
                    : t.semantic.diff.added
            }
          />
          <Mono size={9}>{row.name ?? row.oid}</Mono>
          <Label size={10}>
            A: {row.valueA ?? '—'} · B: {row.valueB ?? '—'}
          </Label>
        </View>
      ))}
    </Card>
  );
}

const local = StyleSheet.create({
  diffRow: { paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth, gap: 3 },
});
