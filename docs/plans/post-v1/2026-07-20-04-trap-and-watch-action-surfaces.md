# Trap and Watch Action Surfaces Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Let users safely configure, preview, observe, and operate the automation actions delivered by plan 03 from trap rules and watch thresholds.

**Architecture:** Build one reusable action-list editor and run-history model used by Traps and Tools. The UI edits local drafts, validates through the engine, and saves with revision-based optimistic concurrency. Capability and authorization gates are rendered per action without blanking the rest of a rule.

**Tech Stack:** React Native/Web, TypeScript, Zustand, EngineAPI automation endpoints, Vitest.

---

**Dependencies:** Plans 02 and 03.

### Task 1: Add pure draft and status models

**Files:**
- Create: `packages/app/src/automation/action-draft.ts`
- Create: `packages/app/src/automation/action-draft.test.ts`
- Create: `packages/app/src/automation/run-status.ts`
- Create: `packages/app/src/automation/run-status.test.ts`

**Step 1: Write failing tests**

Cover add/remove/reorder, per-kind defaults, immutable confirmed snapshot,
dirty-state detection, server validation mapping by action ID, duplicate-ID
rejection, legacy-ID migration, reorder identity round-trip, capability
messages, stale save response rejection, and run-state labels.

**Step 2: Run red**

```bash
rtk pnpm vitest run packages/app/src/automation
```

Expected: modules missing.

**Step 3: Implement models**

Each draft action gets the engine contract's immutable UUID when created and
preserves it across reorder/edit/save round-trips. Model state:

```ts
interface RemoteDraft<T> {
  confirmed: T;
  draft: T;
  revision: number;
  saveState: 'idle' | 'queued' | 'updating' | 'success' | 'error' | 'uncertain';
  error?: string;
}
```

An authoritative conflict restores neither side automatically: show server
confirmed and user draft together with Reload and Reapply choices.

**Step 4: Run green and commit**

```bash
rtk pnpm vitest run packages/app/src/automation
rtk git add packages/app/src/automation
rtk git commit -m "feat(app): model automation action drafts"
```

### Task 2: Build the shared action editor

**Files:**
- Create: `packages/app/src/components/AutomationActionEditor.tsx`
- Create: `packages/app/src/components/AutomationActionCard.tsx`
- Create: `packages/app/src/components/AutomationTemplatePreview.tsx`
- Create: `packages/app/src/automation-action-editor.test.ts`
- Modify: `packages/app/src/index.ts`

**Step 1: Write behavioral tests**

Assert keyboard/pointer/touch reorder, collapsed summaries, duplicate action,
per-kind validation, capability/authorization gate, create/select profile in
context, preview output, accessible labels, and scroll reach at compact width.

**Step 2: Implement cards**

Provide editors:

- notification: title/body templates;
- sound: configured sound and repeat count;
- email: SMTP profile, recipients, subject/body;
- forward: saved agent and trap/inform;
- command: admin template and argument values;
- shell: appliance-admin-only saved script and environment inputs.

Profiles can be selected or created without leaving the dependent page; newly
created profiles are auto-selected. Never display stored secret values.

**Step 3: Implement preview/test**

Preview uses a synthetic trigger chosen by kind and the authoritative engine
renderer. Test actions are clearly marked manual, require confirmation for
email/forward/commands, and create audited test runs.

**Step 4: Run tests and commit**

```bash
rtk pnpm vitest run packages/app/src/automation-action-editor.test.ts
rtk git add packages/app/src
rtk git commit -m "feat(app): add shared automation action editor"
```

### Task 3: Integrate trap rule editing

**Files:**
- Modify: `packages/app/src/screens/TrapsScreen.tsx`
- Create: `packages/app/src/trap-rule-actions.test.ts`
- Modify: `packages/app/src/command-palette.ts`
- Modify: `packages/app/src/command-palette.test.ts`

**Step 1: Add failing tests**

Cover existing legacy rule migration notice, action editor visibility, local
draft preservation on validation failure, revision conflict, enabled/disabled
rules, rule duplication, preview against a selected stored trap, and unavailable
action explanations.

**Step 2: Implement**

Keep severity/color and conditions in the same rule dialog. Display ordered
actions after conditions. Saving a rule requires engine validation; unsupported
actions may remain in a disabled draft but cannot enable the rule.

**Step 3: Add commands**

Register New trap rule, Edit selected trap rule, Duplicate, Enable/disable,
Preview against selected trap, and Open matching action runs.

**Step 4: Validate**

```bash
rtk pnpm vitest run packages/app/src/trap-rule-actions.test.ts packages/app/src/command-palette.test.ts
```

**Step 5: Commit**

```bash
rtk git add packages/app/src
rtk git commit -m "feat(traps): configure automation actions"
```

### Task 4: Integrate watch transition actions

**Files:**
- Modify: `packages/app/src/screens/ToolsScreen.tsx`
- Create: `packages/app/src/watch-actions.test.ts`
- Modify: `packages/core/src/api/engine-api.ts`
- Modify: `packages/core/src/tools/service.ts`
- Test: `packages/core/src/tools/service.test.ts`

**Step 1: Extend watch contract**

Add separate ordered `onEnterActions` and `onClearActions`; both default empty.
Migration preserves existing threshold watches. A watch without an operator and
threshold cannot save actions.

**Step 2: Test edge-triggered behavior**

Prove enter actions run once on false→true and clear actions once on true→false,
including restart with persisted breach state. Missing/NaN samples do not clear
or retrigger.

**Step 3: Add the editor**

The watch dialog exposes Enter breach and Clear breach tabs. It reuses the
shared editor and lets the user create/select the required poll series in
context. Newly created series is auto-selected.

**Step 4: Add commands**

Register Create watch, Edit selected watch, Test threshold with current sample,
Pause/resume related poll, and Open watch action runs.

**Step 5: Test and commit**

```bash
rtk pnpm vitest run packages/core/src/tools/service.test.ts packages/app/src/watch-actions.test.ts packages/app/src/command-palette.test.ts
rtk git add packages/core/src packages/app/src
rtk git commit -m "feat(tools): add watch transition actions"
```

### Task 5: Build run history and operational controls

**Files:**
- Create: `packages/app/src/components/AutomationRunHistory.tsx`
- Create: `packages/app/src/automation-run-history.test.ts`
- Modify: `packages/app/src/screens/TrapsScreen.tsx`
- Modify: `packages/app/src/screens/ToolsScreen.tsx`
- Modify: `packages/app/src/AppRoot.tsx`

**Step 1: Test remote event ordering**

Feed queued/running/success events out of order and prove lower revisions are
ignored. Disconnect after running must show uncertain until status reconciliation.

**Step 2: Implement history**

Filters: state, action kind, trigger kind, rule/watch, time range, and test runs.
Rows show trigger, action summary, attempts, timestamps, duration, redacted
output, error phase, and retry linkage. Long output uses a scrollable detail
pane; it never expands the page beyond reach.

**Step 3: Add operations**

Cancel is available only for queued/running cancellable work. Retry requires
confirmation and creates a linked run. Pause/resume queue is capability- and
authorization-gated. All operations preserve confirmed state on rejection.

**Step 4: Test and commit**

```bash
rtk pnpm vitest run packages/app/src/automation-run-history.test.ts
rtk git add packages/app/src
rtk git commit -m "feat(app): operate automation run history"
```

### Task 6: Settings, responsive, accessibility, and final gates

**Files:**
- Modify: `packages/app/src/screens/SettingsScreen.tsx`
- Modify: `packages/app/src/settings-navigation.ts`
- Create: `dev/audit/automation-ui-smoke.py`
- Create: `docs/audits/post-v1-automation-ui.md`

**Step 1: Complete Settings**

Add Automation section navigation to queue/profile controls delivered by plan
03. In shared local UI, show appliance-only shell configuration as unavailable
with an appliance-admin alternative, not a dead toggle.

**Step 2: Browser validation**

At phone/tablet/desktop sizes validate create/edit/reorder/preview/history for a
trap rule and watch. Exercise email/command capability gates. Check keyboard,
touch, screen reader, 130% text, hostile themes, Arabic RTL, and reduced motion.

**Step 3: Android validation**

Verify notification/sound actions where supported and explicit email/forward/
command limitations. Background delivery itself is plan 18.

**Step 4: Final automated gates**

```bash
rtk pnpm vitest run packages/app/src/automation packages/app/src/trap-rule-actions.test.ts packages/app/src/watch-actions.test.ts packages/core/src/tools/service.test.ts
rtk pnpm typecheck
rtk pnpm lint
rtk pnpm test
rtk pnpm build:desktop
```

**Step 5: Smaller-model audit, parent review, and commit**

```bash
rtk git add packages/app packages/core dev/audit docs/audits
rtk git diff --cached --check
rtk git commit -m "test(automation): verify rule action workflows"
```

## Acceptance criteria

- Trap and watch editors use one action model and preserve confirmed/draft state.
- Every prerequisite can be created or selected in context.
- Run history accurately reconciles queued, updating, success, error, and
  uncertain remote states.
- Every keyboard-suitable interaction is discoverable in the Command Palette.
- Compact/medium/expanded, Arabic, hostile-theme, accessibility, Android, and
  full repository gates pass.
