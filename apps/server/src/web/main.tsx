import { AppRegistry } from 'react-native';
import {
  ApplianceRoot,
  AppRoot,
  createApplianceClient,
  type ApplianceConnectionState,
} from '@mibbeacon/app';
import { makeEngineSocket } from './ws-engine-proxy';

const TENANT_KEY = 'mibbeacon:server-tenant';
const client = createApplianceClient({
  fetch: (input, init) => window.fetch(input, init),
  cookie: () => document.cookie,
});

function connect(tenantId: string, onState: (state: ApplianceConnectionState) => void) {
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
  return makeEngineSocket({
    url: `${scheme}://${location.host}/api/v1/tenants/${tenantId}/engine/socket`,
    csrfToken: document.cookie.match(/(?:^|;\s*)mib_csrf=([^;]+)/)?.[1] ?? '',
    onState,
    isSignedIn: async () => (await client.session()) !== null,
  });
}

const tenantStorage = {
  read: () => window.sessionStorage.getItem(TENANT_KEY),
  write: (tenantId: string | null) => {
    if (tenantId) window.sessionStorage.setItem(TENANT_KEY, tenantId);
    else window.sessionStorage.removeItem(TENANT_KEY);
  },
};
const reload = () => window.location.reload();

function Root() {
  return (
    <ApplianceRoot
      client={client}
      connect={connect}
      tenantStorage={tenantStorage}
      reload={reload}
    >
      <AppRoot />
    </ApplianceRoot>
  );
}

AppRegistry.registerComponent('MibBeacon', () => Root);
const root = document.getElementById('root');
if (!root) throw new Error('Missing application root.');

const bootScreen = root.querySelector<HTMLElement>('.boot-screen');
const appRoot = document.createElement('div');
appRoot.id = 'app-root';
root.append(appRoot);

AppRegistry.runApplication('MibBeacon', {
  rootTag: appRoot,
});

window.requestAnimationFrame(() => {
  bootScreen?.setAttribute('aria-hidden', 'true');
  bootScreen?.classList.add('boot-screen--exit');
  window.setTimeout(() => bootScreen?.remove(), 120);
});
