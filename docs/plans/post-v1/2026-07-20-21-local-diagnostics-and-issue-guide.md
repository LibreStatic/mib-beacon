# Local Diagnostics and GitHub Issue Guide Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Produce a user-reviewed, aggressively redacted local diagnostic bundle and a guided GitHub issue workflow without automatic telemetry or upload.

**Architecture:** Diagnostic collectors return typed sections to a central redaction pipeline. The engine builds a manifest and preview first; the user selects sections and confirms export. Bundles are deterministic ZIP files written locally/chunk-downloaded, and the issue guide copies a short template plus directs the user to attach the bundle manually.

**Tech Stack:** TypeScript, existing logs/capabilities/export chunks, ZIP, SHA-256, Vitest, React Native/Web.

---

**Dependencies:** Plans 01 and 02. Appliance-specific collectors may be added
after plan 15 without changing the local bundle schema.

## Bundle schema

```text
mib-beacon-diagnostics-<timestamp>/
  manifest.json
  summary.md
  system.json
  capabilities.json
  settings-redacted.json
  logs-redacted.ndjson
  database-summary.json
  runtime-history.json
  user-note.txt            # only when entered
```

No raw database, secret file, MIB payload, packet payload, SNMP credential,
automation command/script, arbitrary source body, tenant content, or automatic
network probe is included.

### Task 1: Build structured redaction

**Files:**
- Create: `packages/core/src/diagnostics/redaction.ts`
- Create: `packages/core/src/diagnostics/redaction.test.ts`
- Create: `packages/core/src/diagnostics/canary-fixtures.ts`

**Steps:**
1. Seed canaries in keys/values/URLs/headers/errors/stack traces/IPv4/IPv6/MAC/
   hostnames/paths/usernames/community/auth/priv/password/token/cookie/private
   key/command/script fields.
2. Redaction is allowlist-first for structured objects and defense-in-depth
   pattern replacement for strings. Replace with stable category markers, not
   reversible hashes.
3. By default anonymize network identifiers and filesystem usernames/paths.
   Provide opt-in per category in the preview, never a global “disable redaction.”
4. Add a final byte-level canary scan that aborts export if any original secret
   appears.
5. Run tests and commit `feat(diagnostics): redact sensitive support data`.

### Task 2: Add bounded collectors

**Files:**
- Create: `packages/core/src/diagnostics/collectors.ts`
- Create: `packages/core/src/diagnostics/collectors.test.ts`
- Modify: `packages/core/src/logs.ts`
- Modify: `packages/core/src/engine.ts`

**Steps:**
1. Collect app/runtime versions, host/capabilities, redacted effective settings,
   schema versions/table counts, cache/queue/runtime summaries, last 2,000 logs,
   recent errors, and background gaps.
2. Each collector has timeout and maximum bytes; failure becomes a section
   diagnostic and does not prevent previewing other sections.
3. Never collect MIB source/description, trap varbind values, query values,
   credentials, action output, or live network results.
4. Define and test a bounded collector-extension interface, but do not implement
   an appliance collector in this local plan. Plan 15 owns the authorized
   appliance adapter and must return aggregates without cross-tenant names or
   content.
5. Test and commit `feat(diagnostics): collect bounded support summaries`.

### Task 3: Build preview, manifest, and bundle service

**Files:**
- Create: `packages/core/src/diagnostics/service.ts`
- Create: `packages/core/src/diagnostics/service.test.ts`
- Modify: `packages/core/src/api/engine-api.ts`
- Modify: `packages/core/src/bridge.ts`
- Modify: `packages/core/src/proxy.ts`

**Steps:**
1. Add `diagnostics.preview`, `diagnostics.create`, chunked `read`, and `dispose`.
2. Preview lists section, included fields/categories, estimated bytes, redaction
   counts, collector errors, and warnings. It contains no unredacted values.
3. Create requires the exact preview revision and selected sections. Recollect
   under that request, redact, scan, sort entries, normalize timestamps where
   deterministic, hash each file, then write manifest/ZIP atomically.
4. Lost create response reconciles by artifact ID/status; never starts a second
   collection automatically.
5. Test size cap/cancel/failure/temp cleanup and commit
   `feat(core): export local diagnostic bundles`.

### Task 4: Build Diagnostics UI and Settings

**Files:**
- Modify: `packages/app/src/screens/SettingsScreen.tsx`
- Create: `packages/app/src/components/DiagnosticsExport.tsx`
- Create: `packages/app/src/diagnostics-export.test.ts`
- Modify: `packages/app/src/command-palette.ts`

**Steps:**
1. Settings Support/diagnostics section states “No automatic telemetry or
   upload.” It shows collectors, redaction defaults, retention/temp status, and
   Create bundle.
2. Preview lets users inspect every output file as redacted text, include/exclude
   optional sections, opt in to identifier categories, and enter a user note.
3. Show queued/updating/success/error/uncertain and last-confirmed preview.
   Download/share failures do not regenerate the bundle.
4. Commands: Open diagnostics, Preview bundle, Export bundle, Copy issue
   template, Open issue guide.
5. Test and commit `feat(app): add local diagnostic export`.

### Task 5: Add guided GitHub issue flow

**Files:**
- Modify: `.github/ISSUE_TEMPLATE/bug_report.yml`
- Create: `docs/REPORTING-BUGS.md`
- Create: `packages/app/src/issue-guide.ts`
- Create: `packages/app/src/issue-guide.test.ts`

**Steps:**
1. Generate a short Markdown template containing app/runtime versions,
   reproduction placeholders, bundle filename/hash, and explicit attachment
   instruction. Do not place bundle/log contents in a URL.
2. Open the canonical repository issue URL only after user action. Copy template
   separately and explain GitHub account/public visibility.
3. Issue template tells users to review the bundle and never attach credentials,
   private MIB licenses, or sensitive packet data.
4. Test URL/template/redaction and commit `docs: guide private diagnostic reports`.

### Task 6: Privacy and acceptance

Run:

```bash
rtk pnpm vitest run packages/core/src/diagnostics packages/app/src/diagnostics-export.test.ts packages/app/src/issue-guide.test.ts
rtk pnpm typecheck
rtk pnpm lint
rtk pnpm test
```

Generate a bundle from a canary-filled fixture and recursively scan decompressed
bytes. Validate download/share on desktop, browser, Android; phone/tablet/
desktop, Arabic, themes, accessibility. Run smaller-model privacy audit and
parent review. Commit `test(diagnostics): prove bundle redaction`.

## Acceptance criteria

- No automatic collection, transmission, telemetry endpoint, or background
  upload exists.
- User previews and selects exact redacted content before export.
- Canary secrets/identifiers cannot survive the final bundle scan.
- GitHub issue creation is guided but manual and never URL-embeds the bundle.
