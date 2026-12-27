import type { ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import type { AgentProfile, EngineAPI } from '@mibbeacon/core/client';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  Mono,
  Row,
  Select,
  SummaryLine,
  Text,
  useTheme,
} from '@mibbeacon/ui';
import { useTranslate } from '../../i18n/context';
import { useAppStore } from '../../store';

export type ToolSection =
  | 'graphs'
  | 'watches'
  | 'discovery'
  | 'compare'
  | 'ports'
  | 'switch-map'
  | 'cisco'
  | 'reachability'
  | 'exports';

/** What the Tools screen hands to each of its tools. */
export interface ToolContext {
  engine: EngineAPI;
  ownsEngine: () => boolean;
  agents: AgentProfile[];
  report: (cause: unknown) => void;
}

export type RunToolStart = (
  resource: string,
  start: () => Promise<{ handleId: string }>,
  cancel: (handleId: string) => Promise<unknown>,
  accept: (handleId: string) => void,
) => Promise<void>;

export const toggle = (current: string[], value: string, cap = Infinity) =>
  current.includes(value) ? current.filter((id) => id !== value) : [...current, value].slice(-cap);

export const errorMessage = (cause: unknown) =>
  cause instanceof Error ? cause.message : String(cause);

export interface TargetSelect {
  label: string;
  value: string;
  onChange: (id: string) => void;
  /** An agent already used by the other select of a pair. */
  taken?: string;
}

/** Saved-agent setup for a tool. It draws no surface: the caller's card is the surface. */
export function ToolTargetSelector({
  agents,
  description,
  emptyTitle,
  onAddTarget,
  selects,
  title,
}: {
  agents: AgentProfile[];
  description: string;
  emptyTitle: string;
  onAddTarget: () => void;
  selects: TargetSelect[];
  title: string;
}) {
  const t = useTheme();
  const translate = useTranslate();
  if (!agents.length)
    return (
      <EmptyState
        icon="server"
        title={emptyTitle}
        hint={translate('toolScreens.addTargetFirst')}
        action={{ label: translate('toolScreens.addTarget'), icon: 'add', onPress: onAddTarget }}
      />
    );
  const selectedProfiles = selects.flatMap(({ value }) => {
    const profile = agents.find((candidate) => candidate.id === value);
    return profile ? [profile] : [];
  });
  return (
    <View style={styles.block}>
      <Text accessibilityRole="header" style={[styles.heading, { color: t.text }]}>
        {title}
      </Text>
      <Text style={[styles.hint, { color: t.textDim }]}>{description}</Text>
      <Row style={styles.fields}>
        {selects.map((select) => (
          <Select
            key={select.label}
            label={select.label}
            placeholder={translate('toolsUi.chooseAgent')}
            value={select.value || undefined}
            onChange={select.onChange}
            style={styles.select}
            options={agents.map((agent) => ({
              value: agent.id,
              label: agent.name,
              description: `${agent.host}:${agent.port} · ${agent.version}`,
              disabled: agent.id === select.taken,
            }))}
          />
        ))}
      </Row>
      <Row style={styles.wrap}>
        <Button
          icon="add"
          title={translate('toolScreens.addTargetButton')}
          small
          variant="quiet"
          onPress={onAddTarget}
        />
        <Button
          title={translate('toolScreens.manageProfiles')}
          small
          variant="text"
          onPress={() => useAppStore.getState().setTab('agents')}
        />
      </Row>
      {selectedProfiles.map((profile) => (
        <Mono key={profile.id} dim size={11}>
          {translate('toolScreens.pollingLine', {
            name: profile.name,
            address: `${profile.host}:${profile.port}`,
            version: profile.version,
          })}
        </Mono>
      ))}
    </View>
  );
}

/** A finished setup form folded to one line. */
export function SetupSummary({
  items,
  onEdit,
}: {
  items: (string | false | null | undefined)[];
  onEdit: () => void;
}) {
  const translate = useTranslate();
  return (
    <SummaryLine
      testID="tool-setup"
      items={items}
      actionLabel={translate('trapsUi.edit')}
      actionAccessibilityLabel={translate('toolsUi.editSetup')}
      onAction={onEdit}
    />
  );
}

/** A results or setup region with one soft boundary. */
export function Surface({ children }: { children: ReactNode }) {
  return <Card style={styles.surface}>{children}</Card>;
}

export function AgentChips({
  agents,
  selected,
  onToggle,
}: {
  agents: AgentProfile[];
  selected: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <Row style={[styles.wrap, styles.chips]}>
      {agents.map((agent) => (
        <Chip
          key={agent.id}
          label={agent.name}
          active={selected.includes(agent.id)}
          onPress={() => onToggle(agent.id)}
        />
      ))}
    </Row>
  );
}

export const styles = StyleSheet.create({
  wrap: { flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  /** Chips inside another row take the width that is left and wrap there. */
  chips: { flexShrink: 1, minWidth: 0 },
  between: { justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  block: { gap: 8, minWidth: 0 },
  heading: { fontSize: 16, fontWeight: '600' },
  hint: { fontSize: 13 },
  // Native misplaces the items of a wrapped row that is aligned to its end, so labels line up there.
  fields: {
    flexWrap: 'wrap',
    alignItems: Platform.OS === 'web' ? 'flex-end' : 'flex-start',
    gap: 12,
  },
  select: { flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0, maxWidth: 360 },
  surface: { gap: 12, minWidth: 0 },
  /** A table inside a surface drops its own boundary. */
  flush: { borderWidth: 0, borderRadius: 0 },
  sectionBody: { paddingBottom: 12, gap: 8 },
});
