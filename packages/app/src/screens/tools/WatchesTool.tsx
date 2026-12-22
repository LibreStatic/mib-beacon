import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { AutomationAction, PollSample, PollSeries, PollWatch } from '@mibbeacon/core/client';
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
import { hasActionErrors } from '../../automation/action-draft';
import type { AutomationActionAuthorization } from '../../components/AutomationActionCard';
import { AutomationActionEditor } from '../../components/AutomationActionEditor';
import type { useAutomationSurface } from '../../components/AutomationSurface';
import { ToolSparkline } from '../../components/ToolLineChart';
import { useTranslate } from '../../i18n/context';
import type { ToolsPersistentCollectionsController } from '../../tools-persistent-collections';
import { styles, type ToolContext } from './shared';

const WATCH_ACTION_AUTHORIZATION: Partial<
  Record<AutomationAction['kind'], AutomationActionAuthorization>
> = {
  'forward-trap': {
    allowed: false,
    reason: 'Trap forwarding is not supported as a watch transition action.',
    alternative: 'Use a notification or configured email delivery instead.',
  },
};

export function useWatchesTool(
  { ownsEngine, report }: ToolContext,
  persistent: ToolsPersistentCollectionsController,
) {
  const [name, setName] = useState('Watch');
  const [seriesId, setSeriesId] = useState('');
  const [operator, setOperator] = useState<'>' | '<' | '==' | '!='>('>');
  const [threshold, setThreshold] = useState('0');
  const [thresholdMode, setThresholdMode] = useState<'value' | 'raw'>('value');
  const [enterActions, setEnterActions] = useState<AutomationAction[]>([]);
  const [clearActions, setClearActions] = useState<AutomationAction[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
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
    setEnterActions([]);
    setClearActions([]);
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
      .then(() => setEditingId(null))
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
    edit,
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
  onCreateSeries: () => void;
}) {
  const t = useTheme();
  const translate = useTranslate();
  const { ownsEngine, report } = context;
  const selected = series.find((item) => item.id === tool.seriesId);
  const editing = watches.find((watch) => watch.id === tool.editingId);
  const blockedReason = !selected
    ? translate('toolsUi.selectSeries')
    : !tool.name.trim()
      ? translate('toolsUi.watchNameRequired')
      : !tool.thresholdValid
        ? translate('toolsUi.invalidThreshold')
        : null;
  return (
    <>
      {series.length === 0 ? (
        <Card>
          <Label>{translate('toolsUi.needSeries')}</Label>
          <Button title={translate('toolsUi.createSeries')} onPress={onCreateSeries} />
        </Card>
      ) : null}
      <Card>
        <SectionTitle>
          {editing
            ? translate('toolsUi.editingWatch', { name: editing.name })
            : translate('toolsUi.newWatch')}
        </SectionTitle>
        <Row style={styles.wrap}>
          {series.map((item) => (
            <Chip
              key={item.id}
              label={item.name}
              active={tool.seriesId === item.id}
              onPress={() => tool.setSeriesId(item.id)}
            />
          ))}
        </Row>
        <Row style={styles.wrap}>
          <Field label="Name" value={tool.name} onChangeText={tool.setName} />
          <Field
            label="Threshold"
            value={tool.threshold}
            onChangeText={tool.setThreshold}
            keyboardType="numeric"
          />
        </Row>
        {tool.thresholdValid ? null : (
          <View accessibilityRole="alert">
            <Label tone="error">{translate('toolsUi.invalidThreshold')}</Label>
          </View>
        )}
        <Row style={styles.wrap}>
          {(['>', '<', '==', '!='] as const).map((value) => (
            <Chip
              key={value}
              label={value}
              active={tool.operator === value}
              onPress={() => tool.setOperator(value)}
            />
          ))}
          {(['value', 'raw'] as const).map((value) => (
            <Chip
              key={value}
              label={value === 'value' ? 'Derived/rate' : 'Raw'}
              active={tool.thresholdMode === value}
              onPress={() => tool.setThresholdMode(value)}
            />
          ))}
        </Row>
        <View style={local.actionSection}>
          <Label tone="dim" size={11}>
            When the threshold is breached
          </Label>
          <AutomationActionEditor
            {...automation.editorProps}
            actions={tool.enterActions}
            onChange={tool.setEnterActions}
            disabled={persistentBlocked}
            authorization={WATCH_ACTION_AUTHORIZATION}
          />
        </View>
        <View style={local.actionSection}>
          <Label tone="dim" size={11}>
            When the threshold clears
          </Label>
          <AutomationActionEditor
            {...automation.editorProps}
            actions={tool.clearActions}
            onChange={tool.setClearActions}
            disabled={persistentBlocked}
            authorization={WATCH_ACTION_AUTHORIZATION}
          />
        </View>
        <Row style={styles.wrap}>
          <Button
            title="Save watch"
            disabled={
              blockedReason !== null ||
              persistentBlocked ||
              hasActionErrors(tool.enterActions) ||
              hasActionErrors(tool.clearActions)
            }
            onPress={tool.save}
          />
          {tool.editingId ? (
            <Button
              title={translate('trapsUi.cancelEdit')}
              variant="ghost"
              onPress={tool.cancelEdit}
            />
          ) : null}
        </Row>
        {blockedReason ? <Label tone="dim">{blockedReason}</Label> : null}
      </Card>
      <View style={local.grid}>
        {watches.map((watch) => {
          const watched = series.find((item) => item.id === watch.seriesId);
          return (
            <Card
              key={watch.id}
              style={[local.watchCard, watch.breaching ? { borderColor: t.error } : null]}
            >
              <Row style={styles.between}>
                <SectionTitle>{watch.name}</SectionTitle>
                <Pill
                  text={watch.breaching ? 'BREACH' : 'OK'}
                  color={watch.breaching ? t.error : t.ok}
                />
              </Row>
              <Label tone="dim" size={10}>
                {watched?.name} {watch.operator} {watch.threshold}
              </Label>
              <Mono size={18}>{watch.current?.value ?? watch.current?.rawValue ?? '—'}</Mono>
              <ToolSparkline
                samples={samples[watch.seriesId] ?? []}
                intervalMs={watched?.intervalMs}
                color={watch.breaching ? t.error : t.accent}
              />
              {watch.stats ? (
                <Label tone="dim" size={10}>
                  min {watch.stats.min} · max {watch.stats.max} · avg {watch.stats.avg.toFixed(2)}
                </Label>
              ) : null}
              <Label tone="dim" size={9}>
                last change{' '}
                {watch.lastChangeAt ? new Date(watch.lastChangeAt).toLocaleString() : 'unknown'}
              </Label>
              {persistent.statusFor(`watch:remove:${watch.id}`) ? (
                <Label tone="dim" size={10}>
                  {persistent.statusFor(`watch:remove:${watch.id}`)}
                </Label>
              ) : null}
              <Row style={styles.wrap}>
                <Button
                  title={translate('trapsUi.edit')}
                  small
                  variant="ghost"
                  disabled={persistentBlocked}
                  onPress={() => tool.edit(watch)}
                />
                <Button
                  title="Delete"
                  small
                  variant="ghost"
                  disabled={persistentBlocked}
                  onPress={() => void persistent.removeWatch(watch.id, ownsEngine).catch(report)}
                />
              </Row>
            </Card>
          );
        })}
      </View>
    </>
  );
}

const local = StyleSheet.create({
  actionSection: { gap: 6, minWidth: 0 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  watchCard: { minWidth: 230, flexGrow: 1, borderWidth: 1 },
});
