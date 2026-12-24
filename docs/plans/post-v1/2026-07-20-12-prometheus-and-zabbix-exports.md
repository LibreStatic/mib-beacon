# Prometheus and Zabbix Exports Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Generate deterministic, secret-free Prometheus `snmp_exporter` generator input and Zabbix 7.4 YAML templates from loaded MIB metadata and selected OIDs.

**Architecture:** A shared monitoring-export model validates selected scalar/table nodes, index/lookup metadata, names, units, enums, and polling intent. Format-specific pure renderers create YAML ASTs. Export validation runs against pinned official tool/schema fixtures before download.

**Tech Stack:** TypeScript, existing SMI metadata, YAML library, Prometheus snmp_exporter generator v0.30.1 validation, Zabbix 7.4 YAML, Docker fixtures, Vitest.

---

**Dependencies:** Plans 01 and 02.

## Locked rules

- Output never contains community strings, SNMPv3 keys, passwords, SecretStore
  refs, host addresses, or tenant IDs.
- Credentials are symbolic placeholders/macros only.
- Prometheus target: `generator.yml` compatible with the pinned v0.30.1
  generator; generated `snmp.yml` is validation evidence, not MIB Beacon output.
- Zabbix target: YAML export with `zabbix_export.version: '7.4'`.
- Names are deterministic ASCII identifiers; user-visible descriptions may keep
  Unicode.

### Task 1: Build the shared export model

**Files:**
- Create: `packages/core/src/exports/monitoring-model.ts`
- Create: `packages/core/src/exports/monitoring-model.test.ts`
- Modify: `packages/smi/src/table-info.ts`
- Modify: `packages/smi/src/types.ts`

**Steps:**
1. Test scalar `.0` handling, table roots/columns, composite indexes, implied
   indexes, lookups, AUGMENTS, enums, display hints, units, inaccessible nodes,
   duplicate names, unsupported syntax, and missing metadata.
2. Define `MonitoringExportDraft` with name, selected nodes, walk roots,
   lookups, overrides, interval, labels/tags, format options, and format version.
3. Validation returns errors that block export and warnings requiring explicit
   acknowledgement. Never guess indexes when parser metadata is absent.
4. Run tests and commit `feat(exports): model monitoring configuration`.

### Task 2: Render Prometheus generator YAML

**Files:**
- Create: `packages/core/src/exports/prometheus.ts`
- Create: `packages/core/src/exports/prometheus.test.ts`
- Create: `packages/core/src/exports/fixtures/prometheus/scalars.expected.yml`
- Create: `packages/core/src/exports/fixtures/prometheus/tables.expected.yml`
- Create: `packages/core/src/exports/fixtures/prometheus/edge-cases.expected.yml`
- Create: `packages/core/src/exports/fixtures/prometheus/README.expected.md`

**Steps:**
1. Write golden tests for auth placeholders, modules, walk/get, lookups,
   overrides, enums, regex-safe names, deterministic ordering, and comments/
   companion README.
2. Render from an object/YAML AST, never string concatenation.
3. Emit placeholder auth blocks named `replace_me_v2c` or
   `replace_me_v3`; explain that secrets belong in deployment-specific files.
4. Pin fixture source/tool to snmp_exporter v0.30.1. Build/run its official
   generator in a container using fixture MIBs and assert it accepts output.
5. Commit `feat(exports): generate Prometheus SNMP configs`.

### Task 3: Render Zabbix 7.4 YAML

**Files:**
- Create: `packages/core/src/exports/zabbix.ts`
- Create: `packages/core/src/exports/zabbix.test.ts`
- Create: `packages/core/src/exports/fixtures/zabbix/scalars.expected.yml`
- Create: `packages/core/src/exports/fixtures/zabbix/discovery.expected.yml`
- Create: `packages/core/src/exports/fixtures/zabbix/edge-cases.expected.yml`

**Steps:**
1. Golden tests cover template UUID stability, template group, SNMP interface
   macros, scalar items, discovery rules/prototypes, preprocessing, value maps,
   units, tags, intervals, and deterministic ordering.
2. Derive stable UUIDs from namespace plus export identity/key so regenerating
   the same draft is idempotent.
3. Use macros such as `{$SNMP_COMMUNITY}` only; no real values.
4. Add a Zabbix 7.4 container fixture and scripted API/UI import. Assert import
   succeeds, expected objects exist, re-import updates instead of duplicating,
   and no secrets are present.
5. Commit `feat(exports): generate Zabbix templates`.

### Task 4: Persist drafts and expose EngineAPI

**Files:**
- Modify: `packages/core/src/db/migrate.ts`
- Create: `packages/core/src/db/monitoring-export-store.ts`
- Create: `packages/core/src/db/monitoring-export-store.test.ts`
- Modify: `packages/core/src/api/engine-api.ts`
- Modify: `packages/core/src/bridge.ts`
- Modify: `packages/core/src/proxy.ts`
- Test: `packages/core/src/bridge.test.ts`

**Steps:**
1. Persist named drafts with revision, format/version, validation warnings, and
   timestamps; no credentials.
2. Add `exports.monitoring.list/get/save/remove/validate/render` and chunked
   artifact read/dispose following existing export patterns.
3. Saving uses confirmed/draft revisions. Render requires the latest confirmed
   valid draft and explicit warning acknowledgement.
4. Add a recursive secret scanner over rendered files and reject suspicious
   community/auth/priv/password values before artifact creation.
5. Test, then commit `feat(core): expose monitoring exports`.

### Task 5: Build the export wizard

**Files:**
- Modify: `packages/app/src/screens/ToolsScreen.tsx`
- Create: `packages/app/src/components/MonitoringExportWizard.tsx`
- Create: `packages/app/src/monitoring-export-wizard.test.ts`
- Modify: `packages/app/src/command-palette.ts`
- Modify: `packages/app/src/screens/SettingsScreen.tsx`

**Steps:**
1. Wizard steps: format/version, select loaded modules/nodes, configure
   walks/lookups/overrides, review validation, preview files, download.
2. Empty prerequisites offer Import/Resolve/select MIBs in context and auto-select
   newly loaded modules.
3. Show confirmed draft and unsaved changes, queued validation, error/warnings,
   uncertain render reconciliation, and stale-response protection.
4. Settings: default format, default polling interval, naming prefix, include
   descriptions, Prometheus/Zabbix pinned version display.
5. Commands: New export, Validate, Preview, Download, Duplicate, Delete.
6. Test and commit `feat(app): add monitoring export wizard`.

### Task 6: Validation and documentation

**Files:**
- Create: `docs/MONITORING-EXPORTS.md`
- Create: `dev/monitoring-export-fixture/compose.yml`
- Modify: `.github/workflows/ci.yml`

**Steps:**
1. Document generated-file boundaries, secret placeholders, Prometheus generator
   workflow, Zabbix import, version upgrades, and unsupported metadata.
2. Run format renderers on IF-MIB and a composite-index fixture in CI.
3. Run:

```bash
rtk pnpm vitest run packages/core/src/exports packages/core/src/db/monitoring-export-store.test.ts packages/app/src/monitoring-export-wizard.test.ts
rtk pnpm typecheck
rtk pnpm lint
rtk pnpm test
```

4. Run both Docker validators, recursive secret scan, phone/tablet/desktop,
   Arabic, hostile-theme, accessibility, Android, smaller-model, and parent
   reviews.
5. Commit `test(exports): validate monitoring configuration output`.

## Acceptance criteria

- Official pinned validators accept generated output.
- Regeneration is deterministic and Zabbix UUIDs remain stable.
- No secret or deployment target can enter an artifact.
- Missing MIB/index metadata blocks or clearly warns rather than guessing.
