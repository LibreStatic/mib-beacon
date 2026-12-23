import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import type { DiscoveryResult, EngineAPI } from '@mibbeacon/core/client';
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
import { refreshAgentProfiles } from '../../actions';
import type { AgentPersistentCollectionsController } from '../../agent-persistent-collections';
import { useTranslate } from '../../i18n/context';
import { translateNow } from '../../i18n/runtime';
import { toolErrorText } from '../../tool-error-text';
import { useAppStore } from '../../store';
import { AgentChips, styles, toggle, type RunToolStart, type ToolContext } from './shared';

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
  return (
    <>
      <Card>
        <SectionTitle>{translate('toolScreens.subnetDiscovery')}</SectionTitle>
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
        <Label tone="dim" size={10}>
          {translate('toolScreens.mobileLimit')}
        </Label>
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
        <Row>
          <Button
            title={tool.handle ? translate('toolScreens.running') : translate('toolScreens.start')}
            disabled={Boolean(tool.handle) || needsCredential}
            onPress={onStart}
          />
          <Button
            title={translate('toolScreens.cancel')}
            variant="ghost"
            disabled={!tool.handle}
            onPress={onCancel}
          />
        </Row>
        {needsCredential ? <Label tone="dim">{translate('toolsUi.needCredential')}</Label> : null}
        <Label tone="dim">{tool.progress ?? translate('toolScreens.idle')}</Label>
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
      </Card>
      {results.map((result) => (
        <Card key={`${result.ip}-${result.credentialLabel}`}>
          <Row style={styles.between}>
            <View>
              <SectionTitle>{result.sysName ?? result.ip}</SectionTitle>
              <Mono dim size={10}>
                {result.ip}:{result.port ?? 161} · {result.version} ·{' '}
                {AD_HOC_LABEL.test(result.credentialLabel)
                  ? translate('toolScreens.communityN', {
                      n: AD_HOC_LABEL.exec(result.credentialLabel)![1]!,
                    })
                  : result.credentialLabel}{' '}
                · {result.latencyMs} ms
              </Mono>
            </View>
            <Pill text="SNMP" color={t.ok} />
          </Row>
          <Label size={10}>
            {result.sysDescr?.slice(0, 220) ??
              result.sysObjectId ??
              translate('toolScreens.responded')}
          </Label>
          <Row style={styles.wrap}>
            <Button
              title={translate('toolScreens.saveAgent')}
              small
              loading={activeSave?.ip === result.ip}
              loadingTitle={translate('toolScreens.saving')}
              disabled={
                activeSave !== null ||
                agentCollectionsBlocked ||
                (AD_HOC_LABEL.test(result.credentialLabel) &&
                  !communityForDiscoveryResult(result.credentialLabel))
              }
              onPress={() => {
                const match = AD_HOC_LABEL.exec(result.credentialLabel);
                const community = communityForDiscoveryResult(result.credentialLabel);
                if (match && !community) {
                  report(new Error(translate('toolScreens.reenterCommunity')));
                  return;
                }
                void saveDiscovered(result, community).catch((caught) => {
                  if (!ownsEngine()) return;
                  setCommunities('');
                  report(caught);
                });
              }}
            />
            <Button
              title={translate(
                tool.profileFor(result) || communityForDiscoveryResult(result.credentialLabel)
                  ? 'toolsUi.openQuery'
                  : 'toolsUi.saveAndQuery',
              )}
              small
              variant="ghost"
              disabled={activeSave !== null}
              onPress={() => tool.openQuery(result)}
            />
          </Row>
        </Card>
      ))}
    </>
  );
}
