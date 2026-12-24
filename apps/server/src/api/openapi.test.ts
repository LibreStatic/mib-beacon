import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PERMISSIONS } from '@mibbeacon/control-plane';

import { createApplianceApi } from '../../../../packages/appliance-client/src';
import { renderClient, renderOpenApi } from '../../../../dev/generate-appliance-client.mjs';
import { buildOpenApiDocument } from './openapi';
import { apiRoutes } from './routes';
import { createApiFixture } from './test-fixture';

const client = path.resolve(import.meta.dirname, '../../../../packages/appliance-client');

describe('appliance API contract', () => {
  it('publishes every route and the committed client matches it', async () => {
    const document = buildOpenApiDocument();
    for (const route of apiRoutes({} as never))
      expect(document.paths[route.path]).toHaveProperty(
        [route.method.toLowerCase(), 'operationId'],
        route.operationId,
      );
    // Regenerate with: node --import tsx dev/generate-appliance-client.mjs
    expect(await readFile(path.join(client, 'openapi.json'), 'utf8')).toBe(renderOpenApi(document));
    expect(await readFile(path.join(client, 'src/generated.ts'), 'utf8')).toBe(
      renderClient(document),
    );
  });

  it('drives the server end to end with a bearer token', async () => {
    const f = await createApiFixture();
    try {
      const account = await f.serviceToken(f.acme.id, [
        PERMISSIONS.readTenantData,
        PERMISSIONS.manageAgents,
      ]);
      const api = createApplianceApi({
        fetch,
        baseUrl: f.url,
        auth: { kind: 'bearer', token: account.token },
      });
      await api.checkCompatibility();
      const params = { tenantId: f.acme.id };
      for (const name of ['a', 'b'])
        await api.call('createAgent', { params, body: { profile: { name } } });
      const agents = [];
      for await (const agent of api.pages('listAgents', { params, query: { limit: 1 } }))
        agents.push(agent as { id: string; revision: string });
      expect(agents).toHaveLength(2);
      await expect(
        api.call('updateAgent', {
          params: { ...params, id: agents[0]!.id },
          body: { profile: {} },
          ifMatch: 'stale',
        }),
      ).rejects.toMatchObject({ status: 409, code: 'revision_conflict', uncertain: false });
      await expect(
        api.call('listAgents', { params: { tenantId: f.globex.id } }),
      ).rejects.toMatchObject({
        status: 404,
      });
    } finally {
      f.close();
    }
  });
});
