import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PERMISSIONS } from '@mibbeacon/control-plane';

import { apiRoutes } from './routes';
import type { ApiRoute } from './router';
import { createApiFixture } from './test-fixture';

type Actor = 'root' | 'admin' | 'operator' | 'viewer' | 'outsider' | 'token';
/** The locked role matrix: the lowest roles that may call each group of routes. */
const APPLIANCE: Actor[] = ['root'];
const TENANT_ADMIN: Actor[] = ['root', 'admin'];
const OPERATOR: Actor[] = ['root', 'admin', 'operator'];
const VIEWER: Actor[] = ['root', 'admin', 'operator', 'viewer'];
const SIGNED_IN: Actor[] = ['root', 'admin', 'operator', 'viewer', 'outsider'];

const EXPECTED: Record<string, Actor[]> = {
  switchTenant: SIGNED_IN,
  getMySecurity: SIGNED_IN,
  changeMyPassword: SIGNED_IN,
  beginTotpEnrollment: SIGNED_IN,
  confirmTotpEnrollment: SIGNED_IN,
  disableTotp: SIGNED_IN,
  regenerateRecoveryCodes: SIGNED_IN,
  listMySessions: SIGNED_IN,
  revokeMyOtherSessions: SIGNED_IN,
  unlinkMyExternalIdentity: SIGNED_IN,
  linkMyExternalIdentity: SIGNED_IN,
};
for (const id of [
  'listUsers createUser getUser updateUser resetUserPassword resetUserTotp transferBreakGlass',
  'listUserExternalIdentities unlinkUserExternalIdentity',
  'listAllTenants createTenant updateTenant listSessions revokeSession listAudit getStatus getNetworkPolicy setNetworkPolicy',
  'listOidcProviders createOidcProvider updateOidcProvider testOidcProvider activateOidcProvider',
  'getApplianceDiagnostics listBackups createBackup verifyBackup',
].flatMap((line) => line.split(' ')))
  EXPECTED[id] = APPLIANCE;
for (const id of [
  'listMembers addMember updateMember removeMember listTenantAudit',
  'listServiceAccounts createServiceAccount rotateServiceAccount revokeServiceAccount',
].flatMap((line) => line.split(' ')))
  EXPECTED[id] = TENANT_ADMIN;
for (const id of [
  'createAgent updateAgent deleteAgent testAgent createAgentGroup updateAgentGroup deleteAgentGroup',
  'importMibs resolveModules startOperation cancelOperation startTrapReceiver stopTrapReceiver',
  'markTrapsRead deleteTraps createTrapRule updateTrapRule deleteTrapRule saveAutomationProfile',
  'deleteAutomationProfile retryAutomationRun cancelAutomationRun createPoll updatePoll deletePoll',
  'saveWatch deleteWatch startDiscovery cancelDiscovery startReachability cancelReachability',
  'createSnapshot deleteSnapshot',
  'sendNotification saveTrapUser deleteTrapUser saveTrapPreset deleteTrapPreset saveTrapFilter',
  'deleteTrapFilter unloadMibModule createMibWorkspace saveMibWorkspaceDraft activateMibWorkspace',
  'deleteMibWorkspace previewMibPackConsent installMibPack removeMibPack updateAutomationSettings',
  'createBookmark deleteBookmark saveChart deleteChart compareAgents inspectPorts startSwitchMap',
  'cancelSwitchMap startCiscoSnapshot cancelCiscoSnapshot saveMonitoringExport deleteMonitoringExport',
].flatMap((line) => line.split(' ')))
  EXPECTED[id] = OPERATOR;
for (const id of [
  'listAgents getAgent listAgentGroups listMibs searchMibs resolveOid translateOid',
  'listMibWorkspaces listMibPacks listOperations getOperation listTraps getTrapReceiver',
  'listTrapRules listAutomationProfiles listAutomationRuns listPolls listPollSamples listWatches',
  'listSnapshots getSnapshot listMonitoringExports readExportChunk disposeExport',
  'createPacketExport readPacketExport disposePacketExport getTenantDiagnostics',
  // View, query, and export are one capability in the matrix.
  'renderMonitoringExport',
  'listTrapPresets listTrapFilters listTrapUsers getMibModule getMibTree getMibNode getMibWorkspace',
  'previewMibWorkspace listMibSources getMibPackOperation getAutomationSettings listBookmarks',
  'listCharts listSwitchMaps getSwitchMap getSwitchMapOperation listCiscoSnapshots getCiscoSnapshot',
  'getCiscoSnapshotOperation',
].flatMap((line) => line.split(' ')))
  EXPECTED[id] = VIEWER;

const routes = apiRoutes({} as never).filter((route) => route.access !== 'public');

describe('API role matrix', () => {
  let f: Awaited<ReturnType<typeof createApiFixture>>;
  let headers: Record<Actor, Record<string, string>>;
  beforeAll(async () => {
    f = await createApiFixture();
    headers = {
      root: f.browser(f.users.root.id).headers,
      admin: f.browser(f.users.admin.id).headers,
      operator: f.browser(f.users.operator.id).headers,
      viewer: f.browser(f.users.viewer.id).headers,
      outsider: f.browser(f.users.outsider.id).headers,
      // The broadest automation token there is.
      token: (
        await f.serviceToken(f.acme.id, [
          PERMISSIONS.readTenantData,
          PERMISSIONS.manageAgents,
          PERMISSIONS.manageRules,
          PERMISSIONS.manageTenantSettings,
          PERMISSIONS.runActions,
        ])
      ).headers,
    };
  }, 60_000);
  afterAll(() => f.close());

  const call = (route: ApiRoute, extra: Record<string, string>) =>
    f.request(
      route.method,
      route.path
        .replace('{tenantId}', f.acme.id)
        .replace(/\{\w+\}/g, '00000000-0000-4000-8000-000000000000'),
      { headers: extra, ...(route.body ? { body: {} } : {}) },
    );

  it('classifies every route', () => {
    expect(routes.map((route) => route.operationId).sort()).toEqual(Object.keys(EXPECTED).sort());
  });

  it.each(routes.map((route) => [route.operationId, route] as const))(
    '%s enforces its roles',
    async (operationId, route) => {
      expect((await call(route, {})).status).toBe(401);
      const tenantScoped = route.path.includes('{tenantId}');
      const allowed = new Set<Actor>(EXPECTED[operationId]);
      // Tokens reach tenant resources within their scopes, never people or the appliance.
      if (tenantScoped && (EXPECTED[operationId] === OPERATOR || EXPECTED[operationId] === VIEWER))
        allowed.add('token');
      for (const actor of ['admin', 'operator', 'viewer', 'outsider', 'token', 'root'] as const) {
        const response = await call(route, headers[actor]);
        const code = response.body?.error?.code;
        if (allowed.has(actor)) {
          expect([actor, response.status, code]).not.toContain('forbidden');
          expect([actor, code]).not.toContain('csrf_required');
          expect([actor, response.status]).not.toContain(401);
        } else {
          // A foreign tenant looks like a missing one.
          const hidden = tenantScoped && actor === 'outsider';
          expect([actor, response.status]).toEqual([actor, hidden ? 404 : 403]);
        }
      }
    },
  );

  it.each(
    routes.filter((route) => route.method !== 'GET').map((route) => [route.operationId, route]),
  )('%s refuses a cookie request without CSRF proof', async (_id, route) => {
    const cookie = headers.root.cookie!;
    for (const extra of [
      { cookie },
      { cookie, origin: 'https://appliance.test', 'x-csrf-token': 'forged' },
      { ...headers.root, origin: 'https://evil.test' },
    ] as Record<string, string>[]) {
      const response = await call(route as ApiRoute, extra);
      expect([response.status, response.body?.error?.code]).toEqual([403, 'csrf_required']);
    }
  });
});
