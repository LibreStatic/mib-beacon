import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { ApplianceApiError } from '@mibbeacon/appliance-client';
import { Button, Field, Label } from '@mibbeacon/ui';
import { secondFactor, type ApplianceClient } from '../appliance-client';
import type { MessageKey } from '../i18n';
import { AppliancePanel } from '../components/AppliancePanel';

type Translate = (key: MessageKey) => string;

const locationHas = (query: string) =>
  typeof window !== 'undefined' && window.location?.search.includes(query);

/** Drops the sign-in markers so a reload starts from the normal screen. */
const clearSignInQuery = () => window.history?.replaceState(null, '', window.location.pathname);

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
  // The identity provider accepted the account; only the local second factor is left.
  const [ssoFactor, setSsoFactor] = useState(() => locationHas('second_factor=') === true);
  const [factor, setFactor] = useState(ssoFactor);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(() =>
    locationHas('signin_error=')
      ? 'appliance.admin.ssoFailed'
      : null,
  );
  const [providers, setProviders] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    let active = true;
    // Password sign-in keeps working when providers cannot be listed.
    void client.api
      .call('listSignInProviders')
      .then((result) => {
        if (active) setProviders(result.data.items);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [client]);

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

  const confirmSso = async () => {
    if (busy || !code.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await client.api.call('completeOidcSecondFactor', { body: secondFactor(code) });
      clearSignInQuery();
      onSignedIn();
    } catch (failure) {
      const reason = failure instanceof ApplianceApiError ? failure.code : '';
      setCode('');
      if (reason === 'sign_in_expired') leaveFactor();
      setError(
        reason === 'sign_in_expired'
          ? 'appliance.signInExpired'
          : reason === 'rate_limited'
            ? 'appliance.rateLimited'
            : reason === 'invalid_code'
              ? 'appliance.admin.errorCode'
              : 'appliance.unreachable',
      );
    } finally {
      setBusy(false);
    }
  };
  const leaveFactor = () => {
    if (ssoFactor) clearSignInQuery();
    setSsoFactor(false);
    setFactor(false);
    setCode('');
    setPassword('');
    setError(null);
  };

  const submit = () => void (ssoFactor ? confirmSso() : setupOpen ? setup() : signIn());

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
        disabled={
          ssoFactor
            ? !code.trim()
            : !username || !password || (setupOpen && !token) || (factor && !code.trim())
        }
        onPress={submit}
      />
      {!setupOpen && !factor
        ? providers.map((provider) => (
            <Button
              key={provider.id}
              variant="ghost"
              title={`${translate('appliance.admin.ssoWith')} ${provider.name}`}
              onPress={() =>
                window.location.assign(
                  `/api/v1/auth/oidc/start?providerId=${encodeURIComponent(provider.id)}`,
                )
              }
            />
          ))
        : null}
      {factor ? (
        <Button
          variant="ghost"
          title={translate('appliance.cancel')}
          onPress={leaveFactor}
        />
      ) : null}
    </AppliancePanel>
  );
}
