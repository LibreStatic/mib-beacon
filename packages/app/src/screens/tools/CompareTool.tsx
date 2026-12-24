import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import type { WalkDiffRow, WalkSnapshotSummary } from '@mibbeacon/core/client';
import {
  Button,
  Chip,
  DataTable,
  Field,
  Label,
  Row,
  Section,
  SegmentedControl,
  Select,
  StatusPill,
} from '@mibbeacon/ui';
import { useTranslate } from '../../i18n/context';
import { shareText } from '../../share-text';
import {
  errorMessage,
  SetupSummary,
  styles,
  Surface,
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
  const [source, setSource] = useState<'live' | 'snapshots' | 'text'>('live');
  const [editing, setEditing] = useState(false);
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
    setEditing(false);
    setRows([]);
    setUnrecognized(null);
    setError(null);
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
    source,
    setSource,
    editing,
    setEditing,
    agentA,
    agentB,
    setAgentA,
    setAgentB,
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
    setSnapshotA,
    setSnapshotB,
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
  const { agentA, agentB, source } = tool;
  const folded = tool.rows.length > 0 && !tool.handle && !tool.editing;
  const agentName = (id: string) => context.agents.find((agent) => agent.id === id)?.name;
  const snapshotName = (id: string) => tool.snapshots.find((item) => item.id === id)?.name;
  const sources = [
    { value: 'live' as const, label: translate('toolsUi.sourceLive') },
    { value: 'snapshots' as const, label: translate('toolsUi.sourceSnapshots') },
    { value: 'text' as const, label: translate('toolsUi.sourceText') },
  ];
  const snapshotOptions = (taken: string) =>
    tool.snapshots.map((snapshot) => ({
      value: snapshot.id,
      label: snapshot.name,
      disabled: snapshot.id === taken,
    }));
  return (
    <>
      <Surface>
        {folded ? (
          <SetupSummary
            items={[
              sources.find((item) => item.value === source)?.label,
              source === 'live' && `${agentName(agentA)} / ${agentName(agentB)}`,
              source === 'live' && tool.oid,
              source === 'snapshots' &&
                `${snapshotName(tool.snapshotA)} / ${snapshotName(tool.snapshotB)}`,
            ]}
            onEdit={() => tool.setEditing(true)}
          />
        ) : (
          <>
            <SegmentedControl
              label={translate('toolsUi.compareSource')}
              options={sources}
              value={source}
              onChange={tool.setSource}
            />
            {source === 'live' ? (
              <>
                <ToolTargetSelector
                  agents={context.agents}
                  description={translate('toolScreens.compareNeeds')}
                  emptyTitle={translate('toolScreens.startComparison')}
                  onAddTarget={onAddTarget}
                  selects={[
                    {
                      label: translate('toolsUi.agentA'),
                      value: agentA,
                      onChange: tool.setAgentA,
                      taken: agentB,
                    },
                    {
                      label: translate('toolsUi.agentB'),
                      value: agentB,
                      onChange: tool.setAgentB,
                      taken: agentA,
                    },
                  ]}
                  title={translate('toolScreens.stepTwoTargets')}
                />
                {agentA && agentB ? (
                  <>
                    <Field
                      label={translate('toolScreens.subtreeOid')}
                      value={tool.oid}
                      onChangeText={tool.setOid}
                    />
                    <Row style={styles.wrap}>
                      <Button
                        icon="play"
                        title={
                          tool.handle
                            ? translate('toolScreens.comparing')
                            : translate('toolScreens.compareWalks')
                        }
                        disabled={Boolean(tool.handle)}
                        onPress={onStart}
                      />
                      <Button
                        icon="stop"
                        title={translate('toolScreens.cancel')}
                        variant="quiet"
                        disabled={!tool.handle}
                        onPress={onCancel}
                      />
                    </Row>
                  </>
                ) : (
                  <Label tone="dim">{translate('toolScreens.compareAbove')}</Label>
                )}
              </>
            ) : source === 'snapshots' ? (
              <>
                <Row style={styles.fields}>
                  <Select
                    label={translate('toolsUi.snapshotA')}
                    placeholder={translate('toolsUi.chooseSnapshot')}
                    value={tool.snapshotA || undefined}
                    onChange={tool.setSnapshotA}
                    options={snapshotOptions(tool.snapshotB)}
                    style={styles.select}
                  />
                  <Select
                    label={translate('toolsUi.snapshotB')}
                    placeholder={translate('toolsUi.chooseSnapshot')}
                    value={tool.snapshotB || undefined}
                    onChange={tool.setSnapshotB}
                    options={snapshotOptions(tool.snapshotA)}
                    style={styles.select}
                  />
                </Row>
                <Row style={styles.wrap}>
                  <Button
                    title={translate('toolScreens.compareSnapshots')}
                    disabled={!tool.snapshotA || !tool.snapshotB}
                    onPress={tool.compareSnapshots}
                  />
                </Row>
                {!tool.snapshotA || !tool.snapshotB ? (
                  <Label tone="dim">{translate('toolsUi.needSnapshots')}</Label>
                ) : null}
              </>
            ) : (
              <>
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
                <Label tone="dim" size={12}>
                  {translate('toolsUi.keyColumnHint')}
                </Label>
                <Row style={styles.wrap}>
                  <Button title={translate('toolScreens.parseDiff')} onPress={tool.compareText} />
                </Row>
              </>
            )}
          </>
        )}
        {tool.unrecognized && (tool.unrecognized.a || tool.unrecognized.b) ? (
          <Label tone="error">
            {translate('toolsUi.unrecognized', {
              a: tool.unrecognized.a,
              b: tool.unrecognized.b,
            })}
          </Label>
        ) : null}
        {tool.error ? (
          <View accessibilityRole="alert">
            <Label tone="error">
              {translate('toolsUi.toolFailed', {
                tool: translate('toolsUi.toolCompare'),
                message: tool.error,
              })}
            </Label>
          </View>
        ) : null}
      </Surface>
      {tool.rows.length ? (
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
      ) : null}
    </>
  );
}

const csvCell = (value: string) => `"${value.replaceAll('"', '""')}"`;

const DIFF_TONES = {
  equal: 'neutral',
  different: 'warning',
  'only-a': 'danger',
  'only-b': 'success',
} as const;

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
  const translate = useTranslate();
  const visible = differencesOnly ? rows.filter((row) => row.status !== 'equal') : rows;
  return (
    <Section
      framed
      title={translate('toolScreens.diffRows', { count: visible.length })}
      actions={
        <Row style={styles.wrap}>
          <Chip
            label={translate('toolScreens.differencesOnly')}
            active={differencesOnly}
            onPress={onToggle}
          />
          <Button
            icon="export"
            title="CSV"
            small
            variant="quiet"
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
      }
    >
      {visible.length ? (
        <DataTable
          label={translate('toolScreens.diffRows', { count: visible.length })}
          rows={visible}
          rowKey={(row) => row.oid}
          virtualized={false}
          style={styles.flush}
          columns={[
            {
              key: 'object',
              title: translate('toolsUi.object'),
              flex: 2,
              mono: true,
              compact: 'title',
              text: (row) => row.name ?? row.oid,
            },
            {
              key: 'status',
              title: translate('toolsUi.status'),
              width: 110,
              compact: 'trailing',
              text: (row) => row.status,
              render: (row) => <StatusPill tone={DIFF_TONES[row.status]} label={row.status} />,
            },
            {
              key: 'a',
              title: translate('toolsUi.valueA'),
              flex: 1.5,
              mono: true,
              compact: 'meta',
              text: (row) => `A: ${row.valueA ?? '—'}`,
            },
            {
              key: 'b',
              title: translate('toolsUi.valueB'),
              flex: 1.5,
              mono: true,
              compact: 'meta',
              text: (row) => `B: ${row.valueB ?? '—'}`,
            },
          ]}
        />
      ) : null}
    </Section>
  );
}
