/**
 * The deliberately small OpenAPI contract for the control-plane routes that
 * are implemented today. Keeping this document explicit prevents the server
 * from advertising the unfinished administration surface.
 */
export const CONTROL_PLANE_OPENAPI_DOCUMENT = {
  openapi: '3.1.0',
  info: {
    title: 'MIB Beacon control-plane API',
    version: 'v1',
    description: 'Authenticated appliance discovery, tenancy, and operations API.',
  },
  servers: [{ url: '/' }],
  security: [{ sessionCookie: [] }, { bearerToken: [] }],
  paths: {
    '/health/live': {
      get: {
        operationId: 'getLiveness',
        security: [],
        responses: {
          '200': { description: 'The process is alive.' },
        },
      },
    },
    '/api/v1/health': {
      get: {
        operationId: 'getApiLiveness',
        security: [],
        responses: {
          '200': { description: 'The versioned API is alive.' },
        },
      },
    },
    '/api/v1/health/ready': {
      get: {
        operationId: 'getReadiness',
        security: [{ sessionCookie: [] }, { bearerToken: [] }],
        responses: {
          '200': { description: 'Appliance readiness for an appliance administrator.' },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '403': { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/metrics': {
      get: {
        operationId: 'getMetrics',
        description:
          'Optional aggregate metrics for an appliance administrator or a token with the appliance.metrics.read scope. Disabled unless explicitly configured.',
        security: [{ sessionCookie: [] }, { bearerToken: [] }],
        responses: {
          '200': { description: 'Prometheus/OpenMetrics aggregate output.' },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '403': { $ref: '#/components/responses/Forbidden' },
          '404': { description: 'Metrics are disabled.' },
        },
      },
    },
    '/api/v1/openapi.json': {
      get: {
        operationId: 'getOpenApiDocument',
        responses: {
          '200': {
            description: 'The implemented v1 control-plane contract.',
            content: { 'application/vnd.oai.openapi+json': { schema: { type: 'object' } } },
          },
          '401': { $ref: '#/components/responses/Unauthorized' },
        },
      },
    },
    '/api/v1/auth/login': {
      post: {
        operationId: 'login',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/LoginRequest' } },
          },
        },
        responses: {
          '200': { description: 'Authenticated session and CSRF cookie issued.' },
          '400': { description: 'Invalid request.' },
          '401': {
            description:
              'Invalid credentials, or `factor_required` when the account needs a TOTP or recovery code.',
          },
          '413': { description: 'Request body is too large.' },
          '415': { description: 'The request body is not JSON.' },
          '429': { description: 'Too many attempts; retry later.' },
        },
      },
    },
    '/api/v1/setup': {
      get: {
        operationId: 'getSetupState',
        security: [],
        responses: { '200': { description: 'Whether first-run setup is open.' } },
      },
    },
    '/api/v1/me/totp': {
      post: {
        operationId: 'beginTotpEnrollment',
        security: [{ sessionCookie: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['currentPassword'],
                properties: { currentPassword: { type: 'string', format: 'password' } },
              },
            },
          },
        },
        responses: {
          '200': { description: 'A new TOTP secret; inactive until confirmed.' },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '403': { $ref: '#/components/responses/Forbidden' },
          '409': { description: 'Two-factor authentication is already enabled or unavailable.' },
        },
      },
    },
    '/api/v1/me/totp/confirm': {
      post: {
        operationId: 'confirmTotpEnrollment',
        security: [{ sessionCookie: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/TotpConfirmRequest' } },
          },
        },
        responses: {
          '200': { description: 'Factor enabled; one-time recovery codes.' },
          '400': { description: 'The code does not match.' },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '403': { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/v1/auth/session': {
      get: {
        operationId: 'getSession',
        security: [{ sessionCookie: [] }, { bearerToken: [] }],
        responses: {
          '200': { description: 'Current authenticated session.' },
          '401': { $ref: '#/components/responses/Unauthorized' },
        },
      },
    },
    '/api/v1/auth/logout': {
      post: {
        operationId: 'logout',
        requestBody: {
          required: false,
          description: 'Cookie sessions also require Origin and CSRF headers.',
        },
        responses: {
          '204': { description: 'Session revoked.' },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '403': { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/v1/me': {
      get: {
        operationId: 'getCurrentIdentity',
        responses: {
          '200': { description: 'Current identity and visible tenants.' },
          '401': { $ref: '#/components/responses/Unauthorized' },
        },
      },
    },
    '/api/v1/tenants': {
      get: {
        operationId: 'listTenants',
        responses: {
          '200': { description: 'Tenants visible to the authenticated caller.' },
          '401': { $ref: '#/components/responses/Unauthorized' },
        },
      },
      post: {
        operationId: 'createTenant',
        description:
          'Appliance-administrator-only tenant creation; cookie sessions require CSRF protection.',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/TenantCreateRequest' } },
          },
        },
        responses: {
          '201': { description: 'Tenant created and its encrypted key envelope provisioned.' },
          '400': { description: 'Invalid request.' },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '403': { $ref: '#/components/responses/Forbidden' },
          '409': { description: 'Tenant slug already exists.' },
        },
      },
    },
    '/api/v1/tenants/{tenantId}': {
      parameters: [{ $ref: '#/components/parameters/TenantId' }],
      get: {
        operationId: 'getTenant',
        responses: {
          '200': { description: 'Tenant metadata and redacted worker lifecycle state.' },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '404': { description: 'Tenant is unknown or not visible to the caller.' },
        },
      },
    },
    '/api/v1/tenants/{tenantId}/engine/health': {
      parameters: [{ $ref: '#/components/parameters/TenantId' }],
      get: {
        operationId: 'getTenantEngineHealth',
        responses: {
          '200': { description: 'Authenticated tenant worker and engine health.' },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '404': { description: 'Tenant is unknown or not visible to the caller.' },
          '503': { description: 'Tenant worker runtime is unavailable.' },
        },
      },
    },
    '/api/v1/tenants/{tenantId}/engine/mibs': {
      parameters: [{ $ref: '#/components/parameters/TenantId' }],
      get: {
        operationId: 'listTenantMibs',
        responses: {
          '200': { description: 'MIB catalog for the authenticated tenant.' },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '404': { description: 'Tenant is unknown or not visible to the caller.' },
          '503': { description: 'Tenant worker runtime is unavailable.' },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      sessionCookie: { type: 'apiKey', in: 'cookie', name: 'mib_session' },
      bearerToken: { type: 'http', scheme: 'bearer' },
    },
    parameters: {
      TenantId: {
        name: 'tenantId',
        in: 'path',
        required: true,
        schema: { type: 'string', format: 'uuid' },
      },
    },
    schemas: {
      LoginRequest: {
        type: 'object',
        additionalProperties: false,
        required: ['username', 'password'],
        properties: {
          username: { type: 'string', minLength: 1 },
          password: { type: 'string', minLength: 1, writeOnly: true },
          totpCode: { type: 'string', writeOnly: true },
          recoveryCode: { type: 'string', writeOnly: true },
          tenantId: { type: 'string', format: 'uuid' },
        },
      },
      TotpConfirmRequest: {
        type: 'object',
        additionalProperties: false,
        required: ['code'],
        properties: { code: { type: 'string', minLength: 6, writeOnly: true } },
      },
      TenantCreateRequest: {
        type: 'object',
        additionalProperties: false,
        required: ['slug', 'name'],
        properties: {
          slug: { type: 'string', minLength: 1, maxLength: 80 },
          name: { type: 'string', minLength: 1, maxLength: 160 },
        },
      },
    },
    responses: {
      Unauthorized: { description: 'Authentication is required.' },
      Forbidden: { description: 'The caller is not permitted to perform this action.' },
    },
  },
} as const;

export type ControlPlaneOpenApiDocument = typeof CONTROL_PLANE_OPENAPI_DOCUMENT;
