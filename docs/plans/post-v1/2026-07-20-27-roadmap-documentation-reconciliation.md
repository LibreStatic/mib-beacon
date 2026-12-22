# Roadmap Documentation Reconciliation Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Reconcile public and internal roadmap documentation with implemented post-v1 evidence without overstating external publication or platform validation.

**Architecture:** Build a machine-checked feature/evidence inventory from this directory and current source/tests. Update README, product vision, completion audit, old plan deferrals, design, release checklist, security, and install docs in one evidence-driven pass. Status categories remain separate.

**Tech Stack:** Markdown, TypeScript/Vitest source audits, Prettier, link checking.

---

**Dependencies:** Run only for plans actually implemented. It is valid to execute
this plan incrementally after a release wave; never mark an unexecuted plan done.

## Status categories

- `implemented`: code and required local tests/evidence complete.
- `partial`: some local code and tests exist, and local work remains.
- `platform-evidence-pending`: implementation complete but a named real platform
  check remains.
- `external-gated`: account, credentials, moderation, store, or hosted evidence.
- `post-v1-pending`: implementation has not started.
- `intentionally-excluded`: a deliberate non-feature with rationale.

### Task 1: Generate a traceability inventory

**Files:**
- Create: `dev/audit/post-v1-traceability.mjs`
- Create: `tests/post-v1-traceability.test.ts`
- Read: `docs/plans/post-v1/README.md`
- Read: every implemented post-v1 plan and commit/test evidence

**Steps:**
1. Parse the declaration traceability table and require every linked plan file.
2. Add a maintained evidence map with plan, current status, key source/tests,
   local validation, platform evidence, external gates, and completion commit.
3. Test no duplicate primary owner, missing declaration, impossible status
   combination, or `implemented` without evidence paths.
4. Run red before filling evidence, then green. Commit
   `test(docs): audit post-v1 traceability`.

### Task 2: Update authoritative completion documents

**Files:**
- Modify: `docs/plans/COMPLETION-AUDIT.md`
- Modify: `docs/plans/README.md`
- Modify: each affected legacy plan under `docs/plans/`

**Steps:**
1. Add post-v1 rows with links to source/tests/audits and exact remaining gates.
2. Replace stale `Out of scope` statements only when the feature is implemented;
   preserve history with a concise implementation note/date/plan link.
3. Do not rewrite checked v1 history or call external-gated publication complete.
4. Run traceability tests and commit `docs(plans): record post-v1 evidence`.

### Task 3: Update product and architecture documents

**Files:**
- Modify: `README.md`
- Modify: `docs/plans/00-product-vision.md`
- Modify: `DESIGN.md`
- Modify: `SECURITY.md`

**Steps:**
1. README matrix separates intended scope, implemented feature, post-v1 pending,
   and store/platform evidence. Remove `post-v1` only for delivered rows.
2. Product vision links to current detailed plans/evidence and keeps explicit
   exclusions.
3. DESIGN documents capabilities, automation queue, appliance control/tenant
   workers/API, daemon/tray, Android foreground runtime, CLI backends, i18n, and
   new security boundaries only when implemented.
4. SECURITY covers command/shell tiers, auth/RBAC, tenant isolation, resolver/
   packs, diagnostics, local IPC, and reporting.
5. Commit `docs: reconcile post-v1 architecture and scope`.

### Task 4: Update release/install documentation

**Files:**
- Modify: `docs/RELEASE-CHECKLIST.md`
- Modify: `docs/RELEASE-CREDENTIALS.md`
- Modify: `docs/APPLIANCE-DEPLOYMENT.md`
- Modify: `docs/DESKTOP-DAEMON.md`
- Modify: `docs/CLI.md`
- Modify: `docs/INSTALL-APT.md`
- Modify: `docs/INSTALL-COPR.md`
- Modify: `docs/INSTALL-SNAP.md`
- Modify: `docs/INSTALL-WINGET.md`
- Modify: `docs/INSTALL-HOMEBREW.md`
- Modify: `docs/GOOGLE-PLAY-RELEASE.md`
- Modify: `docs/APP-STORE-RELEASE.md`
- Modify: `CONTRIBUTING.md`

**Steps:**
1. Add only verified install commands/public URLs. Keep locally prepared but
   unaccepted catalog/store work marked external-gated.
2. Separate signed-build capability from credentials and live publication.
3. Document appliance, daemon, CLI, Android/iOS platform differences and
   supported upgrade/backup paths.
4. Contributor guide links plan execution contract and evidence requirements.
5. Commit `docs(release): reconcile distribution status`.

### Task 5: Link, format, terminology, and claim audit

**Files:**
- Modify: `.github/workflows/ci.yml`
- Modify: `package.json`
- Fix: documentation files identified by checks

**Steps:**
1. Add/extend Markdown formatting, local-link/anchor, source-path, feature-status,
   and forbidden-stale-claim checks.
2. Search for stale strings: `No authentication`, `English-only`, `post-v1`,
   `headless mode is post-v1`, unsupported store claims, old package names, and
   automatic telemetry implications. Review each match; do not blind replace.
3. Verify third-party product names remain only for current comparison,
   protocol/format, or necessary implementation references.
4. Run:

```bash
rtk prettier --check README.md DESIGN.md SECURITY.md CONTRIBUTING.md docs
rtk pnpm vitest run tests/post-v1-traceability.test.ts tests/release-identity.test.ts
rtk pnpm verify:release-metadata
rtk git diff --check
```

5. Run smaller-model documentation/claim audit and independent parent review.
   Commit `test(docs): verify post-v1 claims and links`.

## Acceptance criteria

- Every deferred declaration has one honest current status and evidence owner.
- README scope, completion audit, old plans, DESIGN, security, and release docs
  do not contradict one another.
- External/platform gates remain named and are never reported as implementation
  failures or completed publication without evidence.
- CI prevents missing plan links and the most dangerous stale claims.
