import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { ResolverSourceDraft, ResolverSourceHostKeyResult } from '@mibbeacon/core/client';
import { Button, Label, Mono } from '@mibbeacon/ui';
import { useEngine, useEngineOwnership } from '../engine-context';
import { useTranslate } from '../i18n/context';
import { followResolverOperation } from '../resolver-operation';
import { useHostConsent } from './HostConsentPrompt';

/** Reads a server's host key and copies it into the form only after confirmation. */
export function SshHostKeyProbe({
  kind,
  host,
  port,
  username,
  onConfirm,
}: {
  kind: 'sftp' | 'scp';
  host: string;
  port: string;
  username: string;
  onConfirm: (fingerprint: string) => void;
}) {
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const translate = useTranslate();
  const { confirmHosts, prompt } = useHostConsent();
  const [busy, setBusy] = useState(false);
  const [observed, setObserved] = useState<{ target: string; value: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A fingerprint read from another address must not be offered for this one.
  const target = `${host.trim()}:${port.trim()}`;

  const read = async () => {
    setBusy(true);
    setError(null);
    setObserved(null);
    try {
      const draft = {
        config: {
          id: 'host-key-probe',
          name: 'host-key-probe',
          enabled: true,
          priority: 0,
          kind,
          host: host.trim(),
          port: port.trim() ? Number(port) : undefined,
          username: username.trim(),
          root: '/',
          credentialKind: 'password',
          hostKeySha256: '',
          pathTemplate: '@mib@',
        },
      } as ResolverSourceDraft;
      const { handleId } = await engine.resolver.sources.probeHostKey(draft);
      const result = await followResolverOperation<ResolverSourceHostKeyResult>(
        engine,
        handleId,
        'source-host-key',
        { confirmHosts },
      );
      if (ownsEngine()) setObserved({ target, value: result.fingerprintSha256 });
    } catch (cause) {
      if (ownsEngine()) setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (ownsEngine()) setBusy(false);
    }
  };

  return (
    <View style={styles.container}>
      <Label tone="dim" size={11}>
        {translate('resolverUi.hostKeyHelp')}
      </Label>
      <Button
        title={translate(busy ? 'resolverUi.readingHostKey' : 'resolverUi.readHostKey')}
        small
        variant="ghost"
        disabled={busy || !host.trim()}
        onPress={() => void read()}
      />
      {prompt}
      {observed && observed.target === target ? (
        <View accessibilityLiveRegion="polite" style={styles.container}>
          <Label size={11}>{translate('resolverUi.hostKeyObserved')}</Label>
          <Mono>{`SHA256:${observed.value}`}</Mono>
          <Button
            title={translate('resolverUi.useFingerprint')}
            small
            onPress={() => {
              onConfirm(observed.value);
              setObserved(null);
            }}
          />
        </View>
      ) : null}
      {error ? (
        <Label tone="error" size={11}>
          {error}
        </Label>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ container: { gap: 6, alignItems: 'flex-start' } });
