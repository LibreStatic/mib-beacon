/** OpenAPI 3.1 document built from the route table, so it cannot drift from the server. */
import { CONTROL_PLANE_OPENAPI_DOCUMENT } from '../control-plane-openapi';
import { apiRoutes } from './routes';
import type { ApiRoute } from './router';
import type { Schema } from './schema';

export function buildOpenApiDocument(routes: readonly ApiRoute[] = apiRoutes({} as never)) {
  const paths: Record<string, Record<string, unknown>> = structuredClone(
    CONTROL_PLANE_OPENAPI_DOCUMENT.paths,
  ) as never;
  for (const route of routes) {
    const parameters = [
      ...[...route.path.matchAll(/\{(\w+)\}/g)].map((match) => ({
        name: match[1]!,
        in: 'path',
        required: true,
        schema: { type: 'string' },
      })),
      ...Object.entries(route.query ?? {}).map(([name, schema]) => ({
        name,
        in: 'query',
        required: false,
        schema: published(schema),
      })),
      ...(route.ifMatch
        ? [{ name: 'If-Match', in: 'header', required: true, schema: { type: 'string' } }]
        : []),
      ...(route.idempotency
        ? [
            {
              name: 'Idempotency-Key',
              in: 'header',
              required: route.idempotency === 'required',
              schema: { type: 'string' },
            },
          ]
        : []),
    ];
    const status = route.status ?? 200;
    const content = (schema: Schema) => ({
      content: { 'application/json': { schema: published(schema) } },
    });
    const entry = (paths[route.path] ??= {});
    delete entry.parameters;
    entry[route.method.toLowerCase()] = {
      operationId: route.operationId,
      summary: route.summary,
      tags: [route.tag],
      'x-permission': route.access,
      ...(route.access === 'public' ? { security: [] } : {}),
      ...(route.access === 'session' ? { security: [{ sessionCookie: [] }] } : {}),
      ...(parameters.length ? { parameters } : {}),
      ...(route.body ? { requestBody: { required: true, ...content(route.body) } } : {}),
      responses: {
        [status]: {
          description: route.summary,
          ...(route.response && status !== 204 ? content(route.response) : {}),
        },
        default: {
          description: 'Error envelope.',
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/Error' } },
          },
        },
      },
    };
  }
  return {
    ...CONTROL_PLANE_OPENAPI_DOCUMENT,
    paths,
    components: {
      ...CONTROL_PLANE_OPENAPI_DOCUMENT.components,
      schemas: {
        ...CONTROL_PLANE_OPENAPI_DOCUMENT.components.schemas,
        Error: {
          type: 'object',
          required: ['error'],
          properties: {
            error: {
              type: 'object',
              required: ['code', 'message', 'requestId'],
              properties: {
                code: { type: 'string' },
                message: { type: 'string' },
                requestId: { type: 'string' },
                details: { type: 'object' },
              },
            },
          },
        },
      },
    },
  };
}

/** OpenAPI 3.1 spells nullability as a type union. */
function published(schema: Schema): Record<string, unknown> {
  const { nullable, properties, items, type, ...rest } = schema;
  return {
    ...rest,
    ...(type ? { type: nullable ? [type, 'null'] : type } : {}),
    ...(properties
      ? {
          properties: Object.fromEntries(
            Object.entries(properties).map(([name, value]) => [name, published(value)]),
          ),
        }
      : {}),
    ...(items ? { items: published(items) } : {}),
  };
}
