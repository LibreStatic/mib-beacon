/**
 * Curated tenant resources. Every route names the engine method it runs; clients can never
 * choose one. Permissions come from the same classification as the UI socket.
 */
import { createHash } from 'node:crypto';
import { PERMISSIONS, type ControlPlaneStore, type Permission } from '@mibbeacon/control-plane';

import {
  collectApplianceDiagnostics,
  collectTenantDiagnostics,
} from '../diagnostics/appliance-collector';
import { requiredPermissions } from '../events/engine-methods';
import type { TenantEngineGateway } from './engine-gateway';
import { MAX_OPERATION_RESULTS, type OperationRecord, type OperationRegistry } from './operations';
import {
  ApiError,
  DEFAULT_PAGE_LIMIT,
  decodeCursor,
  encodeCursor,
  paginate,
  type ApiContext,
  type ApiRoute,
} from './router';
import { count, flag, freeform, list, object, oneOf, text, type Schema } from './schema';
import { page } from './responses';

export interface EngineRouteDependencies {
  readonly store: ControlPlaneStore;
  readonly gateway: TenantEngineGateway;
  readonly operations: OperationRegistry;
}

const MAX_CHUNK = 256 * 1024;
const IMPORT_BODY_LIMIT = 16 * 1024 * 1024;
const paging: Record<string, Schema> = {
  limit: count(1, 200),
  cursor: text(512),
};
const chunk: Record<string, Schema> = { offset: count(0), limit: count(1, MAX_CHUNK) };
const ids = object({ ids: list(text(128), 1_000, 1) });
const resource: Schema = freeform;
const none = object({});

type Item = Record<string, unknown>;

export function engineRoutes(deps: EngineRouteDependencies): ApiRoute[] {
  const { gateway } = deps;
  const locks = new Map<string, Promise<unknown>>();

  const permissionOf = (method: string): Permission => {
    const required = requiredPermissions(method, []);
    if (!required) throw new Error(`Engine method ${method} is not classified.`);
    return required[0]!;
  };

  /** Runs one named engine method after checking what its arguments additionally need. */
  const run = (context: ApiContext, method: string, args: readonly unknown[]) => {
    const required = requiredPermissions(method, args);
    if (!required) throw new ApiError(403, 'forbidden', 'This action is not available remotely.');
    for (const permission of required) context.require(permission);
    return gateway.call(context.params.tenantId!, method, args, {
      sideEffect: permissionOf(method) !== PERMISSIONS.readTenantData,
    });
  };

  const revisionOf = (item: unknown) =>
    createHash('sha256').update(JSON.stringify(item)).digest('hex').slice(0, 24);
  const revised = <T extends Item>(item: T) => ({ ...item, revision: revisionOf(item) });

  interface Route {
    path: string;
    operationId: string;
    summary: string;
    tag: string;
    method: string;
  }
  const route = (
    verb: ApiRoute['method'],
    spec: Route,
    handler: ApiRoute['handler'],
    extra: Partial<ApiRoute> = {},
  ): ApiRoute => ({
    method: verb,
    path: `/api/v1/tenants/{tenantId}${spec.path}`,
    operationId: spec.operationId,
    summary: spec.summary,
    tag: spec.tag,
    access: permissionOf(spec.method),
    handler,
    ...extra,
  });

  /** A paginated list of an engine collection. */
  const collection = (spec: Route, keyOf: (item: Item) => string = (item) => String(item.id)) =>
    route(
      'GET',
      spec,
      async (context) => {
        const items = (await run(context, spec.method, [])) as Item[];
        const result = paginate(items, context.query, keyOf);
        return { body: { ...result, items: result.items.map(revised) } };
      },
      { query: paging, response: page(resource) },
    );

  /** A create or other side effect, replay-protected. */
  const action = (
    spec: Route,
    body: Schema,
    args: (context: ApiContext) => readonly unknown[],
    extra: Partial<ApiRoute> = {},
  ) =>
    route(
      'POST',
      spec,
      async (context) => {
        const value = await run(context, spec.method, args(context));
        const id = (value as { id?: unknown } | undefined)?.id;
        return {
          body: value === undefined ? undefined : value,
          status: value === undefined ? 204 : extra.status,
          ...(typeof id === 'string' ? { target: { type: spec.tag, id } } : {}),
        };
      },
      { body, idempotency: 'required', response: resource, ...extra },
    );

  /** A change to one listed item, guarded by the revision the caller last saw. */
  const guarded = (
    verb: 'PATCH' | 'DELETE',
    spec: Route,
    listMethod: string,
    args: (context: ApiContext, current: Item) => readonly unknown[],
    body?: Schema,
    keyOf: (item: Item) => string = (item) => String(item.id),
  ) =>
    route(
      verb,
      spec,
      async (context) => {
        const id = context.params.id!;
        const key = `${context.params.tenantId}|${listMethod}|${id}`;
        // Serialized so two writers cannot both pass the revision check.
        const previous = locks.get(key) ?? Promise.resolve();
        const next = previous
          .catch(() => undefined)
          .then(async () => {
            const items = (await run(context, listMethod, [])) as Item[];
            const current = items.find((item) => keyOf(item) === id);
            if (!current) throw new ApiError(404, 'not_found', 'The resource does not exist.');
            if (context.ifMatch !== revisionOf(current))
              throw new ApiError(
                409,
                'revision_conflict',
                'The resource changed; review it and retry.',
                { current: revised(current) },
              );
            const value = await run(context, spec.method, args(context, current));
            const target = { type: spec.tag, id };
            if (verb === 'DELETE' || value === undefined) return { status: 204, target };
            return {
              body: revised(value as Item),
              revision: revisionOf(value),
              target,
            };
          });
        locks.set(key, next);
        try {
          return await next;
        } finally {
          if (locks.get(key) === next) locks.delete(key);
        }
      },
      { ifMatch: true, ...(body ? { body, response: resource } : { status: 204 }) },
    );

  const read = (
    spec: Route,
    args: (context: ApiContext) => readonly unknown[],
    query?: Record<string, Schema>,
  ) =>
    route(
      'GET',
      spec,
      async (context) => {
        const value = await run(context, spec.method, args(context));
        if (value === null) throw new ApiError(404, 'not_found', 'The resource does not exist.');
        return { body: value };
      },
      { query, response: resource },
    );

  const required = (context: ApiContext, name: string) => {
    const value = context.query.get(name);
    if (!value) throw new ApiError(400, 'invalid_request', `query.${name}: is required`);
    return value;
  };
  const chunkArgs = (context: ApiContext) => [
    context.params.id,
    Number(context.query.get('offset') ?? 0),
    Number(context.query.get('limit') ?? MAX_CHUNK),
  ];
  const dispose = (spec: Route) =>
    route(
      'DELETE',
      spec,
      async (context) => {
        await run(context, spec.method, [context.params.id]);
        return { status: 204 };
      },
      { status: 204 },
    );

  const spec = (
    tag: string,
    operationId: string,
    path: string,
    method: string,
    summary: string,
  ): Route => ({ tag, operationId, path, method, summary });

  const byName = (item: Item) => String(item.name);
  const publicOperation = (record: OperationRecord, tenantId: string) => ({
    id: record.id,
    kind: record.kind,
    agentId: record.agentId,
    state: record.state,
    revision: record.revision,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    resultCount: record.resultCount,
    truncated: record.truncated,
    error: record.error,
    statusUrl: `/api/v1/tenants/${tenantId}/operations/${record.id}`,
    eventsUrl: `/api/v1/events?tenantId=${tenantId}`,
  });
  /** Trap communities are credentials and raw PDUs repeat them. */
  const redactTrap = ({ community: _community, rawPduHex: _raw, ...trap }: Item) => trap;

  const operationBody = object({
    type: oneOf('get', 'getNext', 'getBulk', 'set', 'walk', 'table-fetch'),
    agentId: text(128),
    'oids?': list(text(512), 200, 1),
    'baseOid?': text(512),
    'columnOids?': list(text(512), 100),
    'nonRepeaters?': count(0, 100),
    'maxRepetitions?': count(1, 1_000),
    'maxVarbinds?': count(1, MAX_OPERATION_RESULTS),
    'varbinds?': list(
      object({
        oid: text(512),
        type: text(32),
        value: text(65_535, 0),
        'encoding?': oneOf('text', 'hex'),
      }),
      200,
      1,
    ),
  });

  return [
    // ---- Agents and groups ----------------------------------------------------------
    collection(spec('agents', 'listAgents', '/agents', 'agents.list', 'Saved SNMP agents.')),
    action(
      spec('agents', 'createAgent', '/agents', 'agents.create', 'Save an agent.'),
      object({ profile: freeform, 'v3?': freeform, 'secrets?': freeform }),
      (context) => [context.body],
      { status: 201 },
    ),
    read(spec('agents', 'getAgent', '/agents/{id}', 'agents.get', 'One agent.'), (context) => [
      context.params.id,
    ]),
    guarded(
      'PATCH',
      spec('agents', 'updateAgent', '/agents/{id}', 'agents.update', 'Change an agent.'),
      'agents.list',
      (context) => [context.params.id, context.body],
      object({
        'profile?': freeform,
        'v3?': freeform,
        'secrets?': freeform,
        'clearSecrets?': list(text(32), 3),
      }),
    ),
    guarded(
      'DELETE',
      spec('agents', 'deleteAgent', '/agents/{id}', 'agents.delete', 'Delete an agent.'),
      'agents.list',
      (context) => [context.params.id],
    ),
    action(
      spec('agents', 'testAgent', '/agents/{id}/test', 'agents.test', 'Query the agent once.'),
      none,
      (context) => [context.params.id],
    ),
    collection(
      spec(
        'agent-groups',
        'listAgentGroups',
        '/agent-groups',
        'agents.groups.list',
        'Agent groups.',
      ),
    ),
    action(
      spec(
        'agent-groups',
        'createAgentGroup',
        '/agent-groups',
        'agents.groups.create',
        'Create a group.',
      ),
      object({ name: text(160), agentIds: list(text(128), 1_000) }),
      (context) => [context.body],
      { status: 201 },
    ),
    guarded(
      'PATCH',
      spec(
        'agent-groups',
        'updateAgentGroup',
        '/agent-groups/{id}',
        'agents.groups.update',
        'Change a group.',
      ),
      'agents.groups.list',
      (context) => [context.params.id, context.body],
      object({ 'name?': text(160), 'agentIds?': list(text(128), 1_000) }),
    ),
    guarded(
      'DELETE',
      spec(
        'agent-groups',
        'deleteAgentGroup',
        '/agent-groups/{id}',
        'agents.groups.delete',
        'Delete a group.',
      ),
      'agents.groups.list',
      (context) => [context.params.id],
    ),

    // ---- MIBs -----------------------------------------------------------------------
    collection(spec('mibs', 'listMibs', '/mibs', 'mibs.list', 'Loaded MIB catalog.'), byName),
    read(
      spec('mibs', 'searchMibs', '/mibs/search', 'mibs.search', 'Search objects.'),
      (context) => [required(context, 'q'), Number(context.query.get('limit') ?? 50)],
      { q: text(256), limit: count(1, 200) },
    ),
    read(
      spec('mibs', 'resolveOid', '/mibs/resolve', 'mibs.resolve', 'Name an OID.'),
      (context) => [required(context, 'oid')],
      { oid: text(512) },
    ),
    read(
      spec('mibs', 'translateOid', '/mibs/translate', 'mibs.translate', 'Translate a name or OID.'),
      (context) => [required(context, 'name')],
      { name: text(512) },
    ),
    collection(
      spec(
        'mibs',
        'listMibWorkspaces',
        '/mib-workspaces',
        'mibs.workspace.list',
        'MIB workspaces.',
      ),
    ),
    collection(
      spec('mibs', 'listMibPacks', '/mib-packs', 'resolver.packs.list', 'Installed vendor packs.'),
      (item) => String(item.id ?? item.name),
    ),
    action(
      spec('mibs', 'importMibs', '/mibs/imports', 'mibs.importTexts', 'Import MIB sources.'),
      object({ files: list(object({ name: text(256), text: text(8 * 1024 * 1024, 0) }), 200, 1) }),
      (context) => [context.body.files],
      { bodyLimitBytes: IMPORT_BODY_LIMIT },
    ),
    action(
      spec(
        'mibs',
        'resolveModules',
        '/mibs/resolutions',
        'resolver.resolveModules',
        'Fetch missing modules.',
      ),
      object({ modules: list(text(256), 100, 1) }),
      (context) => [context.body.modules],
    ),

    // ---- SNMP operations ------------------------------------------------------------
    {
      method: 'POST',
      path: '/api/v1/tenants/{tenantId}/operations',
      operationId: 'startOperation',
      summary: 'Start a GET, SET, or walk against a saved agent.',
      tag: 'operations',
      access: PERMISSIONS.runActions,
      body: operationBody,
      response: resource,
      status: 202,
      idempotency: 'required',
      handler: async (context) => {
        const tenantId = context.params.tenantId!;
        const { type, ...rest } = context.body as { type: string; agentId: string };
        const fields = rest as { oids?: unknown; baseOid?: unknown; varbinds?: unknown };
        const needed =
          type === 'walk' || type === 'table-fetch'
            ? 'baseOid'
            : type === 'set'
              ? 'varbinds'
              : 'oids';
        if (fields[needed] === undefined)
          throw new ApiError(400, 'invalid_request', `body.${needed}: is required`);
        const record = await deps.operations.start(tenantId, { ...rest, kind: type });
        const body = publicOperation(record, tenantId);
        return {
          body,
          location: body.statusUrl,
          revision: record.revision,
          target: { type: 'operation', id: record.id },
        };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/tenants/{tenantId}/operations',
      operationId: 'listOperations',
      summary: 'Operations started through the API since the server started.',
      tag: 'operations',
      access: PERMISSIONS.readTenantData,
      query: paging,
      response: page(resource),
      handler: (context) => {
        const tenantId = context.params.tenantId!;
        return {
          body: paginate(
            deps.operations.list(tenantId).map((item) => publicOperation(item, tenantId)),
            context.query,
            (item) => item.id,
          ),
        };
      },
    },
    {
      method: 'GET',
      path: '/api/v1/tenants/{tenantId}/operations/{id}',
      operationId: 'getOperation',
      summary: 'State and a page of results.',
      tag: 'operations',
      access: PERMISSIONS.readTenantData,
      query: paging,
      response: resource,
      handler: (context) => {
        const tenantId = context.params.tenantId!;
        const record = deps.operations.get(tenantId, context.params.id!);
        const limit = Number(context.query.get('limit') ?? DEFAULT_PAGE_LIMIT);
        const offset = Number(decodeCursor(context.query.get('cursor')) ?? 0);
        const results = record.results.slice(offset, offset + limit);
        const nextCursor =
          offset + results.length < record.results.length
            ? encodeCursor(String(offset + results.length))
            : null;
        return {
          body: { ...publicOperation(record, tenantId), results, nextCursor },
          revision: record.revision,
        };
      },
    },
    {
      method: 'POST',
      path: '/api/v1/tenants/{tenantId}/operations/{id}/cancel',
      operationId: 'cancelOperation',
      summary: 'Cancel; a dispatched write is reported as uncertain.',
      tag: 'operations',
      access: PERMISSIONS.runActions,
      body: none,
      response: resource,
      handler: async (context) => {
        const tenantId = context.params.tenantId!;
        const record = await deps.operations.cancel(tenantId, context.params.id!);
        return {
          body: publicOperation(record, tenantId),
          revision: record.revision,
          target: { type: 'operation', id: record.id },
        };
      },
    },

    // ---- Traps, rules, and automation -----------------------------------------------
    route(
      'GET',
      spec('traps', 'listTraps', '/traps', 'traps.query', 'Received notifications, newest first.'),
      async (context) => {
        const limit = Number(context.query.get('limit') ?? DEFAULT_PAGE_LIMIT);
        const offset = Number(decodeCursor(context.query.get('cursor')) ?? 0);
        const filter = Object.fromEntries(
          ['source', 'trap', 'search', 'severity'].flatMap((name) =>
            context.query.has(name) ? [[name, context.query.get(name)]] : [],
          ),
        );
        const items = (await run(context, 'traps.query', [
          { ...filter, limit: limit + 1, offset },
        ])) as Item[];
        return {
          body: {
            items: items.slice(0, limit).map(redactTrap),
            nextCursor: items.length > limit ? encodeCursor(String(offset + limit)) : null,
          },
        };
      },
      {
        query: {
          ...paging,
          source: text(256),
          trap: text(512),
          search: text(256),
          severity: oneOf('info', 'warning', 'critical'),
        },
        response: page(resource),
      },
    ),
    read(
      spec('traps', 'getTrapReceiver', '/trap-receiver', 'traps.status', 'Receiver status.'),
      () => [],
    ),
    action(
      spec(
        'traps',
        'startTrapReceiver',
        '/trap-receiver',
        'traps.startReceiver',
        'Start listening.',
      ),
      object({
        'port?': count(1, 65_535),
        'transport?': oneOf('udp4', 'udp6', 'dual'),
        'communities?': list(text(256), 50),
        'ringCap?': count(1, 1_000_000),
      }),
      (context) => [context.body],
    ),
    route(
      'DELETE',
      spec('traps', 'stopTrapReceiver', '/trap-receiver', 'traps.stopReceiver', 'Stop listening.'),
      async (context) => {
        await run(context, 'traps.stopReceiver', []);
        return { status: 204 };
      },
      { status: 204 },
    ),
    action(
      spec('traps', 'markTrapsRead', '/traps/mark-read', 'traps.markRead', 'Mark notifications.'),
      object({ ids: list(text(128), 1_000, 1), 'read?': flag }),
      (context) => [context.body.ids, context.body.read ?? true],
      { idempotency: 'optional' },
    ),
    action(
      spec('traps', 'deleteTraps', '/traps/delete', 'traps.delete', 'Delete notifications.'),
      ids,
      (context) => [context.body.ids],
    ),
    collection(
      spec('trap-rules', 'listTrapRules', '/trap-rules', 'traps.rules.list', 'Trap rules.'),
    ),
    action(
      spec('trap-rules', 'createTrapRule', '/trap-rules', 'traps.rules.create', 'Create a rule.'),
      freeform,
      (context) => [context.body],
      { status: 201 },
    ),
    guarded(
      'PATCH',
      spec(
        'trap-rules',
        'updateTrapRule',
        '/trap-rules/{id}',
        'traps.rules.update',
        'Change a rule.',
      ),
      'traps.rules.list',
      (context) => [context.params.id, context.body],
      freeform,
    ),
    guarded(
      'DELETE',
      spec(
        'trap-rules',
        'deleteTrapRule',
        '/trap-rules/{id}',
        'traps.rules.remove',
        'Delete a rule.',
      ),
      'traps.rules.list',
      (context) => [context.params.id],
    ),
    collection(
      spec(
        'automation',
        'listAutomationProfiles',
        '/automation/profiles',
        'automation.profiles.list',
        'Profiles.',
      ),
    ),
    action(
      spec(
        'automation',
        'saveAutomationProfile',
        '/automation/profiles',
        'automation.profiles.save',
        'Save a profile.',
      ),
      freeform,
      (context) => [context.body],
    ),
    guarded(
      'DELETE',
      spec(
        'automation',
        'deleteAutomationProfile',
        '/automation/profiles/{id}',
        'automation.profiles.remove',
        'Delete a profile.',
      ),
      'automation.profiles.list',
      (context) => [context.params.id],
    ),
    collection(
      spec('automation', 'listAutomationRuns', '/automation/runs', 'automation.runs.list', 'Runs.'),
    ),
    action(
      spec(
        'automation',
        'retryAutomationRun',
        '/automation/runs/{id}/retry',
        'automation.runs.retry',
        'Retry a run.',
      ),
      none,
      (context) => [context.params.id],
    ),
    action(
      spec(
        'automation',
        'cancelAutomationRun',
        '/automation/runs/{id}/cancel',
        'automation.runs.cancel',
        'Cancel a run.',
      ),
      none,
      (context) => [context.params.id],
    ),

    // ---- Tools and snapshots --------------------------------------------------------
    collection(spec('tools', 'listPolls', '/tools/polls', 'tools.polls.list', 'Poll series.')),
    action(
      spec('tools', 'createPoll', '/tools/polls', 'tools.polls.create', 'Create a series.'),
      freeform,
      (context) => [context.body],
      { status: 201 },
    ),
    guarded(
      'PATCH',
      spec('tools', 'updatePoll', '/tools/polls/{id}', 'tools.polls.update', 'Change a series.'),
      'tools.polls.list',
      (context) => [context.params.id, context.body],
      freeform,
    ),
    guarded(
      'DELETE',
      spec('tools', 'deletePoll', '/tools/polls/{id}', 'tools.polls.remove', 'Delete a series.'),
      'tools.polls.list',
      (context) => [context.params.id],
    ),
    read(
      spec(
        'tools',
        'listPollSamples',
        '/tools/polls/{id}/samples',
        'tools.polls.samples',
        'Latest samples.',
      ),
      (context) => [context.params.id, Number(context.query.get('limit') ?? 200)],
      { limit: count(1, 1_000) },
    ),
    collection(spec('tools', 'listWatches', '/tools/watches', 'tools.watches.list', 'Watches.')),
    action(
      spec(
        'tools',
        'saveWatch',
        '/tools/watches',
        'tools.watches.save',
        'Create or replace a watch.',
      ),
      freeform,
      (context) => [context.body],
    ),
    guarded(
      'DELETE',
      spec(
        'tools',
        'deleteWatch',
        '/tools/watches/{id}',
        'tools.watches.remove',
        'Delete a watch.',
      ),
      'tools.watches.list',
      (context) => [context.params.id],
    ),
    action(
      spec('tools', 'startDiscovery', '/tools/discovery', 'tools.discovery.start', 'Scan a range.'),
      freeform,
      (context) => [context.body],
      { status: 202 },
    ),
    action(
      spec(
        'tools',
        'cancelDiscovery',
        '/tools/discovery/{id}/cancel',
        'tools.discovery.cancel',
        'Cancel a scan.',
      ),
      none,
      (context) => [context.params.id],
    ),
    action(
      spec(
        'tools',
        'startReachability',
        '/tools/reachability',
        'tools.reachability.start',
        'Check reachability.',
      ),
      freeform,
      (context) => [context.body],
      { status: 202 },
    ),
    action(
      spec(
        'tools',
        'cancelReachability',
        '/tools/reachability/{id}/cancel',
        'tools.reachability.cancel',
        'Cancel a check.',
      ),
      none,
      (context) => [context.params.id],
    ),
    collection(
      spec('snapshots', 'listSnapshots', '/snapshots', 'ops.snapshots.list', 'Walk snapshots.'),
    ),
    action(
      spec('snapshots', 'createSnapshot', '/snapshots', 'ops.snapshots.create', 'Save a snapshot.'),
      freeform,
      (context) => [context.body],
      { status: 201, bodyLimitBytes: IMPORT_BODY_LIMIT },
    ),
    read(
      spec('snapshots', 'getSnapshot', '/snapshots/{id}', 'ops.snapshots.get', 'One snapshot.'),
      (context) => [context.params.id],
    ),
    guarded(
      'DELETE',
      spec(
        'snapshots',
        'deleteSnapshot',
        '/snapshots/{id}',
        'ops.snapshots.delete',
        'Delete a snapshot.',
      ),
      'ops.snapshots.list',
      (context) => [context.params.id],
    ),

    // ---- Exports --------------------------------------------------------------------
    collection(
      spec(
        'exports',
        'listMonitoringExports',
        '/exports/monitoring',
        'exports.monitoring.list',
        'Export definitions.',
      ),
    ),
    action(
      spec(
        'exports',
        'renderMonitoringExport',
        '/exports/monitoring/{id}/render',
        'exports.monitoring.render',
        'Build an artifact.',
      ),
      object({ revision: count(), acknowledgeWarnings: flag }),
      (context) => [{ ...context.body, id: context.params.id }],
    ),
    read(
      spec(
        'exports',
        'readExportChunk',
        '/exports/artifacts/{id}',
        'exports.monitoring.readChunk',
        'Read an artifact.',
      ),
      chunkArgs,
      chunk,
    ),
    dispose(
      spec(
        'exports',
        'disposeExport',
        '/exports/artifacts/{id}',
        'exports.monitoring.dispose',
        'Discard an artifact.',
      ),
    ),
    action(
      spec(
        'exports',
        'createPacketExport',
        '/exports/packets',
        'packets.export.create',
        'Export captured packets.',
      ),
      none,
      () => [],
    ),
    read(
      spec(
        'exports',
        'readPacketExport',
        '/exports/packets/{id}',
        'packets.export.readChunk',
        'Read a packet export.',
      ),
      chunkArgs,
      chunk,
    ),
    dispose(
      spec(
        'exports',
        'disposePacketExport',
        '/exports/packets/{id}',
        'packets.export.dispose',
        'Discard a packet export.',
      ),
    ),

    // ---- Diagnostics ----------------------------------------------------------------
    {
      method: 'GET',
      path: '/api/v1/diagnostics',
      operationId: 'getApplianceDiagnostics',
      summary: 'Cross-tenant counts for appliance administrators.',
      tag: 'diagnostics',
      access: PERMISSIONS.manageApplianceSettings,
      response: resource,
      handler: () => ({ body: collectApplianceDiagnostics(deps.store) }),
    },
    {
      method: 'GET',
      path: '/api/v1/tenants/{tenantId}/diagnostics',
      operationId: 'getTenantDiagnostics',
      summary: 'Counts of one tenant.',
      tag: 'diagnostics',
      access: PERMISSIONS.readTenantData,
      response: resource,
      handler: (context) => ({
        body: collectTenantDiagnostics(deps.store, context.params.tenantId!),
      }),
    },
  ];
}
