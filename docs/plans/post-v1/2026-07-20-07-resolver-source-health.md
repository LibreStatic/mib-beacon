# Resolver Source Health Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Provide manual and explicitly enabled scheduled health checks for resolver sources without creating unapproved network traffic.

**Architecture:** Health probes are durable, cancellable resolver operations using each source's existing validation path with the smallest protocol-appropriate request. Results are stored as bounded history and summarized in Settings. Scheduling defaults off globally and per source.

**Tech Stack:** TypeScript, SQLite, existing resolver scheduler/event channel, React Native/Web, Vitest.

---

**Dependencies:** Plan 06.

## Locked states and defaults

```ts
type SourceHealthState =
  | 'never-checked'
  | 'queued'
  | 'checking'
  | 'healthy'
  | 'degraded'
  | 'failed'
  | 'uncertain'
  | 'disabled';
```

- Global scheduled checks: off.
- Per-source scheduled checks: off.
- Configurable interval after opt-in: 1 hour to 30 days; default 24 hours.
- Timeout: existing source timeout; no extra retry.
- History: latest 100 results/source and 30 days, whichever is smaller.
- A check never downloads or activates a full vendor pack and never bypasses
  resolver external-access consent.

### Task 1: Add health records and pure classification

**Files:**
- Modify: `packages/core/src/db/migrate.ts`
- Modify: `packages/core/src/db/migrate.test.ts`
- Create: `packages/core/src/resolver-health.ts`
- Create: `packages/core/src/resolver-health.test.ts`

**Steps:**
1. Test result classification for configuration, DNS/connect, TLS/host-key,
   authentication, index/list, validation, rate-limit, timeout, cancellation,
   and unknown-after-disconnect.
2. Add `resolver_source_health` with source ID, run ID, state, stage, latency,
   checked timestamp, next due, response metadata, redacted error, and revision.
3. Preserve the last confirmed healthy/failed result while a new check is queued
   or uncertain.
4. Run tests and commit `feat(resolver): persist source health`.

### Task 2: Implement protocol-minimal probes

**Files:**
- Modify: `packages/core/src/resolver-service.ts`
- Modify: `packages/resolver/src/sources/types.ts`
- Create: `packages/core/src/resolver-health.integration.test.ts`

**Steps:**
1. Add failing fake-source tests proving one request, cancellation, timeout, and
   no cache/catalog mutation.
2. Probe built-in HTTP with HEAD or bounded GET if HEAD unsupported; JSON/GitHub
   catalog by validated index request; FTP/SFTP/WebDAV by root listing; SCP/HTTP
   template by a configured test module only, otherwise configuration-degraded.
3. Do not log response bodies. Store only bounded status/fingerprint metadata.
4. Run tests and commit `feat(resolver): run bounded health probes`.

### Task 3: Add API and opt-in scheduler

**Files:**
- Modify: `packages/core/src/api/engine-api.ts`
- Modify: `packages/core/src/bridge.ts`
- Modify: `packages/core/src/proxy.ts`
- Modify: `packages/core/src/db/resolver-store.ts`
- Test: `packages/core/src/resolver-engine.test.ts`

**Steps:**
1. Add `resolver.health.summary/history/check/cancel/updateSchedule`.
2. Test restart persistence, due scheduling, concurrency 2, global pause,
   per-source pause, no network while global switch is off, and stale event
   rejection.
3. A process stop during a probe marks it uncertain; startup does not
   immediately retry unless still due and scheduled checks remain enabled.
4. Run tests and commit `feat(core): schedule resolver health checks`.

### Task 4: Build the health dashboard

**Files:**
- Modify: `packages/app/src/screens/SettingsScreen.tsx`
- Create: `packages/app/src/components/ResolverHealthDashboard.tsx`
- Create: `packages/app/src/resolver-health-ui.test.ts`
- Modify: `packages/app/src/command-palette.ts`

**Steps:**
1. Add failing tests for never-checked, queued/updating/confirmed/uncertain,
   manual all/one checks, schedule drafts, rollback, cancellation, filtering,
   and empty source prerequisite.
2. Add Resolver health under Settings Sources. If no source exists, explain and
   offer Create source in context; auto-select the new source.
3. Rows show confirmed state, current transient state, latency, stage, last/next
   check, and remediation. Detail history is scrollable.
4. Add settings for global enable, interval, concurrency (1–4), and per-source
   override. Enabling requires a network-access confirmation.
5. Commands: Check selected source, Check all enabled sources, Cancel checks,
   Open health history, Enable/disable scheduled checks.
6. Run tests and commit `feat(app): add resolver health dashboard`.

### Task 5: Final validation

```bash
rtk pnpm vitest run packages/core/src/resolver-health.test.ts packages/core/src/resolver-health.integration.test.ts packages/app/src/resolver-health-ui.test.ts
rtk pnpm typecheck
rtk pnpm lint
rtk pnpm test
```

Validate the remote fixture from plan 06 with healthy, auth failure, rotated
host key, TLS error, timeout, and disconnect-uncertain cases. Perform responsive,
RTL, hostile-theme, accessibility, Android capability, smaller-model, and parent
reviews. Commit `test(resolver): verify health monitoring`.

## Acceptance criteria

- A fresh install emits zero health traffic.
- Health checks cannot mutate active catalog/cache contents.
- Transient state never erases the last authoritative result.
- Every failure identifies a bounded stage and remediation without leaking
  credentials or bodies.

