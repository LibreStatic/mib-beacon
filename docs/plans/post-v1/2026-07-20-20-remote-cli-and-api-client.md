# Remote CLI and API Client Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Run the same CLI vocabulary against an authenticated tenant on the appliance with generated API types, secure profiles, streamed events, cancellation, and compatibility checks.

**Architecture:** The CLI command layer targets an `ExecutionBackend` implemented by local EngineAPI or the generated appliance client. Remote profiles authenticate through service tokens or interactive local/OIDC login, bind exactly one tenant, store refresh/token material in the OS keyring, and consume tenant-bound operation events with status reconciliation.

**Tech Stack:** TypeScript, plan-15 generated client/OpenAPI, WebSocket, browser PKCE callback for OIDC, Commander, OS keyring, Vitest.

---

**Dependencies:** Plans 15 and 19.

### Task 1: Extract backend-neutral CLI command services

**Files:**
- Create: `apps/cli/src/backend.ts`
- Create: `apps/cli/src/backends/local.ts`
- Move/refactor: `apps/cli/src/commands/*.ts`
- Create: `apps/cli/src/backend-contract.test.ts`

**Steps:**
1. Define domain operations needed by commands rather than mirroring EngineAPI
   method strings.
2. Run the same contract suite against local backend and a fake remote backend.
3. Keep format/help/exit mapping outside backends.
4. Do not degrade commands silently: backend capability absence returns stable
   prerequisite/authorization errors.
5. Commit `refactor(cli): separate execution backends`.

### Task 2: Implement remote profile and authentication

**Files:**
- Create: `apps/cli/src/backends/remote.ts`
- Create: `apps/cli/src/remote-auth.ts`
- Create: `apps/cli/src/remote-auth.test.ts`
- Modify: `apps/cli/src/profiles.ts`

**Steps:**
1. Remote profile contains HTTPS base URL, tenant ID, auth mode, CA/fingerprint
   settings, and secret reference. Reject HTTP except explicit localhost dev.
2. Service-account token is pasted through hidden prompt/stdin and stored only
   in keyring.
3. Interactive local login prompts password/TOTP without echo and exchanges for
   revocable CLI token/session; no password persistence.
4. OIDC uses Authorization Code + PKCE, system browser, random loopback port,
   state/nonce, bounded callback wait, and manual-device fallback only if the
   provider/appliance explicitly supports it.
5. Test token redaction, wrong tenant, TLS failure, state mismatch, callback race,
   expiry/refresh/revoke; commit `feat(cli): authenticate remote profiles`.

### Task 3: Map generated API to the CLI backend

**Files:**
- Modify: `apps/cli/src/backends/remote.ts`
- Create: `apps/cli/src/backends/remote.test.ts`
- Consume: `packages/appliance-client`

**Steps:**
1. Map all plan-19 domains to curated `/api/v1` resources.
2. Send idempotency keys for eligible mutations and `If-Match` for revisions.
3. Map HTTP/API error codes to stable CLI exit codes; preserve request ID in
   stderr/error JSON.
4. Never call arbitrary EngineAPI dispatch or accept raw credentials where the
   API requires saved agent IDs.
5. Run contract tests and commit `feat(cli): execute against appliance API`.

### Task 4: Stream and reconcile remote operations

**Files:**
- Create: `apps/cli/src/remote-events.ts`
- Create: `apps/cli/src/remote-events.test.ts`
- Modify: `apps/cli/src/run-context.ts`

**Steps:**
1. Subscribe by tenant/operation and emit ordered NDJSON. Track event revision/
   cursor and ignore stale/duplicate events.
2. On disconnect, reconnect with cursor. If server requires resync, fetch
   operation status and continue or terminate.
3. SIGINT sends cancel, waits bounded time, and returns cancelled/uncertain based
   on authoritative status.
4. Side-effect request with lost response queries idempotency/status before
   retrying; never blind-retry.
5. Test disconnect/backpressure/resync/cancel/worker restart and commit
   `feat(cli): stream remote operation events`.

### Task 5: Add version/capability negotiation

**Files:**
- Create: `apps/cli/src/compatibility.ts`
- Create: `apps/cli/src/compatibility.test.ts`
- Modify: `apps/cli/src/main.ts`

**Steps:**
1. On first command per process, fetch API/app versions and capabilities.
2. Reject incompatible major/minimum client with exit 3 and upgrade guidance.
   Accept additive minor fields.
3. Cache discovery only in memory unless an ETag-backed profile cache is
   implemented and invalidated safely.
4. `capabilities --json` reports server facts and subject scopes separately.
5. Commit `feat(cli): negotiate appliance compatibility`.

### Task 6: Remote CLI end-to-end acceptance

**Files:**
- Create: `dev/cli-remote-smoke.ts`
- Modify: `docs/CLI.md`
- Modify: `.github/workflows/ci.yml`

**Steps:**
1. Start appliance fixture with two tenants, local+TOTP user, OIDC fake provider,
   operator/viewer, and service account.
2. Exercise profile login, agent CRUD, GET/walk stream, denied SET, tool
   operation/cancel, export download, event reconnect, token revoke, and
   cross-tenant denial.
3. Assert local and remote JSON schemas for equivalent commands match except
   documented backend metadata.
4. Run:

```bash
rtk pnpm --filter @mibbeacon/cli test
rtk pnpm --filter @mibbeacon/appliance-client test
rtk pnpm tsx dev/cli-remote-smoke.ts
rtk pnpm typecheck
rtk pnpm lint
rtk pnpm test
```

5. Run smaller-model security/CLI audit and parent review. Commit
   `test(cli): verify remote appliance workflows`.

## Acceptance criteria

- Local and remote modes share command names, output schemas, and exit mapping.
- Remote auth material lives only in keyring/memory and binds one tenant.
- Reconnect/cancel/idempotency prevent duplicate side effects.
- API/client incompatibility and authorization are explicit, never guessed.

