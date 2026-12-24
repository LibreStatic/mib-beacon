# MIB Source Workspace and Semantic Diff Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Let users safely inspect, edit, validate, compare, save, reload, undo, and export MIB source without allowing invalid drafts to replace the active catalog.

**Architecture:** Store workspace documents and immutable revisions on the engine host. Parse drafts in an isolated preview catalog and produce structural diagnostics/diffs without mutating loaded modules. Browser/Electron use CodeMirror 6; native uses a bounded monospace editor for small documents and explains the desktop/appliance alternative for large files.

**Tech Stack:** TypeScript, SQLite, existing SMI parser/catalog, CodeMirror 6 on web, React Native TextInput on native, Vitest.

---

**Dependencies:** Plans 01 and 02.

**Non-goals:** Visual ASN.1 generation, silently repairing syntax, editing
third-party cache files in place, or making an invalid draft active.

## Locked data model

```ts
export interface MibWorkspaceDocument {
  id: string;
  moduleName?: string;
  title: string;
  source: 'catalog-clone' | 'upload' | 'blank';
  baseModuleHash?: string;
  confirmedRevision: number;
  draftRevision: number;
  dirty: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface MibSemanticDiff {
  beforeModule?: string;
  afterModule?: string;
  symbols: Array<{
    key: string;
    kind: 'added' | 'removed' | 'changed' | 'unchanged';
    changes: Array<{
      field: 'oid' | 'syntax' | 'access' | 'status' | 'description' | 'indexes' | 'augments' | 'enum' | 'range';
      before?: unknown;
      after?: unknown;
    }>;
  }>;
}
```

### Task 1: Persist documents and immutable revisions

**Files:**
- Modify: `packages/core/src/db/migrate.ts`
- Modify: `packages/core/src/db/migrate.test.ts`
- Create: `packages/core/src/db/mib-workspace-store.ts`
- Create: `packages/core/src/db/mib-workspace-store.test.ts`

**Steps:**
1. Write failing tests for create/clone, autosave draft, compare-and-set revision,
   undo, delete, restart recovery, and 30-revision pruning.
2. Run `rtk pnpm vitest run packages/core/src/db/mib-workspace-store.test.ts packages/core/src/db/migrate.test.ts`; expect missing tables/module.
3. Add `mib_workspace_documents` and `mib_workspace_revisions`. Store UTF-8 text,
   SHA-256, origin metadata, parse state, and timestamps. Do not put catalog
   cache files or secrets here.
4. Make every draft write require the last confirmed `draftRevision`; return
   `WORKSPACE_REVISION_CONFLICT` with current metadata on mismatch.
5. Run the tests; expect PASS.
6. Commit:

```bash
rtk git add packages/core/src/db
rtk git commit -m "feat(core): persist MIB workspace drafts"
```

### Task 2: Add isolated preview parse and semantic diff

**Files:**
- Create: `packages/smi/src/semantic-diff.ts`
- Create: `packages/smi/src/semantic-diff.test.ts`
- Modify: `packages/smi/src/index.ts`
- Create: `packages/core/src/mib-workspace-service.ts`
- Create: `packages/core/src/mib-workspace-service.test.ts`

**Steps:**
1. Add fixtures covering renamed symbols, changed OIDs, syntax/range/enum,
   access/status/description, table indexes, AUGMENTS, imports, and invalid text.
2. Prove tests fail before implementation.
3. Parse before/after text in fresh `MibStore` instances. Match symbols by
   module-qualified name first and OID second. Sort results by numeric OID then
   name for deterministic output.
4. A parse failure returns diagnostics plus the last successful preview; it
   never mutates the document's active catalog or confirmed revision.
5. Normalize line endings only for hashing/diff display; preserve user text on
   save/export.
6. Run:

```bash
rtk pnpm vitest run packages/smi/src/semantic-diff.test.ts packages/core/src/mib-workspace-service.test.ts
```

7. Commit `feat(smi): preview and diff MIB source`.

### Task 3: Expose workspace EngineAPI and bridge

**Files:**
- Modify: `packages/core/src/api/engine-api.ts`
- Modify: `packages/core/src/engine.ts`
- Modify: `packages/core/src/client.ts`
- Modify: `packages/core/src/bridge.ts`
- Modify: `packages/core/src/proxy.ts`
- Modify: `packages/core/src/events.ts`
- Test: `packages/core/src/bridge.test.ts`
- Test: `packages/core/src/proxy.test.ts`

**Steps:**
1. Add failing bridge/proxy tests for `mibs.workspace.list/create/clone/get`,
   `saveDraft`, `preview`, `diff`, `activate`, `history`, `restore`, `export`,
   and `remove`.
2. Add a `mib-workspace` event channel with document ID, revision, parse state,
   and operation handle only; never broadcast entire source text.
3. `activate` requires the latest draft revision, a successful preview with no
   errors, and a user confirmation token. It imports through the existing
   catalog path atomically and updates `baseModuleHash` only after success.
4. If activation response is lost, return uncertain in the UI and reconcile by
   comparing active catalog hash; do not retry automatically.
5. Run targeted tests and commit `feat(core): expose MIB workspace API`.

### Task 4: Add browser/Electron and native editor adapters

**Files:**
- Create: `packages/app/src/mib-workspace/editor-types.ts`
- Create: `packages/app/src/components/MibSourceEditor.web.tsx`
- Create: `packages/app/src/components/MibSourceEditor.native.tsx`
- Create: `packages/app/src/mib-workspace/editor-model.test.ts`
- Modify: `packages/app/package.json`

**Steps:**
1. Install the current stable CodeMirror 6 state/view/language packages only in
   `@mibbeacon/app`; verify React 19 compatibility in current docs.
2. Test the editor model: confirmed/draft split, debounced autosave, stale save
   rejection, save failure, offline/uncertain state, undo boundary, and native
   size gate.
3. Web editor provides line numbers, search, diagnostics markers, matching
   brackets, accessible textarea semantics, and no arbitrary code execution.
4. Native editor supports documents up to 256 KiB. Larger documents show size,
   export, and Open in desktop/appliance guidance instead of mounting an
   unusable editor.
5. Never treat editor-local undo as server revision history; label them
   separately.
6. Run tests and commit `feat(app): add MIB source editor adapters`.

### Task 5: Build workspace and semantic-diff UI

**Files:**
- Create: `packages/app/src/screens/MibWorkspaceScreen.tsx`
- Create: `packages/app/src/mib-workspace-ui.test.ts`
- Modify: `packages/app/src/routes.ts`
- Modify: `packages/app/src/AppRoot.tsx`
- Modify: `packages/app/src/command-palette.ts`
- Modify: `packages/app/src/screens/MibsScreen.tsx`
- Modify: `packages/app/src/screens/SettingsScreen.tsx`

**Steps:**
1. Add failing route, command, and model tests.
2. Add in-context New blank, Upload, Clone loaded module, and Select document
   actions. Newly created documents become selected.
3. Layout: document list, editor, Problems, Preview, Semantic diff, and History.
   Compact mode uses navigable panes with preserved drafts; no pane becomes
   unreachable.
4. Show `queued/updating/success/error/uncertain`, confirmed and draft revision,
   dirty marker, and last successful parse. Activate and delete require
   confirmation.
5. Add commands: Open MIB workspace, New document, Clone selected module,
   Validate, Compare with active, Activate, Export, and Restore revision.
6. Settings: autosave delay, revision retention, native editing size limit
   (bounded to a safe maximum), and default diff inclusion of descriptions.
7. Run targeted tests and commit `feat(app): add validated MIB workspace`.

### Task 6: Final validation

1. Unit/integration:

```bash
rtk pnpm vitest run packages/smi/src/semantic-diff.test.ts packages/core/src/mib-workspace-service.test.ts packages/app/src/mib-workspace-ui.test.ts
rtk pnpm typecheck
rtk pnpm lint
rtk pnpm test
rtk pnpm build:desktop
```

2. Browser: edit valid/invalid sources, conflict two windows, reconcile an
   uncertain activation, restore history, and export at phone/tablet/desktop,
   English/Arabic, hostile themes, 130% text.
3. Android: edit a small document and verify a large-document capability gate.
4. Run smaller-model audit, parent review, fix findings, and commit
   `test(mibs): validate source workspace workflows`.

## Acceptance criteria

- Invalid text can never replace a loaded module.
- Draft/conflict/uncertain behavior is deterministic across reconnects.
- Semantic changes are structural, stable, and independently tested.
- All prerequisites are actionable in context and all keyboard-suitable actions
  are commands.

