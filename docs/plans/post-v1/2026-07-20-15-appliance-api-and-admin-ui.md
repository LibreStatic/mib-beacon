# Appliance API and Admin UI Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Expose a versioned, authorized appliance API and responsive administration UI without publishing arbitrary internal EngineAPI dispatch.

**Architecture:** Fastify routes validate TypeBox/JSON schemas, call narrow control-plane or tenant-engine services, and publish OpenAPI 3.1. Cookie sessions serve browser UI; bearer service tokens serve automation; WebSocket connections are authenticated and tenant-bound before subscription. The shared app uses a generated remote client.

**Tech Stack:** Fastify 5, JSON Schema/TypeBox, OpenAPI 3.1, authenticated WebSockets, React Native Web, Vitest.

---

**Dependencies:** Plans 02, 03, 05, 06, 07, 08, 10, 11, 12, 13, 14, and 21.
These dependencies ensure every resource named in Task 3 already has a stable
engine contract before the public `/api/v1` and generated client are frozen.

## API rules

- Base path `/api/v1`; health/version discovery may exist outside tenant scope.
- Errors: `{ error: { code, message, requestId, details? } }`; details are
  structured and redacted.
- Pagination uses opaque cursor and `limit` 1–200.
- Mutating resources use `revision` and `If-Match`; conflicts return 409 plus
  current confirmed representation.
- Operations return 202 with `{ id, state, statusUrl, eventsUrl }`.
- Idempotency keys are required for retriable create/side-effect requests and
  retained 24 hours per tenant/actor/route.
- WebSocket `/api/v1/events` binds one tenant at handshake; changing tenant
  requires reconnect.

### Task 1: Add server framework, schemas, and OpenAPI skeleton

**Files:**
- Create: `apps/server/src/app.ts`
- Create: `apps/server/src/app.test.ts`
- Create: `apps/server/src/http/schemas.ts`
- Create: `apps/server/src/http/errors.ts`
- Modify: `apps/server/src/server.ts`
- Modify: `apps/server/package.json`

**Steps:**
1. Verify current official Fastify 5/plugin compatibility before installing
   schema, cookie, rate-limit, WebSocket, and OpenAPI plugins.
2. Test body/query/path validation, size limits, request IDs, redacted errors,
   CORS disabled by default, security headers, and OpenAPI generation.
3. Refactor current static serving behind the app without keeping the
   unauthenticated `/ws` bridge.
4. Production startup must fail if legacy unauthenticated bridge is enabled.
5. Commit `feat(server): add versioned appliance HTTP foundation`.

### Task 2: Add auth, tenant, membership, and service-account routes

**Files:**
- Create: `apps/server/src/routes/auth.ts`
- Create: `apps/server/src/routes/admin.ts`
- Create: `apps/server/src/routes/tenants.ts`
- Create: `apps/server/src/routes/routes-auth.test.ts`

**Steps:**
1. Implement bootstrap/login/TOTP/logout/session, OIDC start/callback, current
   subject, tenants, memberships, providers, sessions, service accounts, and
   audit queries.
2. Apply named RBAC permissions from plan 13 at route registration and again in
   service methods.
3. Test every role, CSRF/cookie, bearer scope, cross-tenant ID enumeration,
   pagination, revision conflict, rate limit, and audit.
4. Commit `feat(server): expose appliance administration API`.

### Task 3: Add curated tenant engine resources

**Files:**
- Create: `apps/server/src/routes/agents.ts`
- Create: `apps/server/src/routes/mibs.ts`
- Create: `apps/server/src/routes/operations.ts`
- Create: `apps/server/src/routes/traps.ts`
- Create: `apps/server/src/routes/tools.ts`
- Create: `apps/server/src/routes/exports.ts`
- Create: `apps/server/src/diagnostics/appliance-collector.ts`
- Create: `apps/server/src/diagnostics/appliance-collector.test.ts`
- Create: `apps/server/src/routes/tenant-routes.test.ts`

**Steps:**
1. Map stable resources/actions explicitly; do not accept client-supplied
   EngineAPI method names.
2. Provide agents/groups, MIB catalog/resolver/workspace/packs, SNMP operation
   start/status/cancel, traps/rules/automation, tools/snapshots, exports, and
   diagnostics according to installed plans.
3. GET/SET and operation starts use saved agent IDs; never accept raw persisted
   credential values through generic endpoints.
4. Implement the plan 21 diagnostics extension: appliance-admin receives only
   cross-tenant aggregate counts/health, tenant roles receive only their tenant
   aggregate, and neither representation includes tenant names, raw content, or
   another tenant's identifiers.
5. Test input validation, RBAC, tenant isolation, idempotency, cancellation,
   uncertain side effects, artifact chunk bounds, and large-result pagination.
6. Commit `feat(server): expose curated tenant API`.

### Task 4: Add authenticated tenant-bound WebSockets

**Files:**
- Create: `apps/server/src/events/socket.ts`
- Create: `apps/server/src/events/socket.test.ts`
- Remove/replace: `apps/server/src/web/ws-engine-proxy.ts`

**Steps:**
1. Authenticate cookie+CSRF-origin or bearer token before upgrade. Select only a
   tenant present in subject membership/token scope.
2. Client subscribes to documented event topics, not raw engine channels.
3. Envelope includes event ID, tenant ID, topic, operation/resource ID, revision,
   timestamp, and payload. Never include credentials/source text/large artifacts.
4. Heartbeat, backpressure cap, reconnect cursor, and resync-required behavior
   are explicit. Slow clients are disconnected, never allowed to exhaust memory.
5. Test cross-origin/cross-tenant/subscription escalation, reconnect, stale
   generation, and backpressure; commit `feat(server): stream tenant events`.

### Task 5: Generate typed client and compatibility tests

**Files:**
- Create: `packages/appliance-client/package.json`
- Create: `packages/appliance-client/src/index.ts`
- Create: `packages/appliance-client/src/client.test.ts`
- Create: `dev/generate-appliance-client.mjs`
- Modify: `package.json`
- Modify: `.github/workflows/ci.yml`

**Steps:**
1. Generate types/client from committed OpenAPI; generated diff must be checked
   and reproducible.
2. Client supports cookie/browser and bearer/CLI auth, tenant selection,
   `If-Match`, idempotency, abort, paginated iterators, operations, and events.
3. API reports `apiVersion`, minimum/maximum client version, and capabilities.
   Major mismatch fails clearly; additive minor fields are tolerated.
4. CI regenerates and fails on drift. Commit
   `feat(client): generate appliance API client`.

### Task 6: Build login, tenant switcher, and admin UI

**Files:**
- Create: `packages/app/src/appliance-context.tsx`
- Create: `packages/app/src/screens/LoginScreen.tsx`
- Create: `packages/app/src/screens/ApplianceAdminScreen.tsx`
- Create: `packages/app/src/appliance-admin.test.ts`
- Modify: `apps/server/src/web/main.tsx`
- Modify: `packages/app/src/AppRoot.tsx`
- Modify: `packages/app/src/command-palette.ts`

**Steps:**
1. Test bootstrap/login/TOTP/OIDC/error, session expiry, tenant switch,
   authorization-hidden actions with explanatory read-only state, member/
   provider/service-account revisions, uncertain saves, and stale responses.
2. Public route renders only auth/bootstrap, never the tenant shell.
3. Admin sections: appliance status, tenants, members/roles, service accounts,
   OIDC, action security, sessions, audit, worker health. Prerequisites are
   created/selected in context.
4. Register commands for tenant switch and authorized administration actions.
5. Validate compact/medium/expanded scroll, keyboard, Arabic, themes,
   accessibility; commit `feat(app): add appliance administration UI`.

### Task 7: Security and final acceptance

Run:

```bash
rtk pnpm vitest run apps/server/src packages/appliance-client/src packages/app/src/appliance-admin.test.ts
rtk pnpm typecheck
rtk pnpm lint
rtk pnpm test
rtk pnpm --filter @mibbeacon/server build
```

Run an authenticated end-to-end test with two tenants/users and a service
account, including event isolation and revision conflicts. Run smaller-model
security review and parent review. Commit
`test(server): verify appliance API and administration`.

## Acceptance criteria

- Legacy unauthenticated engine dispatch is absent from production.
- OpenAPI and generated client are reproducible and versioned.
- Every HTTP/event path enforces identity, tenant, permission, validation, and
  redaction.
- Admin UI preserves confirmed/draft/uncertain state and is responsive/
  accessible.
