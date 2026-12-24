# Appliance Deployment, Backup, and Operations Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Package the multi-tenant appliance for safe self-hosting with hardened startup, TLS guidance, health/metrics, consistent backup/restore, migration, rollback, and operator documentation.

**Architecture:** Publish immutable control-plane and tenant-worker OCI images plus a rootless Podman Compose reference. The non-root/read-only control container mounts only control data, secret files, and a dedicated rootless Podman user socket; tenant data lives in exclusive volumes mounted only into the matching worker container from plan 14. Every recoverable backup is an age-encrypted stream containing the exact key material required by its declared restore mode; no restore assumes the original secret mount survived. Upgrade orchestration drains workers, backs up, migrates, verifies, and only then resumes.

**Tech Stack:** Docker/OCI, Compose, GitHub Actions, Node server, SQLite backup hooks, OpenMetrics text, shell/Python smoke tests.

---

**Dependencies:** Plan 15.

### Task 1: Harden the appliance image and Compose deployment

**Files:**
- Modify: `apps/server/Dockerfile`
- Modify: `apps/server/Dockerfile.worker`
- Modify: `compose.yml`
- Create: `packaging/appliance/compose.production.yml`
- Create: `packaging/appliance/env.example`
- Create: `dev/audit/appliance-container-smoke.sh`

**Steps:**
1. Multi-stage builds copy only production bundles/licenses and publish pinned
   control/worker image digests from one source revision.
2. The reference deployment requires rootless Podman. The control container is
   non-root/read-only, drops capabilities, sets no-new-privileges, mounts only
   control data, bounded `/tmp`, secret files, and the dedicated rootless user
   socket, and exposes only configured HTTP. Refuse a root-owned Docker socket,
   wrong socket owner, privileged mode, host PID namespace, or host bind of the
   tenants parent.
3. Worker containers use the plan 14 launch policy and never receive the Podman
   socket, control volume, another tenant volume, or host bind path.
4. Master key/session signing secrets are file mounts; production refuses
   placeholder/generated keys.
5. Healthcheck uses local `/health/live`; readiness verifies control DB and
   supervisor without starting every tenant.
6. Test read-only/root/secret/permission/startup failures plus a hostile worker
   and shell action that cannot read control/sibling canaries or the runtime
   socket; commit
   `feat(server): harden appliance container`.

### Task 2: Add health, readiness, and metrics

**Files:**
- Create: `apps/server/src/operations/health.ts`
- Create: `apps/server/src/operations/health.test.ts`
- Create: `apps/server/src/operations/metrics.ts`
- Create: `apps/server/src/operations/metrics.test.ts`
- Modify: `apps/server/src/app.ts`

**Steps:**
1. Public liveness reveals only version/status. Authenticated readiness/admin
   detail includes DB, disk, supervisor, worker counts, queues, and migrations.
2. Optional `/metrics` defaults off, binds admin authentication or loopback/
   configured CIDR, and contains no tenant names, agents, OIDs, addresses, or
   credentials. Use bounded tenant-state counts only.
3. Test cardinality, redaction, disabled default, and degraded/failed readiness.
4. Commit `feat(server): expose appliance operational health`.

Implementation notes: liveness is `/health/live`, readiness is
`/api/v1/health/ready`, and both metrics and readiness live in
`apps/server/src/operations/health.ts` (no separate `metrics.ts`). `/metrics` uses
administrator authentication only; the loopback/CIDR alternative was not added,
because behind a reverse proxy every request arrives from a local address.

### Task 3: Implement consistent encrypted backup

**Files:**
- Create: `apps/server/src/operations/backup.ts`
- Create: `apps/server/src/operations/backup.test.ts`
- Create: `apps/server/src/cli/backup.ts`
- Create: `docs/APPLIANCE-BACKUP.md`

**Steps:**
1. Admin selects `full-appliance` or `single-tenant`, supplies an age recipient,
   and starts backup from CLI/API. Acquire the appropriate maintenance lock,
   quiesce control writes, checkpoint selected/all tenant workers, and stream
   consistent SQLite snapshots plus referenced secret metadata.
2. A full backup includes the control DB and current appliance master key as a
   mode-0600 entry inside the age-encrypted stream. A tenant backup unwraps only
   that tenant's data key in memory and includes it inside the encrypted stream;
   it never includes the appliance master key or another tenant's envelope.
3. The encrypted archive manifest records format/schema/app versions, backup
   mode, tenant IDs, key-envelope version, hashes, sizes, and creation time.
   Require an operator-provided age recipient; never invent/store a backup
   password and never write unencrypted key material to temporary disk.
4. Stream to a new file atomically, fsync, verify hashes, then resume workers.
   Failure resumes and deletes incomplete output.
5. Test concurrent writes, worker timeout, disk full, tamper, cancellation,
   missing age recipient, correct key-entry scope, and no plaintext secret
   residue. Commit `feat(server): create consistent backups`.

### Task 4: Implement restore and disaster recovery

**Files:**
- Create: `apps/server/src/operations/restore.ts`
- Create: `apps/server/src/operations/restore.test.ts`
- Create: `apps/server/src/cli/restore.ts`

**Steps:**
1. Restore is offline/maintenance-only and requires explicit target data root
   plus the age identity. Fail before mutating data if the declared backup mode
   lacks its required key entry.
2. Stream-decrypt into an isolated staging root, but route key entries directly
   to locked memory/memfd or their final mode-0600 secret file; never materialize
   them in the general staging tree. Verify manifest/hash/version/key-entry mode,
   reject path traversal and newer unsupported schema, then run migrations on a
   copy.
3. Full restore either installs the recovered master key into a newly created
   mode-0600 secret file or accepts `--new-master-key-file` and transactionally
   rewraps every tenant envelope from recovered to new key. Generate a new
   session-signing secret and invalidate all restored sessions.
4. Single-tenant restore creates a new tenant ID and random tenant key, decrypts
   the archived credential store in a bounded stream with the archived tenant
   key, reencrypts it under the new tenant key, and stores a new envelope under
   the destination appliance master key. Neither old nor new key is written to
   plaintext temp.
5. Restore tenants into newly named, correctly labeled staging volumes through
   `WorkerLauncher`; never host-bind or overwrite an active volume. After
   readiness smoke, atomically switch the control DB's tenant-volume mapping
   while workers are stopped. Rename the prior control DB and retain prior
   volumes as rollback targets until explicit cleanup.
6. Test corrupt/wrong-age-identity/missing-key-entry/wrong-master-key/partial/
   newer-version/rollback, full restore with preserved and rotated master key,
   and one-tenant credential decrypt after ID/key replacement; commit
   `feat(server): restore appliance backups safely`.

### Task 5: Add controlled upgrade and rollback

**Files:**
- Create: `apps/server/src/operations/upgrade.ts`
- Create: `dev/audit/appliance-upgrade-smoke.sh`
- Modify: `.github/workflows/release.yml`
- Create: `docs/APPLIANCE-UPGRADE.md`

**Steps:**
1. Document `current -> backup -> drain -> new image -> migrate -> readiness ->
   resume`; never migrate without a verified backup unless explicit development.
2. Schema migrations are forward-only; rollback means restore pre-upgrade backup
   with previous image.
3. Smoke old release fixture to new image with two tenants, then restore.
4. Publish OCI image by immutable digest plus semver tag, SBOM, checksum, license
   inventory, and GitHub artifact attestation.
5. Commit `feat(release): add appliance upgrade workflow`.

### Task 6: TLS/reverse proxy and operator guide

**Files:**
- Create: `docs/APPLIANCE-DEPLOYMENT.md`
- Create: `packaging/appliance/caddy.example`
- Create: `packaging/appliance/nginx.example`
- Modify: `SECURITY.md`

**Steps:**
1. Document management-network placement, TLS, trusted proxy list, WebSocket
   forwarding, secure cookies, firewall, SNMP egress/UDP trap ingress, DNS/NTP,
   secret provisioning, log retention, and capacity.
2. Provide validated Caddy and Nginx examples. HTTP is allowed only for explicit
   localhost development.
3. Document no SaaS collector, GPL source offer, data ownership, backup drill,
   incident/key rotation, and break-glass procedure.

### Task 7: Final acceptance

Run:

```bash
rtk pnpm vitest run apps/server/src packages/control-plane/src
rtk podman build -f apps/server/Dockerfile -t localhost/mibbeacon-control:test .
rtk podman build -f apps/server/Dockerfile.worker -t localhost/mibbeacon-worker:test .
rtk bash dev/audit/appliance-container-smoke.sh
rtk bash dev/audit/appliance-upgrade-smoke.sh
rtk pnpm typecheck
rtk pnpm lint
rtk pnpm test
```

Validate authenticated browser UI behind TLS proxy at three breakpoints, backup/
restore drill, smaller-model operational/security audit, and parent review.
Commit `test(server): verify appliance deployment and recovery`.

## Acceptance criteria

- Production cannot start with generated/default master secrets or insecure
  legacy bridge.
- Backups are consistent, encrypted, hashed, and restore-tested. Full and
  single-tenant restores prove secret decryption without relying on an
  out-of-band copy of the original appliance master key.
- Upgrade failure has a documented and exercised rollback.
- Image provenance, SBOM/license, health, metrics, and deployment docs exist
  without leaking tenant data.
