import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { EngineAPI } from '@mibbeacon/core/client';
import {
  Button,
  Chip,
  Field,
  Label,
  Text,
  ThemeProvider,
  getCodeOssDefaultTheme,
  useTheme,
} from '@mibbeacon/ui';
import { adminSections, type AdminSection } from '../appliance-admin-state';
import { ApplianceSessionContext } from '../appliance-context';
import { ApplianceAdminScreen } from './ApplianceAdminScreen';
import type { AdminContext } from './appliance-admin/kit';
import { tenantSlug, type ApplianceClient, type ApplianceSession } from '../appliance-client';
import { EngineProvider } from '../engine-context';
import {
  createI18n,
  createTypedTranslator,
  isRtlLocale,
  type I18nInstance,
  type MessageKey,
} from '../i18n';
import { useAppStore } from '../store';
import { AppliancePanel } from '../components/AppliancePanel';
import { LoginScreen } from './LoginScreen';

export type ApplianceConnectionState = 'connecting' | 'ready' | 'lost' | 'unauthenticated';

export interface ApplianceConnection {
  engine: EngineAPI;
  close(): void;
}

export interface ApplianceRootProps {
  client: ApplianceClient;
  connect(
    tenantId: string,
    onState: (state: ApplianceConnectionState) => void,
  ): ApplianceConnection;
  /** Remembers the chosen tenant across reloads. */
  tenantStorage: { read(): string | null; write(tenantId: string | null): void };
  /** A reload guarantees no state of one tenant or account survives into another. */
  reload(): void;
  children: ReactNode;
}

const browserLocation = () => (typeof window === 'undefined' ? undefined : window.location);

type Translate = (key: MessageKey) => string;

export function ApplianceRoot(props: ApplianceRootProps) {
  const themeMode = useAppStore((state) => state.themeMode);
  const lightThemeId = useAppStore((state) => state.lightThemeId);
  const darkThemeId = useAppStore((state) => state.darkThemeId);
  const localePreference = useAppStore((state) => state.localePreference);
  const [i18n, setI18n] = useState<I18nInstance>();
  useEffect(() => {
    let active = true;
    const systemLocales = [
      (typeof navigator !== 'undefined' && navigator.language) ||
        Intl.DateTimeFormat().resolvedOptions().locale,
    ];
    void createI18n({ preference: localePreference, systemLocales }).then((instance) => {
      if (!active) return;
      setI18n(instance);
      if (typeof document !== 'undefined') {
        document.documentElement.lang = instance.language;
        document.documentElement.dir = isRtlLocale(instance.language) ? 'rtl' : 'ltr';
      }
    });
    return () => {
      active = false;
    };
  }, [localePreference]);
  const translate = useMemo(() => createTypedTranslator(i18n), [i18n]);

  return (
    <ThemeProvider
      mode={themeMode}
      density="comfortable"
      lightTheme={getCodeOssDefaultTheme(lightThemeId)}
      darkTheme={getCodeOssDefaultTheme(darkThemeId)}
    >
      <ApplianceGate {...props} translate={translate} />
    </ThemeProvider>
  );
}

function ApplianceGate({
  client,
  connect,
  tenantStorage,
  reload,
  children,
  translate,
}: ApplianceRootProps & { translate: Translate }) {
  const [session, setSession] = useState<ApplianceSession | null | undefined>(undefined);
  const [setupRequired, setSetupRequired] = useState(false);
  const [unreachable, setUnreachable] = useState(false);
  const [tenantId, setTenantId] = useState<string | null>(() => tenantStorage.read());
  const [signOutFailed, setSignOutFailed] = useState(false);
  const [admin, setAdmin] = useState<AdminSection | null>(null);

  const load = useCallback(async () => {
    setUnreachable(false);
    try {
      const current = await client.session();
      if (!current) setSetupRequired(await client.bootstrapRequired());
      setSession(current);
    } catch {
      setUnreachable(true);
    }
  }, [client]);
  useEffect(() => {
    void load();
  }, [load]);

  const tenant =
    session?.tenants.find((item) => item.id === tenantId) ?? session?.tenants[0] ?? null;

  const signOut = useCallback(() => {
    setSignOutFailed(false);
    void client.logout().then((done) => {
      if (done) reload();
      else setSignOutFailed(true);
    });
  }, [client, reload]);
  const switchTenant = useCallback(
    (next: string) => {
      tenantStorage.write(next);
      // Rotates the session; a failure still switches, on the unchanged session.
      void client.api
        .call('switchTenant', { body: { tenantId: next } })
        .catch(() => undefined)
        .then(reload);
    },
    [client, reload, tenantStorage],
  );

  if (unreachable)
    return (
      <AppliancePanel
        title={translate('appliance.title')}
        hint={translate('appliance.unreachable')}
      >
        <Button title={translate('appliance.retry')} onPress={() => void load()} />
      </AppliancePanel>
    );
  if (session === undefined)
    return (
      <AppliancePanel title={translate('appliance.title')} hint={translate('appliance.loading')} />
    );
  const adminContext: AdminContext | null = session
    ? {
        api: client.api,
        session,
        tenantId: tenant?.id ?? null,
        t: (key) => translate(`appliance.admin.${key}`),
        translate,
        onSessionExpired: reload,
        refreshSession: load,
        openSection: setAdmin,
        navigate: (url) => browserLocation()?.assign(url),
      }
    : null;

  if (session === null)
    return (
      <LoginScreen
        client={client}
        setupRequired={setupRequired}
        translate={translate}
        onSignedIn={() => void load()}
      />
    );
  const adminScreen =
    admin && adminContext ? (
      <ApplianceAdminScreen
        context={adminContext}
        section={admin}
        origin={browserLocation()?.origin ?? ''}
        onSection={setAdmin}
        onClose={() => setAdmin(null)}
      />
    ) : null;
  if (!tenant) {
    if (adminScreen) return adminScreen;
    const applianceAdmin = session.identity.applianceAdmin;
    return (
      <AppliancePanel
        title={translate('appliance.noTenantTitle')}
        hint={translate(applianceAdmin ? 'appliance.noTenantAdmin' : 'appliance.noTenantUser')}
      >
        {applianceAdmin ? (
          <TenantForm
            client={client}
            translate={translate}
            onCreated={(id) => {
              tenantStorage.write(id);
              setTenantId(id);
              void load();
            }}
          />
        ) : null}
        {signOutFailed ? <Label tone="error">{translate('appliance.signOutFailed')}</Label> : null}
        <Button
          variant="ghost"
          title={translate('appliance.admin.open')}
          onPress={() => setAdmin('account')}
        />
        <Button variant="ghost" title={translate('appliance.signOut')} onPress={signOut} />
      </AppliancePanel>
    );
  }
  return (
    <TenantWorkbench
      key={tenant.id}
      client={client}
      connect={connect}
      session={session}
      tenantId={tenant.id}
      translate={translate}
      signOutFailed={signOutFailed}
      signOut={signOut}
      switchTenant={switchTenant}
      onSignedOut={reload}
      admin={admin}
      adminScreen={adminScreen}
      openAdmin={setAdmin}
    >
      {children}
    </TenantWorkbench>
  );
}

function TenantForm({
  client,
  translate,
  onCreated,
}: {
  client: ApplianceClient;
  translate: Translate;
  onCreated: (tenantId: string) => void;
}) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const slug = tenantSlug(name) || `tenant-${name.trim().length}`;
  const create = async () => {
    if (busy || !name.trim()) return;
    setBusy(true);
    setFailed(false);
    const tenant = await client.createTenant({ name: name.trim(), slug });
    setBusy(false);
    if (tenant) onCreated(tenant.id);
    else setFailed(true);
  };
  return (
    <View style={{ gap: 8 }}>
      <Field
        label={translate('appliance.tenantName')}
        value={name}
        onChangeText={setName}
        onSubmitEditing={() => void create()}
      />
      {failed ? <Label tone="error">{translate('appliance.createTenantFailed')}</Label> : null}
      <Button
        title={translate('appliance.createTenant')}
        disabled={!name.trim()}
        loading={busy}
        onPress={() => void create()}
      />
    </View>
  );
}

function TenantWorkbench({
  client,
  connect,
  session,
  tenantId,
  translate,
  signOutFailed,
  signOut,
  switchTenant,
  onSignedOut,
  admin,
  adminScreen,
  openAdmin,
  children,
}: {
  client: ApplianceClient;
  connect: ApplianceRootProps['connect'];
  session: ApplianceSession;
  tenantId: string;
  translate: Translate;
  signOutFailed: boolean;
  signOut: () => void;
  switchTenant: (tenantId: string) => void;
  onSignedOut: () => void;
  admin: AdminSection | null;
  adminScreen: ReactNode;
  openAdmin: (section: AdminSection | null) => void;
  children: ReactNode;
}) {
  const t = useTheme();
  const [state, setState] = useState<ApplianceConnectionState>('connecting');
  const [engine, setEngine] = useState<EngineAPI | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let connection: ApplianceConnection | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let closed = false;
    let connected = false;
    let delay = 1_000;
    const open = () => {
      connection = connect(tenantId, (next) => {
        if (closed) return;
        if (next === 'unauthenticated') return onSignedOut();
        setState(next);
        if (next === 'ready') {
          connected = true;
          delay = 1_000;
          // A new engine object makes the workbench reload its state from the worker.
          setEngine(connection!.engine);
        }
        if (next === 'lost') {
          connection?.close();
          retry = setTimeout(open, delay);
          delay = Math.min(delay * 2, 15_000);
          if (!connected) setState('lost');
        }
      });
    };
    open();
    return () => {
      closed = true;
      if (retry) clearTimeout(retry);
      connection?.close();
    };
  }, [attempt, connect, onSignedOut, tenantId]);

  const context = useMemo(
    () => ({
      tenants: session.tenants,
      tenantId,
      labels: {
        switchTenant: translate('appliance.switchTenant'),
        signOut: translate('appliance.signOut'),
      },
      sections: adminSections({
        applianceAdmin: session.identity.applianceAdmin,
        tenants: session.tenants,
      }).map((id) => ({
        id,
        label: `${translate('appliance.admin.open')}: ${translate(`appliance.admin.${id}`)}`,
      })),
      openAdmin,
      switchTenant,
      signOut,
    }),
    [openAdmin, session, signOut, switchTenant, tenantId, translate],
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={[styles.bar, { backgroundColor: t.surface, borderColor: t.border }]}>
        <ScrollView
          horizontal
          style={styles.tenants}
          contentContainerStyle={styles.tenantList}
          accessibilityLabel={translate('appliance.tenant')}
        >
          {session.tenants.map((item) => (
            <Chip
              key={item.id}
              label={item.name}
              active={item.id === tenantId}
              onPress={item.id === tenantId ? undefined : () => switchTenant(item.id)}
            />
          ))}
        </ScrollView>
        {session.identity.applianceAdmin ? (
          <Button
            small
            variant="ghost"
            title={translate(creating ? 'appliance.cancel' : 'appliance.newTenant')}
            onPress={() => setCreating((value) => !value)}
          />
        ) : null}
        {admin ? null : (
          <Button
            small
            variant="ghost"
            title={translate('appliance.admin.open')}
            onPress={() => openAdmin('account')}
          />
        )}
        <Button small variant="ghost" title={translate('appliance.signOut')} onPress={signOut} />
      </View>
      {creating ? (
        <View style={[styles.notice, { borderColor: t.border }]}>
          <TenantForm client={client} translate={translate} onCreated={switchTenant} />
        </View>
      ) : null}
      {signOutFailed || (engine && state !== 'ready') ? (
        <View style={[styles.notice, { borderColor: t.border }]} accessibilityRole="alert">
          <Label tone={signOutFailed ? 'error' : 'warn'}>
            {translate(signOutFailed ? 'appliance.signOutFailed' : 'appliance.reconnecting')}
          </Label>
        </View>
      ) : null}
      {adminScreen}
      {/* Stays mounted while administration is open, so no work in progress is lost. */}
      <View style={[styles.workbench, adminScreen ? styles.hidden : null]}>
        {engine ? (
          <ApplianceSessionContext.Provider value={context}>
            <EngineProvider engine={engine}>{children}</EngineProvider>
          </ApplianceSessionContext.Provider>
        ) : (
          <View style={styles.pending}>
            <Text style={{ color: t.textDim }}>
              {translate(state === 'lost' ? 'appliance.engineUnavailable' : 'appliance.connecting')}
            </Text>
            {state === 'lost' ? (
              <Button
                title={translate('appliance.retry')}
                onPress={() => setAttempt((value) => value + 1)}
              />
            ) : null}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderBottomWidth: 1,
  },
  tenants: { flexGrow: 1, flexShrink: 1, flexBasis: 240 },
  tenantList: { gap: 6, alignItems: 'center' },
  notice: { padding: 8, borderBottomWidth: 1 },
  workbench: { flex: 1, minHeight: 0 },
  hidden: { display: 'none' },
  pending: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 16 },
});
