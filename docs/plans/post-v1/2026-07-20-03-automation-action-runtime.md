# Automation Action Runtime Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Execute trap and watch actions through one durable, auditable, bounded queue supporting notification, sound, email, forwarding, direct commands, and separately gated shell scripts.

**Architecture:** Rules enqueue immutable action-run snapshots in SQLite inside the same transaction that records the triggering state. A single scheduler leases due work, invokes capability-specific executors, persists every transition, and reconciles uncertain outcomes. Executors depend on narrow transport interfaces and never receive unrestricted engine/database access.

**Tech Stack:** TypeScript, SQLite, Vitest, Node child processes, Nodemailer SMTP transport, existing SNMP notification sender, SecretStore.

---

**Dependencies:** Plan 01.

## Locked behavior

Add to `packages/core/src/api/engine-api.ts`:

```ts
export type AutomationTrigger =
  | { kind: 'trap-rule'; trapId: string; ruleId: string }
  | { kind: 'watch-transition'; watchId: string; transition: 'entered' | 'cleared' };

type AutomationActionBase = { id: string };

export type AutomationAction = AutomationActionBase &
  (
    | { kind: 'notify'; titleTemplate: string; bodyTemplate: string }
    | { kind: 'sound'; soundId: string; repeat: 1 | 2 | 3 }
    | { kind: 'email'; profileId: string; to: string[]; subjectTemplate: string; bodyTemplate: string }
    | { kind: 'forward-trap'; agentId: string; mode: 'trap' | 'inform' }
    | { kind: 'command'; templateId: string; arguments: Record<string, string> }
    | { kind: 'shell'; scriptId: string; arguments: Record<string, string> }
  );

export type AutomationRunState =
  | 'queued'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'uncertain'
  | 'cancelled';
```

Rules store ordered `AutomationAction[]`. `id` is an immutable UUID generated
once when an action is added, round-tripped by EngineAPI, and retained across
reorder and edits. Migration assigns IDs transactionally to legacy actions;
duplicate IDs in one rule are rejected. An action run stores the action ID and
fully rendered, redacted snapshot used for execution so later edits cannot
change history.

Retry policy:

- notification and sound: at most once, never retried automatically;
- direct command and shell: never automatically retried because side effects may
  already have occurred;
- email and trap/inform forwarding: maximum three attempts with capped
  exponential delays of 5s, 30s, and 120s;
- timeout/disconnect after a potentially accepted side effect becomes
  `uncertain`, not `failed`;
- the operator may retry a terminal run manually, creating a new run linked by
  `retryOfRunId`.

### Task 1: Replace reserved trap action fields with versioned actions

**Files:**
- Modify: `packages/core/src/api/engine-api.ts`
- Modify: `packages/core/src/traps/rules.ts`
- Modify: `packages/core/src/db/trap-store.ts`
- Modify: `packages/core/src/db/migrate.ts`
- Test: `packages/core/src/db/migrate.test.ts`
- Test: `packages/core/src/traps/rules.test.ts`

**Step 1: Add failing migration/compatibility tests**

Seed a v1 `actions_json` containing `notify`, `sound`, `exec`, and `forward`.
Assert migration produces an ordered version-2 action list without losing
severity/color, assigns one unique UUID per action transactionally, and retains
those persisted IDs across restart/reorder. Reject duplicate IDs in a version-2
rule. Malformed legacy JSON must disable only the invalid action and surface a
diagnostic, not drop the rule.

**Step 2: Run red**

```bash
rtk pnpm vitest run packages/core/src/db/migrate.test.ts packages/core/src/traps/rules.test.ts
```

**Step 3: Implement versioned action serialization**

Use `{ version: 2, severity?, color?, actions: AutomationAction[] }`. Map legacy
`exec.command` to a disabled/import-required command draft because it lacks a
template ID; never execute legacy command text automatically.

**Step 4: Run green and commit**

```bash
rtk pnpm vitest run packages/core/src/db/migrate.test.ts packages/core/src/traps/rules.test.ts
rtk git add packages/core/src
rtk git commit -m "feat(core): version automation action definitions"
```

### Task 2: Add queue, leases, audit history, and recovery

**Files:**
- Create: `packages/core/src/automation/types.ts`
- Create: `packages/core/src/automation/store.ts`
- Create: `packages/core/src/automation/store.test.ts`
- Modify: `packages/core/src/db/migrate.ts`
- Modify: `packages/core/src/db/migrate.test.ts`

**Step 1: Write the store tests**

Cover atomic enqueue, FIFO ordering within trigger/action ordinal, bounded global
concurrency, per-rule rate limit, lease acquisition, lease expiry to `uncertain`,
restart recovery, retry linkage, cancellation before lease, retention pruning,
and redacted audit export.

**Step 2: Define tables**

Create:

- `automation_profiles` for SMTP, command templates, shell scripts, and sound
  metadata; secrets remain references;
- `automation_runs` for trigger/action snapshots, state, attempt, lease owner,
  lease expiry, timestamps, error code/message, retry linkage, and output
  summary;
- `automation_events` append-only transition audit;
- indexes on `(state,next_attempt_at)`, trigger, rule/watch, and creation time.

Use a new schema migration. Never edit an already-released migration.

**Step 3: Implement transitions**

All transitions use compare-and-set SQL (`WHERE state = ? AND revision = ?`) and
increment a revision. Illegal transitions throw `AUTOMATION_STATE_CONFLICT`.

**Step 4: Run and commit**

```bash
rtk pnpm vitest run packages/core/src/automation/store.test.ts packages/core/src/db/migrate.test.ts
rtk git add packages/core/src
rtk git commit -m "feat(core): persist automation action runs"
```

### Task 3: Build the scheduler and template renderer

**Files:**
- Create: `packages/core/src/automation/templates.ts`
- Create: `packages/core/src/automation/templates.test.ts`
- Create: `packages/core/src/automation/scheduler.ts`
- Create: `packages/core/src/automation/scheduler.test.ts`
- Modify: `packages/core/src/engine.ts`

**Step 1: Test safe interpolation**

Allow only documented fields from the trigger snapshot, for example
`{{trap.sourceAddress}}`, `{{trap.oid}}`, `{{watch.name}}`, and
`{{watch.value}}`. Unknown fields fail preview/save. Values are data:

- command values become individual argv entries;
- shell values are provided through environment variables, never substituted
  into script text;
- email values are plain text;
- headers/addresses use dedicated validators.

**Step 2: Test scheduling**

Use a fake clock/executor. Prove concurrency, rate limits, retry timing, graceful
shutdown, `uncertain` recovery, and stale completion rejection.

**Step 3: Implement scheduler lifecycle**

Start after migrations, stop accepting work during shutdown, allow bounded
in-flight completion, then mark unfinished leases uncertain. Use one scheduler
instance per engine/tenant.

**Step 4: Run and commit**

```bash
rtk pnpm vitest run packages/core/src/automation/templates.test.ts packages/core/src/automation/scheduler.test.ts
rtk git add packages/core/src
rtk git commit -m "feat(core): schedule bounded automation actions"
```

### Task 4: Implement notification, sound, email, and forwarding executors

**Files:**
- Create: `packages/core/src/automation/executors.ts`
- Create: `packages/core/src/automation/executors.test.ts`
- Modify: `packages/transport/src/types.ts`
- Create: `packages/transport/src/node/email.ts`
- Create: `packages/transport/src/node/email.test.ts`
- Modify: `packages/core/src/engine.ts`
- Modify: `packages/core/src/snmp/session.ts`

**Step 1: Add narrow transport interfaces**

Define optional `notifications`, `sounds`, and `email` capabilities. SMTP sends
through a profile whose password is read from SecretStore only at execution.
Transport errors return structured delivery phase: connect, TLS, auth, accepted,
or unknown.

**Step 2: Add executor tests**

Assert capability rejection before enqueue/save, secret redaction, SMTP TLS
defaults, no credential logging, forwarding through a saved agent profile,
inform acknowledgement handling, and uncertain classification after acceptance.

**Step 3: Implement**

Use Nodemailer's SMTP transport on Node hosts. Require TLS verification; allow a
custom CA reference but never a global verification bypass. Reuse
`traps.send()` for forwarding and preserve original varbinds/source metadata in
an added enterprise varbind rather than spoofing the network source.

**Step 4: Run and commit**

```bash
rtk pnpm vitest run packages/core/src/automation/executors.test.ts packages/transport/src/node/email.test.ts
rtk git add packages/core packages/transport package.json pnpm-lock.yaml
rtk git commit -m "feat(core): execute notification and delivery actions"
```

### Task 5: Implement direct-command and shell tiers

**Files:**
- Modify: `packages/transport/src/types.ts`
- Modify: `packages/transport/src/node/commands.ts`
- Create: `packages/transport/src/node/commands.test.ts`
- Create: `packages/core/src/automation/command-policy.ts`
- Create: `packages/core/src/automation/command-policy.test.ts`

**Step 1: Write policy tests**

Prove:

- direct execution uses executable plus argv with `shell: false`;
- templates allowlisted by an administrator are the default;
- arbitrary executable paths require the appliance-wide direct-action switch;
- shell scripts require a separate switch and appliance-admin authorship;
- neither tier accepts secrets in arguments or script text;
- environment is allowlisted, working directory is dedicated and non-writable
  except for an isolated temp directory;
- timeout, output byte cap, process-tree termination, concurrency, and executable
  resolution are enforced;
- shell scripts cannot be created or enabled from desktop/mobile local UI.

**Step 2: Extend `CommandRunner`**

Add explicit `kind: 'direct' | 'shell'`, `cwd`, allowlisted `env`, timeout,
maximum output bytes, and a result containing redacted stdout/stderr summaries.
On POSIX shell uses `/bin/sh` only; on Windows it uses PowerShell 7 if configured
and otherwise reports capability unavailable. Never select a shell implicitly.

**Step 3: Implement and test**

```bash
rtk pnpm vitest run packages/transport/src/node/commands.test.ts packages/core/src/automation/command-policy.test.ts
```

**Step 4: Commit**

```bash
rtk git add packages/transport/src packages/core/src
rtk git commit -m "feat(core): enforce command action tiers"
```

### Task 6: Wire triggers and the Automation API

**Files:**
- Modify: `packages/core/src/api/engine-api.ts`
- Modify: `packages/core/src/client.ts`
- Modify: `packages/core/src/bridge.ts`
- Modify: `packages/core/src/proxy.ts`
- Modify: `packages/core/src/events.ts`
- Modify: `packages/core/src/engine.ts`
- Modify: `packages/core/src/tools/service.ts`
- Test: `packages/core/src/notifications.test.ts`
- Test: `packages/core/src/tools/service.test.ts`

**Step 1: Add API tests**

Add `automation.profiles`, `automation.runs`, `automation.preview`,
`automation.retry`, and `automation.cancel`. Add `automation` event channel.
Prove bridge/proxy parity.

**Step 2: Enqueue at authoritative transitions**

Trap matches enqueue after the trap record exists. Watches enqueue only when
entering or clearing breach, not on every sample. Persist trigger and runs in one
transaction where the current store boundaries permit; otherwise add an outbox
row in the source transaction and promote it idempotently.

**Step 3: Run integration tests**

```bash
rtk pnpm vitest run packages/core/src/notifications.test.ts packages/core/src/tools/service.test.ts packages/core/src/bridge.test.ts packages/core/src/proxy.test.ts
```

**Step 4: Commit**

```bash
rtk git add packages/core/src
rtk git commit -m "feat(core): connect trap and watch automation"
```

### Task 7: Settings, operational safety, and final validation

**Files:**
- Modify: `packages/app/src/screens/SettingsScreen.tsx`
- Modify: `packages/app/src/command-palette.ts`
- Create: `packages/app/src/automation-settings.test.ts`
- Create: `docs/SECURITY-AUTOMATION.md`

**Step 1: Add Settings**

Expose queue concurrency, retention, SMTP profiles/test, sound selection, direct
template management, rate limits, and capability explanations. Appliance-only
shell enablement belongs in appliance administration, not the shared local
Settings screen. Defaults: concurrency 4, per-rule 10/minute, retention 30 days,
direct arbitrary off, shell off.

**Step 2: Add commands**

Register Open automation history, Pause/resume queue, Test selected profile,
Retry run, and Cancel queued run. Destructive/retry actions require confirmation.

**Step 3: Final gates**

```bash
rtk pnpm vitest run packages/core/src/automation packages/transport/src/node/commands.test.ts packages/app/src/automation-settings.test.ts
rtk pnpm typecheck
rtk pnpm lint
rtk pnpm test
rtk pnpm build:desktop
```

Perform responsive/browser checks, Node-host integration fixtures, hostile-theme
accessibility checks, smaller-model audit, and parent review.

**Step 4: Commit**

```bash
rtk git add packages apps docs package.json pnpm-lock.yaml
rtk git diff --cached --check
rtk git commit -m "docs(automation): document and validate action safety"
```

## Acceptance criteria

- Triggered actions survive restart and never execute stale edited definitions.
- State transitions, uncertain outcomes, retries, and operator actions are fully
  auditable.
- Mobile/unsupported hosts gate executors before save/enqueue.
- Command and shell tiers cannot be enabled accidentally or bypass argv/secret
  safety.
- Trap/watch integration, bridge parity, restart recovery, Settings, commands,
  and full gates pass.
