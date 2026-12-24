# Cisco Device Snapshot Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Produce a read-only, evidence-backed Cisco device snapshot with standard-MIB fallback, optional Cisco enrichments, history, diff, and export.

**Architecture:** Detect Cisco through `sysObjectID` enterprise 9 and capability probes, then run independent snapshot collectors for identity, inventory, CPU, memory, sensors/power, software/images, stack, and CDP/LLDP. Each section records source MIB/OIDs, collection time, support state, and warnings; missing proprietary MIB text never blocks standard sections.

**Tech Stack:** TypeScript, existing SNMP tools/session pool, standard and user-resolved Cisco MIB metadata, SQLite, Vitest.

---

**Dependencies:** Plan 10. Plan 08 is optional but provides the preferred
in-context vendor-pack path.

**Non-goals:** Configuration writes, IOS upgrade, configuration backup, CLI/SSH
login, guaranteeing every Cisco product family, or bundling Cisco MIB files.

### Task 1: Define section/result model and probes

**Files:**
- Create: `packages/core/src/tools/cisco-snapshot/types.ts`
- Create: `packages/core/src/tools/cisco-snapshot/probes.ts`
- Create: `packages/core/src/tools/cisco-snapshot/probes.test.ts`

**Steps:**
1. Define each section state as `supported`, `partial`, `unsupported`, `failed`,
   or `missing-mib`, with source OIDs/modules and diagnostics.
2. Test Cisco enterprise detection, non-Cisco rejection with standards-only
   alternative, Cisco Small Business variants, missing textual MIB names with
   numeric-OID capability probes, access denied, and timeout.
3. Probe cheap scalar/table roots before full walks. Cache probe results only for
   the current snapshot operation.
4. Commit `feat(tools): probe Cisco snapshot capabilities`.

### Task 2: Implement independent collectors

**Files:**
- Create: `packages/core/src/tools/cisco-snapshot/collectors.ts`
- Create: `packages/core/src/tools/cisco-snapshot/collectors.test.ts`
- Modify: `packages/core/src/tools/service.ts`

**Steps:**
1. Create fixtures and tests for:
   - identity: SNMPv2-MIB system scalars and `sysObjectID`;
   - inventory: ENTITY-MIB;
   - sensors/power: ENTITY-SENSOR-MIB, CISCO-ENTITY-SENSOR-MIB,
     CISCO-ENVMON-MIB where available;
   - CPU: CISCO-PROCESS-MIB;
   - memory: CISCO-ENHANCED-MEMPOOL-MIB with legacy fallback;
   - images/software: CISCO-IMAGE-MIB and relevant standard inventory strings;
   - neighbors: CISCO-CDP-MIB plus LLDP;
   - stack: CISCO-STACKWISE-MIB when supported.
2. Normalize units, enum labels, entity indexes, and timestamps. Preserve raw
   values/source OIDs.
3. Run collectors independently so one table failure cannot erase other
   sections. Bound total rows and per-section time.
4. Run tests and commit `feat(tools): collect Cisco snapshot sections`.

### Task 3: Persist snapshots and structural diffs

**Files:**
- Modify: `packages/core/src/db/migrate.ts`
- Create: `packages/core/src/db/cisco-snapshot-store.ts`
- Create: `packages/core/src/db/cisco-snapshot-store.test.ts`
- Create: `packages/core/src/tools/cisco-snapshot/diff.ts`
- Create: `packages/core/src/tools/cisco-snapshot/diff.test.ts`

**Steps:**
1. Store canonical snapshot JSON, agent ID, device identity, section states,
   warnings, payload hash, and timestamps. Default retention 20/agent.
2. Diff inventory by entity physical index plus serial/model fallback; sensors by
   entity/sensor key; memory/CPU by named pool/process class; neighbors by local
   port and remote identity.
3. Classify added/removed/changed/support-state-changed. Volatile utilization
   changes are shown separately from structural changes.
4. Test deterministic JSON/CSV/Markdown export and commit
   `feat(tools): persist Cisco snapshot history`.

### Task 4: Expose EngineAPI

**Files:**
- Modify: `packages/core/src/api/engine-api.ts`
- Modify: `packages/core/src/bridge.ts`
- Modify: `packages/core/src/proxy.ts`
- Modify: `packages/core/src/events.ts`
- Test: `packages/core/src/bridge.test.ts`

**Steps:**
1. Add `tools.cisco.probe/start/status/cancel/snapshots/get/diff/export`.
2. Stream section progress/warnings on `tools`; fetch final snapshot separately.
3. Reconcile uncertain disconnects by operation status and payload hash.
4. Test bridge/proxy and commit `feat(core): expose Cisco snapshot API`.

### Task 5: Build Cisco snapshot UI

**Files:**
- Modify: `packages/app/src/screens/ToolsScreen.tsx`
- Create: `packages/app/src/components/CiscoSnapshot.tsx`
- Create: `packages/app/src/cisco-snapshot.test.ts`
- Modify: `packages/app/src/command-palette.ts`
- Modify: `packages/app/src/screens/SettingsScreen.tsx`

**Steps:**
1. Gate on an agent profile with in-context select/create. Probe before enabling
   Run. Non-Cisco shows Open switch mapper/standard inventory alternative.
2. Missing MIB sections name the missing modules and offer Import, Resolve, or
   matching signed pack actions in context; auto-select after success.
3. Render section cards with state/evidence, sortable tables, raw-value detail,
   history, and structural/volatile diff modes. All panes scroll on compact.
4. Settings: section enable defaults, row/time caps, retention, include raw OIDs,
   and volatile-diff threshold.
5. Commands: Probe, Run/cancel, Expand failed sections, Compare, Export, Open
   missing MIB resolution.
6. Test and commit `feat(app): add Cisco device snapshots`.

### Task 6: Acceptance

Run fixture tests for full/partial/non-Cisco/missing-MIB/access-denied cases,
then:

```bash
rtk pnpm vitest run packages/core/src/tools/cisco-snapshot packages/core/src/db/cisco-snapshot-store.test.ts packages/app/src/cisco-snapshot.test.ts
rtk pnpm typecheck
rtk pnpm lint
rtk pnpm test
```

Perform responsive, Arabic, hostile-theme, accessibility, Android capability,
smaller-model, and parent reviews. Real Cisco hardware is optional evidence and
must be labeled as such. Commit `test(tools): verify Cisco snapshot workflows`.

## Acceptance criteria

- Standard sections work without proprietary MIB payloads.
- Missing/unsupported/failed sections are distinct and actionable.
- No collector writes device state or opens SSH/CLI access.
- Diff/export is deterministic and preserves evidence/raw values.

