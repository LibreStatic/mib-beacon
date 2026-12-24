# Appliance Control Plane, Authentication, and Tenancy Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the unauthenticated LAN server with a self-hosted GPL appliance control plane supporting isolated tenants, secure local identities, TOTP, optional OIDC, RBAC, sessions, service accounts, and audit.

**Architecture:** Refactor `apps/server` onto Fastify 5 and add a control-plane package backed by a dedicated SQLite database. The control plane owns identities, tenants, memberships, sessions, provider configuration, tenant-key envelopes, and audit; it never stores tenant engine data. Local and OIDC identities resolve to the same subject/role model.

**Tech Stack:** TypeScript, Fastify 5, SQLite, Argon2id, TOTP, openid-client 6, secure cookies, Vitest.

---

**Dependencies:** Plan 01.

## Locked roles

| Capability | appliance-admin | tenant-admin | operator | viewer |
| --- | --- | --- | --- | --- |
| Appliance/OIDC settings | yes | no | no | no |
| Create/delete tenants | yes | no | no | no |
| Manage tenant members | yes | own tenant | no | no |
| Manage service accounts | yes | own tenant | no | no |
| Edit agents/rules/settings | yes | own tenant | own tenant | no |
| Run SNMP writes/actions | yes | own tenant | own tenant | no |
| View/query/export | yes | own tenant | own tenant | own tenant |
| Enable arbitrary direct/shell actions | yes | no | no | no |

Service accounts are tenant-bound and carry explicit scopes no broader than the
issuing administrator's tenant permissions.

### Task 1: Create the control-plane package and schema

**Files:**
- Create: `packages/control-plane/package.json`
- Create: `packages/control-plane/tsconfig.json`
- Create: `packages/control-plane/src/schema.ts`
- Create: `packages/control-plane/src/store.ts`
- Create: `packages/control-plane/src/store.test.ts`
- Modify: `pnpm-workspace.yaml` only if current glob does not include it

**Steps:**
1. Test fresh migration and restart for users, password credentials, TOTP
   factors/recovery-code hashes, tenants, memberships, sessions, OIDC providers,
   external identities, service accounts/token hashes, tenant-key envelopes, and
   append-only audit.
2. Use UUIDs, integer timestamps, foreign keys, unique normalized usernames/
   issuer-subject pairs, and transactions.
3. Soft-disable identities/providers; do not delete audit references.
4. Keep tenant engine paths/credentials out of the control DB except opaque
   tenant ID and encrypted key envelope.
5. Run tests and commit `feat(server): add appliance control database`.

### Task 2: Implement local password and TOTP authentication

**Files:**
- Create: `packages/control-plane/src/passwords.ts`
- Create: `packages/control-plane/src/passwords.test.ts`
- Create: `packages/control-plane/src/totp.ts`
- Create: `packages/control-plane/src/totp.test.ts`
- Create: `packages/control-plane/src/auth-service.ts`
- Create: `packages/control-plane/src/auth-service.test.ts`

**Steps:**
1. Check current official package APIs before installing stable Node-20-compatible
   Argon2/TOTP packages.
2. Password policy: minimum 12 characters, no composition gimmicks, maximum 1
   MiB request/256 characters password, Argon2id parameters calibrated and
   stored per hash.
3. TOTP: 30-second/6-digit, ±1 step, encrypted seed, single-use hashed recovery
   codes, replay prevention for the last accepted step.
4. Login rate limits are by normalized account plus IP, with bounded exponential
   delay; do not reveal whether username or factor was wrong.
5. Password/TOTP changes revoke other sessions and audit the event.
6. Run tests and commit `feat(server): authenticate local appliance users`.

### Task 3: Implement bootstrap and break-glass

**Files:**
- Create: `apps/server/src/bootstrap.ts`
- Create: `apps/server/src/bootstrap.test.ts`
- Modify: `apps/server/src/server.ts`
- Create: `docs/APPLIANCE-BOOTSTRAP.md`

**Steps:**
1. A fresh appliance generates a one-time bootstrap token to a root-readable
   file/stdout only when an interactive/explicit bootstrap mode is requested.
2. The token is 256-bit random, hashed in DB, expires after 30 minutes, and is
   consumed atomically to create the first local appliance-admin.
3. After bootstrap, no public setup route remains active.
4. A designated local break-glass appliance-admin cannot be converted to OIDC
   only. Disabling it requires another local appliance-admin and a confirmation
   naming the replacement.
5. Test token race/expiry/restart/log redaction; commit
   `feat(server): secure appliance bootstrap`.

### Task 4: Add sessions and CSRF

**Files:**
- Create: `packages/control-plane/src/sessions.ts`
- Create: `packages/control-plane/src/sessions.test.ts`
- Create: `apps/server/src/plugins/session.ts`
- Create: `apps/server/src/plugins/csrf.ts`
- Test: `apps/server/src/plugins/session.test.ts`

**Steps:**
1. Browser session cookie: opaque 256-bit token, only hash stored, `HttpOnly`,
   `Secure` outside explicit localhost development, `SameSite=Lax`, bounded path,
   idle timeout 12 hours, absolute timeout 7 days.
2. Rotate session after primary login, TOTP completion, privilege change, and
   tenant switch.
3. Mutating cookie-auth requests require an origin check and double-submit CSRF
   token bound to the session. Bearer/service-account requests do not use cookies.
4. Test fixation, replay after revoke, expiry, cross-origin POST/WebSocket,
   logout-all, and database failure.
5. Commit `feat(server): add secure appliance sessions`.

### Task 5: Add optional OIDC

**Files:**
- Create: `packages/control-plane/src/oidc.ts`
- Create: `packages/control-plane/src/oidc.test.ts`
- Create: `apps/server/src/routes/oidc.ts`
- Test: `apps/server/src/routes/oidc.test.ts`

**Steps:**
1. Use Authorization Code with PKCE, state, nonce, exact redirect URI, issuer
   discovery, ID-token signature/issuer/audience/time validation.
2. Provider client secret is an encrypted control-plane secret, never SQLite
   plaintext or UI-readable.
3. First login never grants membership automatically unless an appliance-admin
   configured an exact group/claim mapping. Unknown users receive no tenant.
4. Provider or claim mapping changes use confirmed/draft/revision state and
   require a successful discovery/test before activation.
5. Local auth remains available for bootstrap/break-glass during provider failure.
6. Test mix-up/state/nonce failures, key rotation, duplicate external identity,
   disabled provider, and claim mapping; commit `feat(server): add optional OIDC`.

### Task 6: Implement RBAC and service accounts

**Files:**
- Create: `packages/control-plane/src/authorization.ts`
- Create: `packages/control-plane/src/authorization.test.ts`
- Create: `packages/control-plane/src/service-accounts.ts`
- Create: `packages/control-plane/src/service-accounts.test.ts`

**Steps:**
1. Encode the matrix above as named permissions, not route-specific conditionals.
2. Deny by default. Require tenant context and membership for tenant permissions.
3. Service token is shown once, stores only an Argon2id hash plus prefix, may
   expire, and supports rotation/revocation. Never accept it in query strings.
4. Test every role×permission, cross-tenant denial, disabled user/membership,
   scope subset, token expiry/rotation, and audit.
5. Commit `feat(server): enforce appliance RBAC`.

### Task 7: Audit, security, and final gates

**Files:**
- Create: `packages/control-plane/src/audit.ts`
- Create: `packages/control-plane/src/audit.test.ts`
- Create: `docs/APPLIANCE-SECURITY.md`
- Modify: `apps/server/src/server.ts`

**Steps:**
1. Audit actor, auth kind, tenant, action, target type/ID, outcome, IP, request
   ID, timestamp, and redacted metadata. Never store password/TOTP/token/session/
   OIDC secret or SNMP credentials.
2. Add standard security headers, request IDs, JSON body limits, trusted-proxy
   configuration, and explicit production refusal without HTTPS proxy/direct TLS.
3. Run:

```bash
rtk pnpm --filter @mibbeacon/control-plane test
rtk pnpm typecheck
rtk pnpm lint
rtk pnpm test
```

4. Perform auth/RBAC threat-focused smaller-model audit and independent parent
   review. Commit `test(server): verify appliance identity isolation`.

## Acceptance criteria

- Fresh bootstrap is one-time, local, expiring, and race-safe.
- Local/TOTP and OIDC identities share one deny-by-default RBAC model.
- No cross-tenant membership, session, or service-token path succeeds.
- Browser sessions, CSRF, secrets, audit, and production TLS gates have tests.

