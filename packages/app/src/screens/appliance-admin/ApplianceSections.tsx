/** Appliance-wide administration: status, tenants, accounts, sessions, audit, security. */
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Field, Label, ThemedSwitch } from '@mibbeacon/ui';
import type { Operations } from '@mibbeacon/appliance-client';
import { tenantSlug } from '../../appliance-client';
import {
  Choices,
  ConfirmButton,
  Item,
  Loaded,
  MutationStatus,
  Panel,
  formatTime,
  styles,
  useMutations,
  useResource,
  type AdminContext,
} from './kit';

type User = Operations['listUsers']['response']['items'][number];
type Tenant = Operations['listAllTenants']['response']['items'][number];

/** Follows the cursor so a screen never silently shows only the first page. */
export async function collect<T>(items: AsyncIterable<unknown>): Promise<T[]> {
  const result: T[] = [];
  for await (const item of items) result.push(item as T);
  return result;
}

export function StatusSection({ context }: { context: AdminContext }) {
  const { api, t } = context;
  const status = useResource(async () => {
    const [state, diagnostics, tenants] = await Promise.all([
      api.call('getStatus'),
      api.call('getApplianceDiagnostics'),
      collect<Tenant>(api.pages('listAllTenants', {})),
    ]);
    return {
      workers: state.data.workers,
      readiness: state.data.readiness as {
        status: string;
        checks: { disk: string };
      },
      diagnostics: diagnostics.data as {
        schemaVersion: number;
        activeSessions: number;
        tenants: { total: number; enabled: number };
        accounts: { total: number; enabled: number };
      },
      tenants,
    };
  }, [api]);
  return (
    <Panel title={t('status')}>
      <Loaded context={context} resource={status}>
        {(data) => (
          <>
            <Label>{`${t('readiness')}: ${data.readiness.status}`}</Label>
            <Label>{`${t('disk')}: ${data.readiness.checks.disk}`}</Label>
            <Label>{`${t('schema')}: ${data.diagnostics.schemaVersion}`}</Label>
            <Label>{`${t('tenants')}: ${data.diagnostics.tenants.enabled} / ${data.diagnostics.tenants.total}`}</Label>
            <Label>{`${t('users')}: ${data.diagnostics.accounts.enabled} / ${data.diagnostics.accounts.total}`}</Label>
            <Label>{`${t('activeSessions')}: ${data.diagnostics.activeSessions}`}</Label>
            <Panel title={t('workers')}>
              {data.workers.length === 0 ? <Label tone="dim">{t('noWorkers')}</Label> : null}
              {data.workers.map((worker) => (
                <Item
                  key={worker.tenantId}
                  title={
                    data.tenants.find((tenant) => tenant.id === worker.tenantId)?.name ??
                    worker.tenantId
                  }
                  details={[worker.state, worker.reason, formatTime(worker.updatedAt)]}
                />
              ))}
            </Panel>
            <Button small variant="ghost" title={t('retry')} onPress={() => void status.reload()} />
          </>
        )}
      </Loaded>
    </Panel>
  );
}

export function TenantsSection({ context }: { context: AdminContext }) {
  const { api, t } = context;
  const tenants = useResource(() => collect<Tenant>(api.pages('listAllTenants', {})), [api]);
  const changes = useMutations(context, () =>
    Promise.all([tenants.reload(), context.refreshSession()]),
  );
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const identifier = slug.trim() || tenantSlug(name);
  return (
    <Panel title={t('tenants')} hint={t('disableTenantHint')}>
      <View style={styles.form}>
        <Field label={t('name')} value={name} onChangeText={setName} />
        <Field
          label={t('identifier')}
          value={slug}
          onChangeText={setSlug}
          placeholder={tenantSlug(name)}
        />
        <Button
          title={t('newTenant')}
          disabled={!name.trim() || !identifier || changes.busy}
          onPress={() =>
            void changes
              .run(() =>
                api.call('createTenant', { body: { name: name.trim(), slug: identifier } }),
              )
              .then((done) => {
                if (done) {
                  setName('');
                  setSlug('');
                }
              })
          }
        />
      </View>
      <MutationStatus context={context} state={changes.state} />
      <Loaded context={context} resource={tenants} isEmpty={(items) => !items.length}>
        {(items) =>
          items.map((tenant) => (
            <TenantItem key={tenant.id} context={context} tenant={tenant} changes={changes} />
          ))
        }
      </Loaded>
    </Panel>
  );
}

function TenantItem({
  context,
  tenant,
  changes,
}: {
  context: AdminContext;
  tenant: Tenant;
  changes: ReturnType<typeof useMutations>;
}) {
  const { api, t } = context;
  /** Null while not editing; the confirmed name stays in the title until the server agrees. */
  const [draft, setDraft] = useState<string | null>(null);
  const update = (body: { name?: string; enabled?: boolean }) =>
    changes.run(() =>
      api.call('updateTenant', {
        params: { targetTenantId: tenant.id },
        body,
        ifMatch: tenant.revision,
      }),
    );
  return (
    <Item
      title={tenant.name}
      details={[tenant.slug, t(tenant.enabled ? 'enabled' : 'disabled')]}
      actions={
        <>
          <Button
            small
            variant="ghost"
            title={t(draft === null ? 'edit' : 'cancel')}
            onPress={() => setDraft(draft === null ? tenant.name : null)}
          />
          {tenant.enabled ? (
            <ConfirmButton
              context={context}
              title={t('disable')}
              disabled={changes.busy}
              onConfirm={() => void update({ enabled: false })}
            />
          ) : (
            <Button
              small
              title={t('restore')}
              disabled={changes.busy}
              onPress={() => void update({ enabled: true })}
            />
          )}
        </>
      }
    >
      {draft !== null ? (
        <View style={styles.form}>
          <Field label={t('name')} value={draft} onChangeText={setDraft} />
          <Button
            small
            title={t('save')}
            disabled={!draft.trim() || changes.busy}
            onPress={() =>
              // The title keeps the confirmed name; a rejected draft is discarded.
              void update({ name: draft.trim() }).then(() => setDraft(null))
            }
          />
        </View>
      ) : null}
    </Item>
  );
}

export function UsersSection({ context }: { context: AdminContext }) {
  const { api, t } = context;
  const users = useResource(() => collect<User>(api.pages('listUsers', {})), [api]);
  const changes = useMutations(context, () => users.reload());
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [admin, setAdmin] = useState(false);
  return (
    <Panel title={t('users')}>
      <View style={styles.form}>
        <Label>{t('newAccount')}</Label>
        <Field label={t('username')} value={username} onChangeText={setUsername} />
        <Field label={t('displayName')} value={displayName} onChangeText={setDisplayName} />
        <Field
          label={t('newPassword')}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
        />
        <View style={styles.actions}>
          <ThemedSwitch
            accessibilityLabel={t('applianceAdmin')}
            value={admin}
            onValueChange={setAdmin}
          />
          <Label>{t('applianceAdmin')}</Label>
        </View>
        <Button
          title={t('create')}
          disabled={!username.trim() || password.length < 12 || changes.busy}
          onPress={() =>
            void changes
              .run(() =>
                api.call('createUser', {
                  body: {
                    username: username.trim(),
                    displayName: displayName.trim() || username.trim(),
                    password,
                    applianceAdmin: admin,
                  },
                }),
              )
              .then((done) => {
                if (!done) return;
                setUsername('');
                setDisplayName('');
                setPassword('');
                setAdmin(false);
              })
          }
        />
      </View>
      <MutationStatus context={context} state={changes.state} />
      <Loaded context={context} resource={users}>
        {(items) =>
          items.map((user) => (
            <UserItem key={user.id} context={context} user={user} users={items} changes={changes} />
          ))
        }
      </Loaded>
    </Panel>
  );
}

function UserItem({
  context,
  user,
  users,
  changes,
}: {
  context: AdminContext;
  user: User;
  users: readonly User[];
  changes: ReturnType<typeof useMutations>;
}) {
  const { api, t } = context;
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(user.displayName);
  const [password, setPassword] = useState('');
  const [replacement, setReplacement] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [removeLinks, setRemoveLinks] = useState(false);
  const self = user.id === context.session.identity.id;
  const update = (body: { displayName?: string; enabled?: boolean; applianceAdmin?: boolean }) =>
    changes.run(() =>
      api.call('updateUser', { params: { userId: user.id }, body, ifMatch: user.revision }),
    );
  const candidates = users.filter(
    (other) =>
      other.id !== user.id && other.enabled && other.applianceAdmin && other.kind === 'local',
  );
  return (
    <Item
      title={user.displayName}
      details={[
        user.username,
        [
          t(user.enabled ? 'enabled' : 'disabled'),
          user.applianceAdmin && t('applianceAdmin'),
          user.breakGlass && t('emergency'),
          user.kind === 'oidc' && t('providers'),
        ]
          .filter(Boolean)
          .join(' · '),
      ]}
      actions={
        <Button
          small
          variant="ghost"
          title={t(open ? 'cancel' : 'edit')}
          onPress={() => {
            setName(user.displayName);
            setOpen(!open);
          }}
        />
      }
    >
      {open ? (
        <View style={styles.form}>
          <Field label={t('displayName')} value={name} onChangeText={setName} />
          <View style={styles.actions}>
            <Button
              small
              title={t('save')}
              disabled={!name.trim() || name.trim() === user.displayName || changes.busy}
              onPress={() =>
                void update({ displayName: name.trim() }).then((done) => {
                  // A refused change restores the confirmed name.
                  if (!done) setName(user.displayName);
                })
              }
            />
            {!user.breakGlass ? (
              <>
                <ConfirmButton
                  context={context}
                  title={t(user.enabled ? 'disable' : 'enable')}
                  disabled={changes.busy}
                  onConfirm={() => void update({ enabled: !user.enabled })}
                />
                <ConfirmButton
                  context={context}
                  title={t(user.applianceAdmin ? 'removeAdmin' : 'makeAdmin')}
                  disabled={changes.busy}
                  onConfirm={() => void update({ applianceAdmin: !user.applianceAdmin })}
                />
              </>
            ) : null}
            {!self && user.kind === 'local' ? (
              <ConfirmButton
                context={context}
                title={t('resetTotp')}
                disabled={changes.busy}
                onConfirm={() =>
                  void changes.run(() => api.call('resetUserTotp', { params: { userId: user.id } }))
                }
              />
            ) : null}
          </View>
          {!self && user.kind === 'local' ? (
            <>
              <LinkedAccounts context={context} userId={user.id} changes={changes} />
              <View style={styles.actions}>
                <ThemedSwitch
                  accessibilityLabel={t('removeLinks')}
                  value={removeLinks}
                  onValueChange={setRemoveLinks}
                />
                <Label>{t('removeLinks')}</Label>
              </View>
              <Field
                label={t('newPassword')}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoComplete="new-password"
              />
              <ConfirmButton
                context={context}
                title={t('resetPassword')}
                disabled={password.length < 12 || changes.busy}
                onConfirm={() =>
                  void changes
                    .run(() =>
                      api.call('resetUserPassword', {
                        params: { userId: user.id },
                        body: { password, removeExternalIdentities: removeLinks },
                      }),
                    )
                    .then((done) => done && setPassword(''))
                }
              />
            </>
          ) : null}
          {user.breakGlass ? (
            <View style={styles.form}>
              <Label tone="dim">{t('transferHint')}</Label>
              <Choices
                label={t('transfer')}
                options={candidates.map((item) => ({ value: item.id, label: item.username }))}
                selected={[replacement]}
                onSelect={setReplacement}
              />
              <Field label={t('confirmName')} value={confirmation} onChangeText={setConfirmation} />
              <ConfirmButton
                context={context}
                title={t('transfer')}
                disabled={!replacement || !confirmation.trim() || changes.busy}
                onConfirm={() =>
                  void changes.run(() =>
                    api.call('transferBreakGlass', {
                      params: { userId: user.id },
                      body: { replacementUserId: replacement, confirmation },
                    }),
                  )
                }
              />
            </View>
          ) : null}
        </View>
      ) : null}
    </Item>
  );
}

/** Provider accounts that can sign in as this person, removable by an administrator. */
function LinkedAccounts({
  context,
  userId,
  changes,
}: {
  context: AdminContext;
  userId: string;
  changes: ReturnType<typeof useMutations>;
}) {
  const { api, t } = context;
  const links = useResource(
    async () => (await api.call('listUserExternalIdentities', { params: { userId } })).data.items,
    [api, userId],
  );
  return (
    <View style={styles.form}>
      <Label>{t('linked')}</Label>
      <Loaded context={context} resource={links} isEmpty={(items) => !items.length}>
        {(items) =>
          items.map((link) => (
            <Item
              key={link.id}
              title={link.issuer}
              details={[link.subject]}
              actions={
                <ConfirmButton
                  context={context}
                  title={t('unlink')}
                  disabled={changes.busy}
                  onConfirm={() =>
                    void changes
                      .run(() =>
                        api.call('unlinkUserExternalIdentity', {
                          params: { userId, linkId: link.id },
                        }),
                      )
                      .then(() => links.reload())
                  }
                />
              }
            />
          ))
        }
      </Loaded>
    </View>
  );
}

export function SessionsSection({ context }: { context: AdminContext }) {
  const { api, t } = context;
  type Session = Operations['listSessions']['response']['items'][number];
  const sessions = useResource(() => collect<Session>(api.pages('listSessions', {})), [api]);
  const changes = useMutations(context, () => sessions.reload());
  return (
    <Panel title={t('sessions')}>
      <MutationStatus context={context} state={changes.state} />
      <Loaded context={context} resource={sessions} isEmpty={(items) => !items.length}>
        {(items) =>
          items.map((session) => (
            <Item
              key={session.id}
              title={session.username}
              details={[
                `${t('lastSeen')}: ${formatTime(session.lastSeenAt)}`,
                session.current && t('thisSession'),
              ]}
              actions={
                <ConfirmButton
                  context={context}
                  title={t('revoke')}
                  disabled={changes.busy}
                  onConfirm={() =>
                    void changes.run(() =>
                      api.call('revokeSession', { params: { sessionId: session.id } }),
                    )
                  }
                />
              }
            />
          ))
        }
      </Loaded>
    </Panel>
  );
}

export function AuditSection({ context }: { context: AdminContext }) {
  const { api, t } = context;
  const appliance = context.session.identity.applianceAdmin;
  const tenants = context.session.tenants.filter(
    (tenant) => appliance || tenant.role === 'tenant-admin',
  );
  const [scope, setScope] = useState(appliance ? '' : (tenants[0]?.id ?? ''));
  const [pages, setPages] = useState(1);
  const audit = useResource(async () => {
    type Entry = Operations['listAudit']['response']['items'][number];
    const items: Entry[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < pages; page += 1) {
      const query: { limit: number; cursor?: string } = {
        limit: 50,
        ...(cursor ? { cursor } : {}),
      };
      const result: { data: Operations['listAudit']['response'] } = scope
        ? await api.call('listTenantAudit', { params: { tenantId: scope }, query })
        : await api.call('listAudit', { query });
      items.push(...result.data.items);
      cursor = result.data.nextCursor;
      if (!cursor) break;
    }
    return { items, more: Boolean(cursor) };
  }, [api, scope, pages]);
  return (
    <Panel title={t('audit')}>
      <Choices
        label={t('tenant')}
        options={[
          ...(appliance ? [{ value: '', label: t('appliance') }] : []),
          ...tenants.map((tenant) => ({ value: tenant.id, label: tenant.name })),
        ]}
        selected={[scope]}
        onSelect={(value) => {
          setScope(value);
          setPages(1);
        }}
      />
      <Loaded context={context} resource={audit} isEmpty={(data) => !data.items.length}>
        {(data) => (
          <>
            {data.items.map((entry) => (
              <Item
                key={entry.id}
                title={`${entry.action} · ${entry.outcome}`}
                details={[
                  [formatTime(entry.createdAt), entry.actor ?? entry.authKind, entry.ipAddress]
                    .filter(Boolean)
                    .join(' · '),
                  entry.targetType && `${entry.targetType} ${entry.targetId ?? ''}`,
                ]}
              />
            ))}
            {data.more ? (
              <Button small title={t('loadMore')} onPress={() => setPages(pages + 1)} />
            ) : null}
          </>
        )}
      </Loaded>
    </Panel>
  );
}

export function SecuritySection({ context }: { context: AdminContext }) {
  return (
    <>
      <Panel title={context.t('security')} hint={context.t('securityText')} />
      {context.session.identity.applianceAdmin ? <NetworkPolicyPanel context={context} /> : null}
    </>
  );
}

/** Which private networks tenants may connect to. The draft is kept apart from the saved rule. */
function NetworkPolicyPanel({ context }: { context: AdminContext }) {
  const { api, t } = context;
  const policy = useResource(async () => (await api.call('getNetworkPolicy')).data, [api]);
  const mutations = useMutations(context, () => policy.reload());
  const [mode, setMode] = useState<'allow' | 'restrict' | null>(null);
  const [list, setList] = useState<string | null>(null);
  return (
    <Panel title={t('networkTitle')} hint={t('networkHint')}>
      <Loaded context={context} resource={policy}>
        {(data) => {
          const selected = mode ?? data.privateNetworks;
          const text = list ?? data.allowed.join('\n');
          return (
            <View style={styles.form}>
              <Choices
                label={t('networkMode')}
                options={[
                  { value: 'allow', label: t('networkAllow') },
                  { value: 'restrict', label: t('networkRestrict') },
                ]}
                selected={[selected]}
                onSelect={setMode}
                disabled={mutations.busy}
              />
              {selected === 'restrict' ? (
                <Field
                  label={t('networkAllowed')}
                  value={text}
                  onChangeText={setList}
                  multiline
                  autoCapitalize="none"
                />
              ) : null}
              <Button
                title={t('networkSave')}
                disabled={mutations.busy || (mode === null && list === null)}
                onPress={() =>
                  void mutations
                    .run(() =>
                      api.call('setNetworkPolicy', {
                        body: {
                          privateNetworks: selected,
                          allowed: text.split(/[\s,]+/).filter(Boolean),
                        },
                        ifMatch: data.revision,
                      }),
                    )
                    // Saved or refused, the fields return to what the server confirms.
                    .then(() => {
                      setMode(null);
                      setList(null);
                    })
                }
              />
              <MutationStatus context={context} state={mutations.state} />
            </View>
          );
        }}
      </Loaded>
    </Panel>
  );
}
