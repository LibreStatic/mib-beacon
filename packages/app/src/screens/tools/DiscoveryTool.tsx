import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import type { DiscoveryResult, EngineAPI } from '@mibbeacon/core/client';
import {
  Button,
  Chip,
  DataTable,
  Field,
  Label,
  Mono,
  Row,
  Text,
  Toolbar,
  useTheme,
} from '@mibbeacon/ui';
import { refreshAgentProfiles } from '../../actions';
import type { AgentPersistentCollectionsController } from '../../agent-persistent-collections';
import { useTranslate } from '../../i18n/context';
import { translateNow } from '../../i18n/runtime';
import { toolErrorText } from '../../tool-error-text';
import { useAppStore } from '../../store';
import {
  AgentChips,
  SetupSummary,
  styles,
  Surface,
  toggle,
  type RunToolStart,
  type ToolContext,
} from './shared';

// Engine-side credential label; translated only where it is displayed.
const adHocLabel = (n: number) => `Community #${n}`;
const AD_HOC_LABEL = /^Community #(\d+)$/;

export function useDiscoveryTool(
  { engine, ownsEngine, agents, report }: ToolContext,
  runToolStart: RunToolStart,
  agentCollections: AgentPersistentCollectionsController,
) {
  const [target, setTarget] = useState('192.0.2.0/24');
  const [credentialIds, setCredentialIds] = useState<string[]>([]);
  const [communities, setCommunities] = useState('');
  const [prePing, setPrePing] = useState(false);
  const [handle, setHandle] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [detailKey, setDetailKey] = useState<string | null>(null);
  const [results, setResults] = useState<DiscoveryResult[]>([]);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const handleRef = useRef<string | null>(null);
  const saveSequence = useRef(0);
  const [saving, setSaving] = useState<{ id: number; ip: string; engine: EngineAPI } | null>(null);
  const activeSave = saving?.engine === engine ? saving : null;

  useEffect(() => {
    const off = engine.events.subscribe('tools', (event) => {
      if (!ownsEngine() || !handleRef.current || event.handleId !== handleRef.current) return;
      if (event.kind === 'discovery-result')
        setResults((current) => [...current, event.payload as DiscoveryResult]);
      if (event.kind === 'discovery-progress') {
        const value = event.payload as { completed: number; total: number; found: number };
        setProgress(
          translateNow('toolScreens.discoveryProgress', {
            completed: value.completed,
            total: value.total,
            found: value.found,
          }),
        );
      }
      if (event.kind === 'error') setError((event.payload as { message: string }).message);
      if (['done', 'cancelled', 'error'].includes(event.kind)) setHandle(null);
    });
    return () => {
      off();
      if (handleRef.current)
        void engine.tools.discovery.cancel(handleRef.current).catch(() => undefined);
    };
  }, [engine, ownsEngine]);

  const adHocCommunities = () =>
    communities
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
  const communityForDiscoveryResult = (credentialLabel: string) => {
    const match = AD_HOC_LABEL.exec(credentialLabel);
    return match ? adHocCommunities()[Number(match[1]) - 1] : undefined;
  };

  const start = () => {
    setEditing(false);
    setResults([]);
    setError(null);
    return runToolStart(
      'tools-discovery',
      () =>
        engine.tools.discovery.start({
          target,
          credentials: [
            ...credentialIds.map((agentId) => ({
              agentId,
              label: agents.find((agent) => agent.id === agentId)?.name ?? agentId,
            })),
            ...adHocCommunities().map((community, index) => ({
              community,
              label: adHocLabel(index + 1),
            })),
          ],
          prePing,
        }),
      (id) => engine.tools.discovery.cancel(id),
      (id) => {
        handleRef.current = id;
        setHandle(id);
        setProgress(translateNow('toolScreens.starting'));
      },
    );
  };
  const cancel = () => (handle ? engine.tools.discovery.cancel(handle) : undefined);

  const saveDiscovered = (result: DiscoveryResult, community: string | undefined) => {
    const saveId = ++saveSequence.current;
    setSaving({ id: saveId, ip: result.ip, engine });
    return agentCollections
      .saveDiscoveredProfile(
        {
          ip: result.ip,
          name: result.sysName,
          credentialAgentId: result.credentialAgentId,
          community,
        },
        ownsEngine,
      )
      .then(async (created) => {
        await refreshAgentProfiles(engine, ownsEngine);
        return created;
      })
      .finally(() => {
        if (!ownsEngine()) return;
        setSaving((current) => (current?.id === saveId ? null : current));
      });
  };

  /** A saved agent that reaches the same host, port and protocol version as the result. */
  const profileFor = (result: DiscoveryResult) => {
    const matches = agents.filter(
      (agent) =>
        agent.host === result.ip &&
        agent.port === (result.port ?? 161) &&
        agent.version === result.version,
    );
    return matches.find((agent) => agent.id === result.credentialAgentId) ?? matches[0];
  };

  const openQuery = (result: DiscoveryResult) => {
    const state = useAppStore.getState();
    const existing = profileFor(result);
    if (existing) {
      state.selectAgentProfile(existing);
      state.setTab('query');
      return;
    }
    const community = communityForDiscoveryResult(result.credentialLabel);
    if (community) {
      state.selectAgentProfile(null);
      state.setAgent({
        host: result.ip,
        port: String(result.port ?? 161),
        version: result.version,
        community,
      });
      state.setTab('query');
      return;
    }
    // The client never sees stored secrets, so a saved credential reaches the
    // query screen through a saved agent for the discovered host.
    void saveDiscovered(result, undefined)
      .then((created) => {
        if (!ownsEngine() || !created) return;
        useAppStore.getState().selectAgentProfile(created);
        useAppStore.getState().setTab('query');
      })
      .catch(report);
  };

  return {
    editing,
    setEditing,
    detailKey,
    setDetailKey,
    target,
    setTarget,
    credentialIds,
    setCredentialIds,
    communities,
    setCommunities,
    prePing,
    setPrePing,
    handle,
    results,
    progress,
    error,
    start,
    cancel,
    activeSave,
    saveDiscovered,
    profileFor,
    openQuery,
    communityForDiscoveryResult,
  };
}

const resultKey = (result: DiscoveryResult) => `${result.ip}-${result.credentialLabel}`;

export function DiscoveryTool({
  tool,
  context,
  agentCollectionsBlocked,
  onStart,
  onCancel,
}: {
  tool: ReturnType<typeof useDiscoveryTool>;
  context: ToolContext;
  agentCollectionsBlocked: boolean;
  onStart: () => void;
  onCancel: () => void;
}) {
  const t = useTheme();
  const translate = useTranslate();
  const { ownsEngine, report, agents } = context;
  const {
    results,
    activeSave,
    communityForDiscoveryResult,
    saveDiscovered,
    setCommunities,
    credentialIds,
    communities,
  } = tool;
  const needsCredential = !credentialIds.length && !communities.trim();
  const folded = results.length > 0 && !tool.handle && !tool.editing;
  const credentialName = (result: DiscoveryResult) => {
    const match = AD_HOC_LABEL.exec(result.credentialLabel);
    return match ? translate('toolScreens.communityN', { n: match[1]! }) : result.credentialLabel;
  };
  // One row is always selected, so its actions are on screen once.
  const detail =
    results.find((result) => resultKey(result) === tool.detailKey) ?? results[0] ?? null;
  return (
    <>
      <Surface>
        {folded ? (
          <SetupSummary
            items={[
              tool.target,
              ...agents.filter((agent) => credentialIds.includes(agent.id)).map((a) => a.name),
            ]}
            onEdit={() => tool.setEditing(true)}
          />
        ) : (
          <>
            <Text accessibilityRole="header" style={[styles.heading, { color: t.text }]}>
              {translate('toolScreens.subnetDiscovery')}
            </Text>
            <Field
              label={translate('toolScreens.cidrRange')}
              value={tool.target}
              onChangeText={tool.setTarget}
            />
            <Field
              label={translate('toolScreens.adHoc')}
              value={communities}
              onChangeText={setCommunities}
              secureTextEntry
            />
            <Label tone="dim" size={12}>
              {translate('toolScreens.mobileLimit')}
            </Label>
            <Row style={styles.wrap}>
              {Platform.OS === 'web' ? (
                <Chip
                  label={translate('toolScreens.prePing')}
                  active={tool.prePing}
                  onPress={() => tool.setPrePing((value) => !value)}
                />
              ) : null}
              <AgentChips
                agents={agents}
                selected={credentialIds}
                onToggle={(id) => tool.setCredentialIds((current) => toggle(current, id))}
              />
            </Row>
          </>
        )}
        <Toolbar>
          <Button
            icon="search"
            title={tool.handle ? translate('toolScreens.running') : translate('toolScreens.start')}
            disabled={Boolean(tool.handle) || needsCredential}
            onPress={onStart}
          />
          <Button
            icon="stop"
            title={translate('toolScreens.cancel')}
            variant="quiet"
            disabled={!tool.handle}
            onPress={onCancel}
          />
          <Label tone="dim">{tool.progress ?? translate('toolScreens.idle')}</Label>
        </Toolbar>
        {needsCredential ? <Label tone="dim">{translate('toolsUi.needCredential')}</Label> : null}
        {tool.error ? (
          <View accessibilityRole="alert">
            <Label tone="error">
              {translate('toolsUi.toolFailed', {
                tool: translate('toolsUi.toolDiscovery'),
                message: toolErrorText(tool.error),
              })}
            </Label>
          </View>
        ) : null}
      </Surface>
      {detail ? (
        <>
          <DataTable
            label={translate('toolScreens.subnetDiscovery')}
            rows={results}
            rowKey={resultKey}
            selectedKey={resultKey(detail)}
            onSelect={tool.setDetailKey}
            virtualized={false}
            columns={[
              {
                key: 'host',
                title: translate('toolsUi.host'),
                flex: 2,
                compact: 'title',
                text: (result) => result.sysName ?? result.ip,
              },
              {
                key: 'address',
                title: translate('toolsUi.address'),
                flex: 2,
                mono: true,
                compact: 'meta',
                text: (result) => `${result.ip}:${result.port ?? 161}`,
              },
              {
                key: 'version',
                title: translate('toolsUi.version'),
                width: 72,
                compact: 'trailing',
                text: (result) => result.version,
              },
              {
                key: 'credential',
                title: translate('toolsUi.credential'),
                flex: 1.5,
                compact: 'meta',
                hideBelow: 640,
                text: credentialName,
              },
              {
                key: 'latency',
                title: translate('toolsUi.latency'),
                width: 88,
                align: 'end',
                compact: 'meta',
                text: (result) => `${result.latencyMs} ms`,
              },
            ]}
          />
          <Surface>
            <Text accessibilityRole="header" style={[styles.heading, { color: t.text }]}>
              {detail.sysName ?? detail.ip}
            </Text>
            <Mono dim size={11}>
              {detail.ip}:{detail.port ?? 161} · {detail.version} · {credentialName(detail)} ·{' '}
              {detail.latencyMs} ms
            </Mono>
            <Label size={12}>
              {detail.sysDescr?.slice(0, 220) ??
                detail.sysObjectId ??
                translate('toolScreens.responded')}
            </Label>
            <Row style={styles.wrap}>
              <Button
                icon="save"
                title={translate('toolScreens.saveAgent')}
                loading={activeSave?.ip === detail.ip}
                loadingTitle={translate('toolScreens.saving')}
                disabled={
                  activeSave !== null ||
                  agentCollectionsBlocked ||
                  (AD_HOC_LABEL.test(detail.credentialLabel) &&
                    !communityForDiscoveryResult(detail.credentialLabel))
                }
                onPress={() => {
                  const match = AD_HOC_LABEL.exec(detail.credentialLabel);
                  const community = communityForDiscoveryResult(detail.credentialLabel);
                  if (match && !community) {
                    report(new Error(translate('toolScreens.reenterCommunity')));
                    return;
                  }
                  void saveDiscovered(detail, community).catch((caught) => {
                    if (!ownsEngine()) return;
                    setCommunities('');
                    report(caught);
                  });
                }}
              />
              <Button
                icon="live"
                title={translate(
                  tool.profileFor(detail) || communityForDiscoveryResult(detail.credentialLabel)
                    ? 'toolsUi.openQuery'
                    : 'toolsUi.saveAndQuery',
                )}
                variant="quiet"
                disabled={activeSave !== null}
                onPress={() => tool.openQuery(detail)}
              />
            </Row>
          </Surface>
        </>
      ) : null}
    </>
  );
}
