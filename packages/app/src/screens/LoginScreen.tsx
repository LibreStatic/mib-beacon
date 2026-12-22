import { useState } from 'react';
import { View } from 'react-native';
import { Button, Field, Label } from '@mibbeacon/ui';
import { secondFactor, type ApplianceClient } from '../appliance-client';
import type { MessageKey } from '../i18n';
import { AppliancePanel } from '../components/AppliancePanel';

type Translate = (key: MessageKey) => string;

/** Sign-in with a second factor, or first-run administrator setup. */
export function LoginScreen({
  client,
  setupRequired,
  translate,
  onSignedIn,
}: {
  client: ApplianceClient;
  setupRequired: boolean;
  translate: Translate;
  onSignedIn: () => void;
}) {
  const [setupOpen, setSetupOpen] = useState(setupRequired);
  const [token, setToken] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [factor, setFactor] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);

  const signIn = async () => {
    if (busy || !username || !password) return;
    setBusy(true);
    setError(null);
    const outcome = await client.login({
      username,
      password,
      ...(factor ? secondFactor(code) : {}),
    });
    setBusy(false);
    if (outcome === 'ok') return onSignedIn();
    if (outcome === 'factor_required') return setFactor(true);
    setCode('');
    setError(
      outcome === 'rate_limited'
        ? 'appliance.rateLimited'
        : outcome === 'unreachable'
          ? 'appliance.unreachable'
          : factor
            ? 'appliance.invalidCode'
            : 'appliance.invalidCredentials',
    );
  };

  const setup = async () => {
    if (busy || !token || !username || !password) return;
    setBusy(true);
    setError(null);
    const outcome = await client.setup({
      token: token.trim(),
      username,
      displayName: displayName.trim() || username,
      password,
    });
    setBusy(false);
    if (outcome === 'ok') {
      setSetupOpen(false);
      return void signIn();
    }
    setError(outcome === 'unreachable' ? 'appliance.unreachable' : 'appliance.setupRejected');
  };

  const submit = () => void (setupOpen ? setup() : signIn());

  return (
    <AppliancePanel
      title={translate(setupOpen ? 'appliance.setupTitle' : 'appliance.title')}
      hint={translate(
        setupOpen ? 'appliance.setupHint' : factor ? 'appliance.codeHint' : 'appliance.signInHint',
      )}
    >
      {setupOpen ? (
        <Field
          label={translate('appliance.setupToken')}
          value={token}
          onChangeText={setToken}
          secureTextEntry
          autoComplete="off"
        />
      ) : null}
      {factor ? (
        <Field
          label={translate('appliance.code')}
          value={code}
          onChangeText={setCode}
          onSubmitEditing={submit}
          autoComplete="one-time-code"
          autoFocus
        />
      ) : (
        <View style={{ gap: 12 }}>
          <Field
            label={translate('appliance.username')}
            value={username}
            onChangeText={setUsername}
            autoComplete="username"
          />
          {setupOpen ? (
            <Field
              label={translate('appliance.displayName')}
              value={displayName}
              onChangeText={setDisplayName}
              autoComplete="name"
            />
          ) : null}
          <Field
            label={translate('appliance.password')}
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={submit}
            secureTextEntry
            autoComplete={setupOpen ? 'new-password' : 'current-password'}
          />
        </View>
      )}
      {error ? (
        <View accessibilityRole="alert">
          <Label tone="error">{translate(error)}</Label>
        </View>
      ) : null}
      <Button
        title={translate(
          setupOpen
            ? 'appliance.createAdministrator'
            : factor
              ? 'appliance.verify'
              : 'appliance.signIn',
        )}
        loading={busy}
        loadingTitle={translate('appliance.signingIn')}
        disabled={!username || !password || (setupOpen && !token) || (factor && !code.trim())}
        onPress={submit}
      />
      {factor ? (
        <Button
          variant="ghost"
          title={translate('appliance.cancel')}
          onPress={() => {
            setFactor(false);
            setCode('');
            setPassword('');
            setError(null);
          }}
        />
      ) : null}
    </AppliancePanel>
  );
}
