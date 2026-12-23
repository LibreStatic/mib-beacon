/** Per-tenant administration: members with roles, and automation tokens. */
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Field, Label, ThemedSwitch } from '@mibbeacon/ui';
import type { Operations } from '@mibbeacon/appliance-client';
import { collect } from './ApplianceSections';
import {
  Choices,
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
  type AdminMessage,
} from './kit';

type Member = Operations['listMembers']['response']['items'][number];
type Account = Operations['listServiceAccounts']['response']['items'][number];
type Role = Operations['addMember']['body']['role'];
type Scope = Operations['createServiceAccount']['body']['scopes'][number];

const ROLES: readonly [Role, AdminMessage][] = [
  ['tenant-admin', 'roleAdmin'],
  ['operator', 'roleOperator'],
  ['viewer', 'roleViewer'],
];
const SCOPES: readonly [Scope, AdminMessage][] = [
  ['tenant.data.read', 'scopeRead'],
  ['tenant.agents.manage', 'scopeAgents'],
  ['tenant.rules.manage', 'scopeRules'],
  ['tenant.settings.manage', 'scopeSettings'],
  ['tenant.actions.run', 'scopeActions'],
  ['appliance.metrics.read', 'scopeMetrics'],
];

/** Picks among the tenants the person administers, or explains what is missing. */
function TenantScope({
  context,
  children,
}: {
  context: AdminContext;
  children: (tenantId: string) => React.ReactNode;
}) {
  const { t, session } = context;
  const tenants = session.tenants.filter(
    (tenant) => session.identity.applianceAdmin || tenant.role === 'tenant-admin',
  );
  const [chosen, setChosen] = useState(context.tenantId);
  const tenant = tenants.find((item) => item.id === chosen) ?? tenants[0];
  if (!tenant)
    return (
      <Panel title={t('tenants')} hint={t('needTenant')}>
        {session.identity.applianceAdmin ? (
          <Button title={t('newTenant')} onPress={() => context.openSection('tenants')} />
        ) : null}
      </Panel>
    );
  return (
    <>
      <Choices
        label={t('tenant')}
        options={tenants.map((item) => ({ value: item.id, label: item.name }))}
        selected={[tenant.id]}
        onSelect={setChosen}
      />
      <View key={tenant.id} style={styles.form}>
        {children(tenant.id)}
      </View>
    </>
  );
}

export function MembersSection({ context }: { context: AdminContext }) {
  return (
    <TenantScope context={context}>
      {(tenantId) => <Members context={context} tenantId={tenantId} />}
    </TenantScope>
  );
}

function Members({ context, tenantId }: { context: AdminContext; tenantId: string }) {
  const { api, t } = context;
  const members = useResource(
    () => collect<Member>(api.pages('listMembers', { params: { tenantId } })),
    [api, tenantId],
  );
  const changes = useMutations(context, () => members.reload());
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<Role>('viewer');
  const [create, setCreate] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const mayCreate = context.session.identity.applianceAdmin;
  const add = () =>
    changes
      .run(async () => {
        const name = username.trim();
        if (create) {
          await api.call('createUser', {
            body: { username: name, displayName: displayName.trim() || name, password },
          });
          // The account now exists; a failed membership can be retried without it.
          setCreate(false);
          setPassword('');
        }
        await api.call('addMember', { params: { tenantId }, body: { username: name, role } });
      })
      .then((done) => {
        if (!done) return;
        setUsername('');
        setDisplayName('');
      });
  return (
    <Panel title={t('members')}>
      <View style={styles.form}>
        <Field label={t('username')} value={username} onChangeText={setUsername} />
        <Choices
          label={t('role')}
          options={ROLES.map(([value, label]) => ({ value, label: t(label) }))}
          selected={[role]}
          onSelect={setRole}
        />
        {mayCreate ? (
          <View style={styles.actions}>
            <ThemedSwitch
              accessibilityLabel={t('createAndAdd')}
              value={create}
              onValueChange={setCreate}
            />
            <Label>{t('createAndAdd')}</Label>
          </View>
        ) : null}
        {create ? (
          <>
            <Field label={t('displayName')} value={displayName} onChangeText={setDisplayName} />
            <Field
              label={t('newPassword')}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="new-password"
            />
          </>
        ) : null}
        <Button
          title={t('addMember')}
          disabled={!username.trim() || (create && password.length < 12) || changes.busy}
          onPress={() => void add()}
        />
      </View>
      <MutationStatus context={context} state={changes.state} />
      <Loaded context={context} resource={members} isEmpty={(items) => !items.length}>
        {(items) =>
          items.map((member) => {
            const params = { tenantId, userId: member.identityId };
            const ifMatch = member.revision;
            return (
              <Item
                key={member.identityId}
                title={member.displayName}
                details={[
                  member.username,
                  t(member.enabled ? 'enabled' : 'disabled'),
                  member.source !== 'manual' && t('mapped'),
                ]}
                actions={
                  member.enabled ? (
                    <ConfirmButton
                      context={context}
                      title={t('remove')}
                      disabled={changes.busy}
                      onConfirm={() =>
                        void changes.run(() => api.call('removeMember', { params, ifMatch }))
                      }
                    />
                  ) : (
                    <Button
                      small
                      title={t('restore')}
                      disabled={changes.busy}
                      onPress={() =>
                        void changes.run(() =>
                          api.call('updateMember', { params, ifMatch, body: { enabled: true } }),
                        )
                      }
                    />
                  )
                }
              >
                {member.enabled ? (
                  <Choices
                    label={t('role')}
                    options={ROLES.map(([value, label]) => ({ value, label: t(label) }))}
                    selected={[member.role as Role]}
                    disabled={changes.busy}
                    onSelect={(next) => {
                      if (next !== member.role)
                        void changes.run(() =>
                          api.call('updateMember', { params, ifMatch, body: { role: next } }),
                        );
                    }}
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

export function ServiceAccountsSection({ context }: { context: AdminContext }) {
  return (
    <TenantScope context={context}>
      {(tenantId) => <ServiceAccounts context={context} tenantId={tenantId} />}
    </TenantScope>
  );
}

function ServiceAccounts({ context, tenantId }: { context: AdminContext; tenantId: string }) {
  const { api, t } = context;
  const accounts = useResource(
    () => collect<Account>(api.pages('listServiceAccounts', { params: { tenantId } })),
    [api, tenantId],
  );
  const changes = useMutations(context, () => accounts.reload());
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState<Scope[]>(['tenant.data.read']);
  const [days, setDays] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const lifetime = Number(days);
  const validDays = !days.trim() || (Number.isInteger(lifetime) && lifetime > 0);
  return (
    <Panel title={t('serviceAccounts')}>
      {token ? (
        <OneTimeValue
          context={context}
          hint={t('tokenOnce')}
          values={[token]}
          onDone={() => setToken(null)}
        />
      ) : null}
      <View style={styles.form}>
        <Field label={t('name')} value={name} onChangeText={setName} />
        <Choices
          label={t('scopes')}
          // Appliance-wide, so only an appliance administrator can pass it on.
          options={SCOPES.filter(
            ([value]) =>
              value !== 'appliance.metrics.read' || context.session.identity.applianceAdmin,
          ).map(([value, label]) => ({ value, label: t(label) }))}
          selected={scopes}
          onSelect={(value) =>
            setScopes(
              scopes.includes(value) ? scopes.filter((item) => item !== value) : [...scopes, value],
            )
          }
        />
        <Field label={t('expiresDays')} value={days} onChangeText={setDays} inputMode="numeric" />
        <Button
          title={t('create')}
          disabled={!name.trim() || !scopes.length || !validDays || changes.busy}
          onPress={() =>
            void changes
              .run(async () => {
                const result = await api.call('createServiceAccount', {
                  params: { tenantId },
                  body: {
                    name: name.trim(),
                    scopes,
                    expiresAt: days.trim() ? Date.now() + lifetime * 86_400_000 : null,
                  },
                });
                setToken(result.data.token);
              })
              .then((done) => done && setName(''))
          }
        />
      </View>
      <MutationStatus context={context} state={changes.state} />
      <Loaded context={context} resource={accounts} isEmpty={(items) => !items.length}>
        {(items) =>
          items.map((account) => {
            const params = { tenantId, accountId: account.id };
            return (
              <Item
                key={account.id}
                title={account.name}
                details={[
                  `${account.tokenPrefix}…`,
                  SCOPES.filter(([scope]) => account.scopes.includes(scope))
                    .map(([, label]) => t(label))
                    .join(', '),
                  account.expiresAt ? `${t('expires')}: ${formatTime(account.expiresAt)}` : null,
                  account.revokedAt ? `${t('revoked')}: ${formatTime(account.revokedAt)}` : null,
                ]}
                actions={
                  account.revokedAt ? null : (
                    <>
                      <ConfirmButton
                        context={context}
                        title={t('rotate')}
                        disabled={changes.busy}
                        onConfirm={() =>
                          void changes.run(async () => {
                            const result = await api.call('rotateServiceAccount', {
                              params,
                              body: {},
                            });
                            setToken(result.data.token);
                          })
                        }
                      />
                      <ConfirmButton
                        context={context}
                        title={t('revoke')}
                        disabled={changes.busy}
                        onConfirm={() =>
                          void changes.run(() => api.call('revokeServiceAccount', { params }))
                        }
                      />
                    </>
                  )
                }
              />
            );
          })
        }
      </Loaded>
    </Panel>
  );
}
