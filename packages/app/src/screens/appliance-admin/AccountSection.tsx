import { useState } from 'react';
import { View } from 'react-native';
import { Button, Field, Label } from '@mibbeacon/ui';
import {
  ConfirmButton,
  Item,
  Loaded,
  MutationStatus,
  OneTimeValue,
  Panel,
  formatTime,
  styles,
  useMutations,
  useResource,
  type AdminContext,
} from './kit';

export function AccountSection({ context }: { context: AdminContext }) {
  const { api, t } = context;
  const security = useResource(async () => (await api.call('getMySecurity')).data, [api]);
  const providers = useResource(
    async () => (await api.call('listSignInProviders')).data.items,
    [api],
  );
  const sessions = useResource(
    async () => (await api.call('listMySessions', { query: { limit: 200 } })).data.items,
    [api],
  );
  const reconcile = () => Promise.all([security.reload(), sessions.reload()]);
  const passwordChange = useMutations(context, reconcile);
  const factor = useMutations(context, reconcile);
  const other = useMutations(context, reconcile);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [proof, setProof] = useState('');
  const [linkProof, setLinkProof] = useState('');
  const [enrolProof, setEnrolProof] = useState('');
  const [code, setCode] = useState('');
  const [enrolment, setEnrolment] = useState<{ secret: string; uri: string } | null>(null);
  const [recovery, setRecovery] = useState<string[] | null>(null);
  const identity = context.session.identity;
  const local = identity.kind !== 'oidc';

  return (
    <>
      <Panel title={identity.displayName} hint={identity.username}>
        {local ? (
          <View style={styles.form}>
            <Field
              label={t('currentPassword')}
              value={current}
              onChangeText={setCurrent}
              secureTextEntry
              autoComplete="current-password"
            />
            <Field
              label={t('newPassword')}
              value={next}
              onChangeText={setNext}
              secureTextEntry
              autoComplete="new-password"
            />
            <Button
              title={t('changePassword')}
              disabled={!current || next.length < 12 || passwordChange.busy}
              onPress={() =>
                void passwordChange
                  .run(() =>
                    api.call('changeMyPassword', {
                      body: { currentPassword: current, newPassword: next },
                    }),
                  )
                  .then((done) => {
                    if (done) {
                      setCurrent('');
                      setNext('');
                    }
                  })
              }
            />
            <MutationStatus context={context} state={passwordChange.state} />
          </View>
        ) : (
          <Label tone="dim">{t('externalPassword')}</Label>
        )}
      </Panel>

      {local ? (
        <Panel title={t('twoFactor')}>
          <Loaded context={context} resource={security}>
            {(data) => (
              <View style={styles.form}>
                {recovery ? (
                  <OneTimeValue
                    context={context}
                    hint={t('recoveryOnce')}
                    values={recovery}
                    onDone={() => setRecovery(null)}
                  />
                ) : null}
                {data.totpEnabled ? (
                  <>
                    <Label>{`${t('totpOn')} ${data.recoveryCodesRemaining}`}</Label>
                    <Field
                      label={t('currentPassword')}
                      value={proof}
                      onChangeText={setProof}
                      secureTextEntry
                      autoComplete="current-password"
                    />
                    <View style={styles.actions}>
                      <Button
                        small
                        title={t('newCodes')}
                        disabled={!proof || factor.busy}
                        onPress={() =>
                          void factor.run(async () => {
                            const result = await api.call('regenerateRecoveryCodes', {
                              body: { password: proof },
                            });
                            setRecovery(result.data.recoveryCodes);
                            setProof('');
                          })
                        }
                      />
                      <ConfirmButton
                        context={context}
                        title={t('totpDisable')}
                        disabled={!proof || factor.busy}
                        onConfirm={() =>
                          void factor.run(async () => {
                            await api.call('disableTotp', { body: { password: proof } });
                            setProof('');
                          })
                        }
                      />
                    </View>
                  </>
                ) : enrolment ? (
                  <>
                    <Label tone="dim">{t('totpSecret')}</Label>
                    <Field
                      accessibilityLabel={t('totpSecret')}
                      value={enrolment.secret}
                      editable={false}
                    />
                    <Field label={t('totpUri')} value={enrolment.uri} editable={false} />
                    <Field
                      label={t('totpCode')}
                      value={code}
                      onChangeText={setCode}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                    />
                    <View style={styles.actions}>
                      <Button
                        small
                        title={t('totpVerify')}
                        disabled={code.trim().length < 6 || factor.busy}
                        onPress={() =>
                          void factor.run(async () => {
                            const result = await api.call('confirmTotpEnrollment', {
                              body: { code: code.replace(/\s/g, '') },
                            });
                            setRecovery(result.data.recoveryCodes);
                            setEnrolment(null);
                            setCode('');
                          })
                        }
                      />
                      <Button
                        small
                        variant="ghost"
                        title={t('cancel')}
                        onPress={() => setEnrolment(null)}
                      />
                    </View>
                  </>
                ) : (
                  <>
                    <Label tone="dim">{t('totpOff')}</Label>
                    <Label tone="dim">{t('totpConfirm')}</Label>
                    <Field
                      label={t('currentPassword')}
                      value={enrolProof}
                      onChangeText={setEnrolProof}
                      secureTextEntry
                      autoComplete="current-password"
                    />
                    <Button
                      title={t('totpSetup')}
                      disabled={!enrolProof || factor.busy}
                      onPress={() =>
                        void factor.run(async () => {
                          const started = await api.call('beginTotpEnrollment', {
                            body: { currentPassword: enrolProof },
                          });
                          setEnrolProof('');
                          setEnrolment(started.data);
                        })
                      }
                    />
                  </>
                )}
                <MutationStatus context={context} state={factor.state} />
              </View>
            )}
          </Loaded>
        </Panel>
      ) : null}

      {local ? (
        <Panel title={t('linked')}>
          <Loaded context={context} resource={security}>
            {(data) => (
              <>
                {data.externalIdentities.map((link) => (
                  <Item
                    key={link.id}
                    title={link.issuer}
                    details={[link.subject]}
                    actions={
                      <ConfirmButton
                        context={context}
                        title={t('unlink')}
                        disabled={other.busy}
                        onConfirm={() =>
                          void other.run(() =>
                            api.call('unlinkMyExternalIdentity', { params: { linkId: link.id } }),
                          )
                        }
                      />
                    }
                  />
                ))}
                <Loaded context={context} resource={providers} isEmpty={(items) => !items.length}>
                  {(items) => (
                    <View style={styles.form}>
                      <Label tone="dim">{t('linkConfirm')}</Label>
                      <Field
                        label={t('currentPassword')}
                        value={linkProof}
                        onChangeText={setLinkProof}
                        secureTextEntry
                        autoComplete="current-password"
                      />
                      <View style={styles.actions}>
                        {items.map((provider) => (
                          <Button
                            key={provider.id}
                            small
                            title={`${t('link')}: ${provider.name}`}
                            disabled={!linkProof || other.busy}
                            onPress={() =>
                              void other.run(async () => {
                                const result = await api.call('linkMyExternalIdentity', {
                                  body: { providerId: provider.id, password: linkProof },
                                });
                                setLinkProof('');
                                context.navigate(result.data.url);
                              })
                            }
                          />
                        ))}
                      </View>
                    </View>
                  )}
                </Loaded>
              </>
            )}
          </Loaded>
        </Panel>
      ) : null}

      <Panel title={t('mySessions')}>
        <Loaded context={context} resource={sessions} isEmpty={(items) => !items.length}>
          {(items) => (
            <>
              {items.map((session) => (
                <Item
                  key={session.id}
                  title={formatTime(session.createdAt)}
                  details={[
                    `${t('lastSeen')}: ${formatTime(session.lastSeenAt)}`,
                    session.current && t('thisSession'),
                  ]}
                />
              ))}
              <ConfirmButton
                context={context}
                title={t('signOutOthers')}
                disabled={items.length < 2 || other.busy}
                onConfirm={() => void other.run(() => api.call('revokeMyOtherSessions'))}
              />
            </>
          )}
        </Loaded>
        <MutationStatus context={context} state={other.state} />
      </Panel>
    </>
  );
}
