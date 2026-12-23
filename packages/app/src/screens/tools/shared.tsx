import { StyleSheet, View } from 'react-native';
import type { AgentProfile, EngineAPI } from '@mibbeacon/core/client';
import { Button, Card, Chip, Label, Mono, Row, SectionTitle } from '@mibbeacon/ui';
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

export function ToolTargetSelector({
  agents,
  description,
  emptyTitle,
  onAddTarget,
  onToggle,
  selected,
  title,
}: {
  agents: AgentProfile[];
  description: string;
  emptyTitle: string;
  onAddTarget: () => void;
  onToggle: (id: string) => void;
  selected: string[];
  title: string;
}) {
  const translate = useTranslate();
  const selectedProfiles = selected.flatMap((id) => {
    const profile = agents.find((candidate) => candidate.id === id);
    return profile ? [profile] : [];
  });
  const hasTargets = agents.length > 0;
  return (
    <Card>
      <Row style={styles.between}>
        <View style={styles.targetCopy}>
          <SectionTitle>{hasTargets ? title : emptyTitle}</SectionTitle>
          <Label tone="dim" size={10}>
            {hasTargets ? description : translate('toolScreens.addTargetFirst')}
          </Label>
        </View>
        {hasTargets ? (
          <Button
            title={translate('toolScreens.addTargetButton')}
            small
            variant="ghost"
            onPress={onAddTarget}
          />
        ) : null}
      </Row>
      {hasTargets ? (
        <>
          <AgentChips agents={agents} selected={selected} onToggle={onToggle} />
          <Row style={styles.wrap}>
            <Button
              title={translate('toolScreens.manageProfiles')}
              small
              variant="ghost"
              onPress={() => useAppStore.getState().setTab('agents')}
            />
          </Row>
        </>
      ) : (
        <Button title={translate('toolScreens.addTarget')} onPress={onAddTarget} />
      )}
      {selectedProfiles.map((profile) => (
        <Mono key={profile.id} dim size={10}>
          {translate('toolScreens.pollingLine', {
            name: profile.name,
            address: `${profile.host}:${profile.port}`,
            version: profile.version,
          })}
        </Mono>
      ))}
    </Card>
  );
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
    <Row style={styles.wrap}>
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
  wrap: { flexWrap: 'wrap' },
  between: { justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  targetCopy: { flex: 1, minWidth: 0, gap: 3 },
});
