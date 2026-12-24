# Appliance Tenant Engine Workers Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Run each appliance tenant in an isolated engine child process with its own data, SQLite, secret key, lifecycle, quotas, and failure domain.

**Architecture:** A supervisor in `apps/server` uses a `WorkerLauncher` abstraction. Production launches one rootless OCI worker container per active tenant; each container has its own user/mount/PID namespace, one tenant volume, and one private IPC socket, and cannot see the control volume, runtime socket, or sibling tenant volumes. A direct Node child-process launcher exists only for single-tenant development/tests and is rejected in production multi-tenant mode. Tenant keys are randomly generated, encrypted by the appliance master key in the control DB, and delivered over authenticated IPC after launch—not argv, environment, logs, or disk plaintext.

**Tech Stack:** Rootless Podman/OCI, Node IPC, TypeScript, existing EngineAPI bridge, SQLite, AEAD key envelopes, Vitest.

---

**Dependencies:** Plan 13.

## Locked filesystem layout

```text
control volume (mounted only in the control-plane container):
  control.db

one rootless OCI volume per tenant (mounted only in that tenant's worker):
  <tenant-uuid>/
    mibbeacon.db
    credentials.json
    cache/
    exports/
    tmp/
```

All names validate UUID tenancy and carry an immutable tenant label checked
against the control DB. Same-UID `0700` host directories are explicitly not a
security boundary. Production isolation comes from the rootless runtime's
user/mount/PID namespaces and exclusive volume/socket mounts. A worker and every
direct/shell action it launches see only that tenant volume plus the read-only
application image.

### Task 1: Define and test the private worker protocol

**Files:**
- Create: `apps/server/src/workers/protocol.ts`
- Create: `apps/server/src/workers/protocol.test.ts`
- Create: `apps/server/src/workers/tenant-worker.ts`

**Steps:**
1. Define versioned messages for bootstrap challenge/key delivery, ready,
   request/result, subscribe/unsubscribe/event, health, drain, shutdown, and
   fatal.
2. Use request IDs, tenant ID on every envelope, explicit maximum message size,
   and runtime validation before dispatch.
3. Tests reject wrong protocol version/tenant, malformed payload, duplicate
   request ID, pre-auth request, oversized message, stale result, and event after
   unsubscribe.
4. Keep `ENGINE_METHODS` private but allow only the worker-side methods selected
   by the supervisor/API layer; public clients never send method strings.
5. Commit `feat(server): define tenant worker IPC`.

### Task 2: Implement tenant key envelopes and directories

**Files:**
- Create: `packages/control-plane/src/tenant-keys.ts`
- Create: `packages/control-plane/src/tenant-keys.test.ts`
- Create: `apps/server/src/workers/tenant-volume.ts`
- Create: `apps/server/src/workers/tenant-volume.test.ts`

**Steps:**
1. Generate 32 random bytes/tenant and encrypt using an appliance master key with
   authenticated encryption, unique nonce, tenant ID as associated data, and
   versioned envelope.
2. Master key must come from a root-readable file or orchestrator secret; server
   refuses production startup when absent. Rotation rewraps tenant envelopes
   transactionally without reencrypting each tenant secret file.
3. Derive an opaque volume name from tenant UUID, create it through
   `WorkerLauncher`, and require immutable app/tenant labels before reuse. The
   worker initializes directories mode 0700/files 0600 inside its mount.
   Reject host bind paths, unlabeled/preexisting mismatches, extra mounts,
   symlinks, and a request for any other tenant volume.
4. Zero key buffers best-effort after IPC delivery/use and never stringify them.
5. Test wrong key/tamper/tenant swap/rotation/permissions/volume-label mismatch/
   extra-mount rejection; commit
   `feat(server): isolate tenant keys and data`.

### Task 3: Build the worker runtime

**Files:**
- Create: `apps/server/src/workers/worker-main.ts`
- Create: `apps/server/src/workers/worker-main.test.ts`
- Create: `apps/server/Dockerfile.worker`
- Modify: `apps/server/package.json`
- Reuse: `apps/server/src/secrets.ts`

**Steps:**
1. Worker waits for authenticated bootstrap before opening files/engine.
2. The worker image runs non-root with read-only root filesystem, dropped
   capabilities, no-new-privileges, bounded `/tmp`, and exactly one read-write
   tenant volume. Create SecretStore and engine with host `appliance` inside
   that mount.
3. Subscribe once to every Engine event channel and forward only after a
   supervisor subscription exists.
4. On drain, reject new operations, cancel/drain bounded work, checkpoint stores,
   close engine/storage, acknowledge, and exit.
5. Uncaught exception/rejection sends a redacted fatal message and exits nonzero.
6. Direct and shell actions execute inside this same worker boundary, never in
   the control-plane container. Test that hostile action commands cannot read a
   sibling canary path, control DB, rootless runtime socket, or host filesystem.
7. Test with temporary isolated volumes and the worker image; commit
   `feat(server): run tenant engines`.

### Task 4: Implement supervisor lifecycle and quotas

**Files:**
- Create: `apps/server/src/workers/supervisor.ts`
- Create: `apps/server/src/workers/supervisor.test.ts`
- Create: `apps/server/src/workers/worker-launcher.ts`
- Create: `apps/server/src/workers/worker-launcher.test.ts`
- Create: `apps/server/src/workers/podman-launcher.ts`
- Create: `apps/server/src/workers/child-process-launcher.ts`
- Modify: `apps/server/src/server.ts`

**Steps:**
1. `podman-launcher.ts` connects only to a dedicated rootless Podman user socket,
   launches a pinned worker image digest, attaches the tenant volume/private
   socket/management network only, and applies non-root, read-only, cap-drop,
   no-new-privileges, PID/memory/CPU, and seccomp limits. Never mount the
   runtime socket or control data in a worker.
2. `child-process-launcher.ts` is allowed only when
   `MIB_BEACON_UNSAFE_SINGLE_TENANT_DEV=1`, production mode is false, and exactly
   one tenant exists. Otherwise startup fails rather than weakening isolation.
3. Lifecycle states: stopped, starting, ready, draining, failed, backoff,
   quarantined. Persist last state/reason in control DB.
4. Start lazily on first authorized use and optionally prewarm configured
   tenants. Maximum active workers defaults to 20 and is configurable.
5. Crash backoff: 1s, 5s, 30s, 2m; quarantine after five crashes/10m until an
   appliance-admin retries. A crashing tenant cannot restart-loop the appliance.
6. Limits: pending requests/tenant 100, concurrent engine requests 16, event
   subscribers 50, worker RSS warning 512 MiB and hard administrative action at
   configured cap. Do not kill mid-write solely from a warning.
7. Supervisor shutdown drains all workers with a total deadline and records
   uncertain operations when forced.
8. Test launch specs, image-digest mismatch, wrong runtime-socket ownership,
   sibling/control/runtime-socket mount attempts, isolation, backoff,
   quarantine, and shutdown; commit
   `feat(server): supervise tenant engine workers`.

### Task 5: Add typed supervisor client and subscription routing

**Files:**
- Create: `apps/server/src/workers/tenant-engine-client.ts`
- Create: `apps/server/src/workers/tenant-engine-client.test.ts`
- Modify: `apps/server/src/workers/supervisor.ts`

**Steps:**
1. Present a typed internal interface to API routes; route code cannot access
   child processes or raw `dispatchEngineCall`.
2. Map request abort/disconnect to operation cancellation when safe.
3. Reference-count channel subscriptions by tenant and unsubscribe when the last
   authorized client leaves.
4. Drop stale results/events after worker generation changes. Return uncertain
   for side-effectful requests whose worker died after dispatch.
5. Test cross-tenant route attempts and event leakage; commit
   `feat(server): route isolated tenant engine calls`.

### Task 6: Backup hooks and acceptance

**Files:**
- Create: `apps/server/src/workers/checkpoint.ts`
- Create: `apps/server/src/workers/checkpoint.test.ts`
- Modify: `packages/control-plane/src/store.ts`

**Steps:**
1. Add supervisor `quiesce/checkpoint/resume` for one tenant. Checkpoint closes
   or uses an engine-supported consistent SQLite backup boundary, hashes it in
   the worker, and streams bounded chunks over authenticated IPC. The control
   plane never gains a direct sibling-volume mount.
2. A checkpoint timeout leaves the tenant running and reports failure; it never
   copies a live inconsistent DB silently.
3. Run:

```bash
rtk pnpm vitest run apps/server/src/workers packages/control-plane/src
rtk pnpm typecheck
rtk pnpm lint
rtk pnpm test
```

4. Stress at least three tenant containers with identical agent/rule names and
   hostile direct/shell commands; prove DB, secrets, filesystem mounts, events,
   crashes, and exports remain isolated.
5. Run smaller-model isolation audit and parent review. Commit
   `test(server): verify tenant worker isolation`.

## Acceptance criteria

- Each production tenant has a separate rootless OCI process/user/mount/PID
  namespace, exclusive volume/socket, DB, and secret key.
- Tenant keys never appear in argv, environment, logs, control DB plaintext, or
  another worker.
- A compromised worker or arbitrary tenant action cannot read control data,
  another tenant's data, or the rootless runtime socket. Production refuses
  unsandboxed multi-tenant launch.
- Crash/restart/event/request behavior cannot cross tenant boundaries.
- Shutdown/checkpoint behavior is deterministic and uncertain side effects are
  surfaced.
