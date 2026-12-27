import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { AutomationAction, PollSample, PollSeries, PollWatch } from '@mibbeacon/core/client';
import {
  Button,
  DataTable,
  EmptyState,
  Field,
  Label,
  Row,
  SegmentedControl,
  Select,
  StatusPill,
  Text,
  Toolbar,
  useTheme,
} from '@mibbeacon/ui';
import { hasActionErrors } from '../../automation/action-draft';
import type { AutomationActionAuthorization } from '../../components/AutomationActionCard';
import { AutomationActionEditor } from '../../components/AutomationActionEditor';
import type { useAutomationSurface } from '../../components/AutomationSurface';
import { ToolSparkline } from '../../components/ToolLineChart';
import type { useWatchEditor } from '../../components/useWatchEditor';
import { useTranslate, type Translate } from '../../i18n/context';
import { activeLocale, translateNow } from '../../i18n/runtime';
import type { ToolsPersistentCollectionsController } from '../../tools-persistent-collections';
import { useResponsiveLayout } from '../../responsive-context';
import { styles, Surface, type ToolContext } from './shared';

function watchActionAuthorization(
  translate: Translate,
): Partial<Record<AutomationAction['kind'], AutomationActionAuthorization>> {
  return {
    'forward-trap': {
      allowed: false,
      reason: translate('toolScreens.noForwardTrap'),
      alternative: translate('toolScreens.noForwardTrapAlt'),
    },
  };
}

export function useWatchesTool(
  { ownsEngine, report }: ToolContext,
  persistent: ToolsPersistentCollectionsController,
) {
  // Until it is edited, the name follows the interface language.
  const [nameDraft, setName] = useState<string | null>(null);
  const name = nameDraft ?? translateNow('toolScreens.watch');
  const [seriesId, setSeriesId] = useState('');
  const [operator, setOperator] = useState<'>' | '<' | '==' | '!='>('>');
  const [threshold, setThreshold] = useState('0');
  const [thresholdMode, setThresholdMode] = useState<'value' | 'raw'>('value');
  const [enterActions, setEnterActions] = useState<AutomationAction[]>([]);
  const [clearActions, setClearActions] = useState<AutomationAction[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  // The setup form stays folded while there are watches to read.
  const [open, setOpen] = useState(false);
  const thresholdValid = threshold.trim() !== '' && Number.isFinite(Number(threshold));

  const edit = (watch: PollWatch) => {
    setEditingId(watch.id);
    setSeriesId(watch.seriesId);
    setName(watch.name);
    setOperator(watch.operator ?? '>');
    setThreshold(String(watch.threshold ?? 0));
    setThresholdMode(watch.thresholdMode ?? 'value');
    setEnterActions(watch.onEnterActions ?? []);
    setClearActions(watch.onClearActions ?? []);
  };
  const cancelEdit = () => {
    setEditingId(null);
    setOpen(false);
    setEnterActions([]);
    setClearActions([]);
  };
  const openNew = () => {
    cancelEdit();
    setName(null);
    setOpen(true);
  };
  const save = () =>
    void persistent
      .saveWatch(
        {
          ...(editingId ? { id: editingId } : {}),
          seriesId,
          name,
          operator,
          threshold: Number(threshold),
          thresholdMode,
          onEnterActions: enterActions,
          onClearActions: clearActions,
        },
        ownsEngine,
      )
      .then(() => {
        setEditingId(null);
        setOpen(false);
      })
      .catch(report);

  return {
    name,
    setName,
    seriesId,
    setSeriesId,
    operator,
    setOperator,
    threshold,
    setThreshold,
    thresholdValid,
    thresholdMode,
    setThresholdMode,
    enterActions,
    setEnterActions,
    clearActions,
    setClearActions,
    editingId,
    open,
    edit,
    openNew,
    cancelEdit,
    save,
  };
}

export function WatchesTool({
  tool,
  context,
  persistent,
  persistentBlocked,
  series,
  watches,
  samples,
  automation,
  editor,
  onCreateSeries,
}: {
  tool: ReturnType<typeof useWatchesTool>;
  context: ToolContext;
  persistent: ToolsPersistentCollectionsController;
  persistentBlocked: boolean;
  series: PollSeries[];
  watches: PollWatch[];
  samples: Record<string, PollSample[]>;
  automation: ReturnType<typeof useAutomationSurface>;
  editor: ReturnType<typeof useWatchEditor>;
  onCreateSeries: () => void;
}) {
  const t = useTheme();
  const translate = useTranslate();
  const { ownsEngine, report } = context;
  const narrow = useResponsiveLayout().mode === 'compact';
  const selected = series.find((item) => item.id === tool.seriesId);
  const editing = watches.find((watch) => watch.id === tool.editingId);
  const editorOpen = tool.open || tool.editingId !== null || watches.length === 0;
  // A saved or cancelled edit no longer has a stored version to conflict with.
  const idle = tool.editingId === null;
  const { end } = editor;
  useEffect(() => {
    if (idle) end();
    // `end` changes on every render; only leaving the edit matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idle]);
  const blockedReason = !selected
    ? translate('toolsUi.selectSeries')
    : !tool.name.trim()
      ? translate('toolsUi.watchNameRequired')
      : !tool.thresholdValid
        ? translate('toolsUi.invalidThreshold')
        : null;
  const seriesName = (watch: PollWatch) =>
    series.find((item) => item.id === watch.seriesId)?.name ?? '';
  const current = (watch: PollWatch) =>
    String(watch.current?.value ?? watch.current?.rawValue ?? '—');
  return (
    <>
      {series.length === 0 ? (
        <Surface>
          <EmptyState
            icon="graph"
            title={translate('toolsUi.needSeries')}
            action={{ label: translate('toolsUi.createSeries'), onPress: onCreateSeries }}
          />
        </Surface>
      ) : null}
      {watches.length ? (
        <>
          <Toolbar>
            <Button
              icon="add"
              title={translate('toolsUi.newWatch')}
              variant={editorOpen ? 'quiet' : 'primary'}
              onPress={() => {
                editor.end();
                tool.openNew();
              }}
            />
          </Toolbar>
          <DataTable
            label={translate('toolScreens.sectionWatches')}
            rows={watches}
            rowKey={(watch) => watch.id}
            selectedKey={tool.editingId}
            virtualized={false}
            compactBelow={640}
            rowActionsLabel={(watch) => translate('toolsUi.seriesActions', { name: watch.name })}
            rowActions={(watch) => [
              {
                key: 'edit',
                icon: 'edit',
                label: translate('trapsUi.edit'),
                disabled: persistentBlocked,
                onPress: () => editor.begin(watch),
              },
              {
                key: 'delete',
                icon: 'delete',
                danger: true,
                label: translate('toolScreens.delete'),
                disabled: persistentBlocked,
                onPress: () => void persistent.removeWatch(watch.id, ownsEngine).catch(report),
              },
            ]}
            columns={[
              {
                key: 'name',
                title: translate('toolScreens.name'),
                flex: 2,
                compact: 'title',
                text: (watch) => watch.name,
                render: (watch) => (
                  <View style={local.cell}>
                    <Text style={[local.name, { color: t.text }]}>{watch.name}</Text>
                    {persistent.statusFor(`watch:remove:${watch.id}`) ? (
                      <Label tone="dim" size={11}>
                        {persistent.statusFor(`watch:remove:${watch.id}`)}
                      </Label>
                    ) : null}
                  </View>
                ),
              },
              {
                key: 'condition',
                title: translate('toolsUi.condition'),
                flex: 2,
                compact: 'meta',
                mono: true,
                text: (watch) => `${seriesName(watch)} ${watch.operator} ${watch.threshold}`,
              },
              {
                key: 'value',
                title: translate('toolsUi.value'),
                flex: 1,
                compact: 'meta',
                text: current,
                render: (watch) => (
                  <View style={local.cell}>
                    <Text style={[local.name, { color: t.text }]}>{current(watch)}</Text>
                    {watch.stats ? (
                      <Label tone="dim" size={11}>
                        {translate('toolScreens.watchStats', {
                          min: watch.stats.min,
                          max: watch.stats.max,
                          avg: watch.stats.avg.toFixed(2),
                        })}
                      </Label>
                    ) : null}
                  </View>
                ),
              },
              {
                key: 'trend',
                title: translate('toolsUi.trend'),
                flex: 1.4,
                hideBelow: 760,
                compact: 'hidden',
                render: (watch) => (
                  <View style={local.trend}>
                    <ToolSparkline
                      samples={samples[watch.seriesId] ?? []}
                      intervalMs={series.find((item) => item.id === watch.seriesId)?.intervalMs}
                      color={watch.breaching ? t.error : t.accent}
                    />
                  </View>
                ),
              },
              {
                key: 'status',
                title: translate('toolsUi.status'),
                width: 96,
                compact: 'trailing',
                text: (watch) =>
                  translate(watch.breaching ? 'toolScreens.breach' : 'toolScreens.ok'),
                render: (watch) => (
                  <StatusPill
                    tone={watch.breaching ? 'danger' : 'success'}
                    label={translate(watch.breaching ? 'toolScreens.breach' : 'toolScreens.ok')}
                  />
                ),
              },
              {
                key: 'changed',
                title: translate('toolsUi.lastChange'),
                flex: 1.4,
                hideBelow: 900,
                compact: 'hidden',
                text: (watch) =>
                  watch.lastChangeAt
                    ? new Date(watch.lastChangeAt).toLocaleString(activeLocale())
                    : translate('toolScreens.unknown'),
              },
            ]}
          />
        </>
      ) : null}
      {editorOpen ? (
        <Surface>
          <Text accessibilityRole="header" style={[styles.heading, { color: t.text }]}>
            {editing
              ? translate('toolsUi.editingWatch', { name: editing.name })
              : translate('toolsUi.newWatch')}
          </Text>
          {editor.notice}
          <View style={narrow ? local.stack : local.line}>
            <Select
              label={translate('toolsUi.series')}
              placeholder={translate('toolsUi.chooseSeries')}
              value={tool.seriesId || undefined}
              onChange={tool.setSeriesId}
              style={narrow ? null : local.half}
              options={series.map((item) => ({ value: item.id, label: item.name }))}
            />
            <View style={narrow ? null : local.half}>
              <Field
                label={translate('toolScreens.name')}
                value={tool.name}
                onChangeText={tool.setName}
              />
            </View>
          </View>
          <View style={local.line}>
            {/* Comparison signs mirror in right-to-left text ("greater" would read "less"). */}
            <Labelled label={translate('toolScreens.operator')}>
              <View {...({ dir: 'ltr' } as object)} style={local.operators}>
                <SegmentedControl
                  label={translate('toolScreens.operator')}
                  options={(['>', '<', '==', '!='] as const).map((value) => ({
                    value,
                    label: value,
                  }))}
                  value={tool.operator}
                  onChange={tool.setOperator}
                />
              </View>
            </Labelled>
            <View style={local.threshold}>
              <Field
                label={translate('toolScreens.threshold')}
                value={tool.threshold}
                onChangeText={tool.setThreshold}
                keyboardType="numeric"
              />
            </View>
          </View>
          <Labelled label={translate('toolScreens.thresholdMode')}>
            <SegmentedControl
              label={translate('toolScreens.thresholdMode')}
              options={[
                { value: 'value' as const, label: translate('toolScreens.derivedRate') },
                { value: 'raw' as const, label: translate('toolScreens.raw') },
              ]}
              value={tool.thresholdMode}
              onChange={tool.setThresholdMode}
            />
          </Labelled>
          {tool.thresholdValid ? null : (
            <View accessibilityRole="alert">
              <Label tone="error">{translate('toolsUi.invalidThreshold')}</Label>
            </View>
          )}
          <View style={local.actionSection}>
            <Label tone="dim" size={12}>
              {translate('toolScreens.onBreach')}
            </Label>
            <AutomationActionEditor
              {...automation.editorProps}
              actions={tool.enterActions}
              onChange={tool.setEnterActions}
              disabled={persistentBlocked}
              authorization={watchActionAuthorization(translate)}
            />
          </View>
          <View style={local.actionSection}>
            <Label tone="dim" size={12}>
              {translate('toolScreens.onClear')}
            </Label>
            <AutomationActionEditor
              {...automation.editorProps}
              actions={tool.clearActions}
              onChange={tool.setClearActions}
              disabled={persistentBlocked}
              authorization={watchActionAuthorization(translate)}
            />
          </View>
          <Row style={styles.wrap}>
            <Button
              icon="save"
              title={translate('toolScreens.saveWatch')}
              disabled={
                blockedReason !== null ||
                editor.blocked ||
                persistentBlocked ||
                hasActionErrors(tool.enterActions) ||
                hasActionErrors(tool.clearActions)
              }
              onPress={tool.save}
            />
            {watches.length ? (
              <Button
                title={translate('trapsUi.cancelEdit')}
                variant="quiet"
                onPress={() => {
                  editor.end();
                  tool.cancelEdit();
                }}
              />
            ) : null}
          </Row>
          {blockedReason ? <Label tone="dim">{blockedReason}</Label> : null}
        </Surface>
      ) : null}
    </>
  );
}

/** A visible label over a control that has none of its own. */
function Labelled({ label, children }: { label: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={local.labelled}>
      <Text maxFontSizeMultiplier={1.3} style={[local.label, { color: t.text }]}>
        {label}
      </Text>
      {children}
    </View>
  );
}

const local = StyleSheet.create({
  // Fixed lines: a wrapped row that holds one of these fields gets the wrong height on Android.
  stack: { gap: 12 },
  line: { flexDirection: 'row', gap: 12 },
  half: { flex: 1, minWidth: 0 },
  labelled: { gap: 4, minWidth: 0, maxWidth: '100%' },
  label: { fontSize: 12, fontWeight: '600' },
  threshold: { flexShrink: 1, width: 130, minWidth: 72 },
  operators: { direction: 'ltr' },
  actionSection: { gap: 6, minWidth: 0 },
  cell: { minWidth: 0, gap: 2 },
  name: { fontSize: 14, fontWeight: '600' },
  trend: { alignSelf: 'stretch', minWidth: 80 },
});
