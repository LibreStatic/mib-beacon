/** Single sign-on providers: a draft is edited, tested, and only then activated. */
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Field, Label } from '@mibbeacon/ui';
import type { Operations } from '@mibbeacon/appliance-client';
import {
  Choices,
  ConfirmButton,
  Item,
  Loaded,
  MutationStatus,
  Panel,
  styles,
  useMutations,
  useResource,
  type AdminContext,
} from './kit';

type Provider = Operations['listOidcProviders']['response']['items'][number];
type Settings = Operations['createOidcProvider']['body']['settings'];
type Grant = Settings['grants'][number];

export function ProvidersSection({ context, origin }: { context: AdminContext; origin: string }) {
  const { api, t } = context;
  const providers = useResource(
    async () => (await api.call('listOidcProviders')).data.items,
    [api],
  );
  const changes = useMutations(context, () => providers.reload());
  const [editing, setEditing] = useState<string | null>(null);
  const empty: Settings = {
    name: '',
    issuer: '',
    clientId: '',
    redirectUri: `${origin}/api/v1/auth/oidc/callback`,
    scopes: ['profile'],
    groupsClaim: 'groups',
    grants: [],
  };
  return (
    <Panel title={t('providers')}>
      <MutationStatus context={context} state={changes.state} />
      {editing === 'new' ? (
        <ProviderForm
          context={context}
          initial={empty}
          busy={changes.busy}
          onCancel={() => setEditing(null)}
          onSave={(settings, clientSecret) =>
            void changes
              .run(() =>
                api.call('createOidcProvider', {
                  body: { settings, clientSecret: clientSecret || null },
                }),
              )
              .then((done) => done && setEditing(null))
          }
        />
      ) : (
        <Button small title={t('newProvider')} onPress={() => setEditing('new')} />
      )}
      <Loaded context={context} resource={providers} isEmpty={(items) => !items.length}>
        {(items) =>
          items.map((provider: Provider) => {
            const shown = (provider.draft ?? provider.confirmed)!;
            const params = { providerId: provider.id };
            return (
              <Item
                key={provider.id}
                title={(provider.confirmed ?? shown).name}
                details={[
                  shown.issuer,
                  [
                    t(provider.enabled ? 'enabled' : 'disabled'),
                    provider.confirmed && t('confirmed'),
                    provider.draft && t(provider.draftTested ? 'tested' : 'draft'),
                  ]
                    .filter(Boolean)
                    .join(' · '),
                ]}
                actions={
                  <>
                    <Button
                      small
                      variant="ghost"
                      title={t('edit')}
                      onPress={() => setEditing(provider.id)}
                    />
                    <Button
                      small
                      variant="ghost"
                      title={t('test')}
                      disabled={changes.busy}
                      onPress={() =>
                        void changes.run(() => api.call('testOidcProvider', { params, body: {} }))
                      }
                    />
                    {provider.draft ? (
                      <Button
                        small
                        title={t('activate')}
                        disabled={!provider.draftTested || changes.busy}
                        onPress={() =>
                          void changes.run(() =>
                            api.call('activateOidcProvider', {
                              params,
                              body: {},
                              ifMatch: provider.revision,
                            }),
                          )
                        }
                      />
                    ) : null}
                    <ConfirmButton
                      context={context}
                      title={t(provider.enabled ? 'disable' : 'enable')}
                      disabled={changes.busy}
                      onConfirm={() =>
                        void changes.run(() =>
                          api.call('updateOidcProvider', {
                            params,
                            body: { enabled: !provider.enabled },
                            ifMatch: provider.revision,
                          }),
                        )
                      }
                    />
                  </>
                }
              >
                {editing === provider.id ? (
                  <ProviderForm
                    context={context}
                    initial={shown}
                    existing
                    busy={changes.busy}
                    onCancel={() => setEditing(null)}
                    onSave={(settings, clientSecret) =>
                      void changes
                        .run(() =>
                          api.call('updateOidcProvider', {
                            params,
                            ifMatch: provider.revision,
                            // An empty secret field keeps the stored secret.
                            body: { settings, ...(clientSecret ? { clientSecret } : {}) },
                          }),
                        )
                        .then((done) => done && setEditing(null))
                    }
                  />
                ) : null}
              </Item>
            );
          })
        }
      </Loaded>
    </Panel>
  );
}

function ProviderForm({
  context,
  initial,
  existing,
  busy,
  onSave,
  onCancel,
}: {
  context: AdminContext;
  initial: Settings;
  existing?: boolean;
  busy: boolean;
  onSave: (settings: Settings, clientSecret: string) => void;
  onCancel: () => void;
}) {
  const { t, session } = context;
  const [draft, setDraft] = useState(initial);
  const [scopes, setScopes] = useState(initial.scopes.join(' '));
  const [secret, setSecret] = useState('');
  const set = (patch: Partial<Settings>) => setDraft((value) => ({ ...value, ...patch }));
  const setGrant = (index: number, patch: Partial<Grant>) =>
    set({ grants: draft.grants.map((item, at) => (at === index ? { ...item, ...patch } : item)) });
  const complete =
    draft.name.trim() &&
    draft.issuer.trim() &&
    draft.clientId.trim() &&
    draft.grants.every((grant) => grant.group.trim() && grant.tenantId);
  return (
    <View style={styles.form}>
      <Field label={t('name')} value={draft.name} onChangeText={(name) => set({ name })} />
      <Field
        label={t('issuer')}
        value={draft.issuer}
        editable={!existing}
        inputMode="url"
        onChangeText={(issuer) => set({ issuer })}
      />
      <Field
        label={t('clientId')}
        value={draft.clientId}
        onChangeText={(clientId) => set({ clientId })}
      />
      <Field
        label={t('clientSecret')}
        value={secret}
        onChangeText={setSecret}
        secureTextEntry
        autoComplete="off"
      />
      <Field
        label={t('redirectUri')}
        value={draft.redirectUri}
        inputMode="url"
        onChangeText={(redirectUri) => set({ redirectUri })}
      />
      <Field label={t('extraScopes')} value={scopes} onChangeText={setScopes} />
      <Field
        label={t('groupsClaim')}
        value={draft.groupsClaim}
        onChangeText={(groupsClaim) => set({ groupsClaim })}
      />
      <Choices
        label={t('secondFactor')}
        options={[
          { value: 'admins', label: t('secondFactorAdmins') },
          { value: 'everyone', label: t('secondFactorEveryone') },
          { value: 'off', label: t('secondFactorOff') },
        ]}
        selected={[draft.localSecondFactor ?? 'admins']}
        onSelect={(localSecondFactor) => set({ localSecondFactor })}
      />
      <Label tone="dim" size={12}>
        {t('secondFactorHint')}
      </Label>
      <Label>{t('mappings')}</Label>
      <Label tone="dim" size={12}>
        {t('mappingHint')}
      </Label>
      {draft.grants.map((grant, index) => (
        <Item
          key={index}
          title={`${t('group')} ${index + 1}`}
          actions={
            <Button
              small
              variant="ghost"
              title={t('remove')}
              onPress={() => set({ grants: draft.grants.filter((_item, at) => at !== index) })}
            />
          }
        >
          <Field
            label={t('group')}
            value={grant.group}
            onChangeText={(group) => setGrant(index, { group })}
          />
          <Choices
            label={t('tenant')}
            options={session.tenants.map((item) => ({ value: item.id, label: item.name }))}
            selected={[grant.tenantId]}
            onSelect={(tenantId) => setGrant(index, { tenantId })}
          />
          <Choices
            label={t('role')}
            options={[
              { value: 'tenant-admin', label: t('roleAdmin') },
              { value: 'operator', label: t('roleOperator') },
              { value: 'viewer', label: t('roleViewer') },
            ]}
            selected={[grant.role]}
            onSelect={(role) => setGrant(index, { role })}
          />
        </Item>
      ))}
      {session.tenants.length ? (
        <Button
          small
          variant="ghost"
          title={t('addMapping')}
          onPress={() =>
            set({
              grants: [
                ...draft.grants,
                { group: '', tenantId: session.tenants[0]!.id, role: 'viewer' },
              ],
            })
          }
        />
      ) : (
        <Button small title={t('newTenant')} onPress={() => context.openSection('tenants')} />
      )}
      <View style={styles.actions}>
        <Button
          small
          title={t('saveDraft')}
          disabled={!complete || busy}
          onPress={() => onSave({ ...draft, scopes: scopes.split(/\s+/).filter(Boolean) }, secret)}
        />
        <Button small variant="ghost" title={t('cancel')} onPress={onCancel} />
      </View>
    </View>
  );
}
