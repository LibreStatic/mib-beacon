# Local CLI and Scripting Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Provide a stable local CLI for the reusable engine with complete MIB, resolver, agent, SNMP, trap, tool, export, diagnostic, and profile workflows.

**Architecture:** Add `@mibbeacon/cli` as a thin command/parser/output layer over EngineAPI. Local profiles use isolated data directories and encrypted OS credential storage; they never open the desktop/daemon database concurrently. Commands return typed results rendered as human text, JSON, NDJSON streams, or CSV.

**Tech Stack:** Node 20, TypeScript, Commander, existing EngineAPI, OS keyring, Vitest.

---

**Dependencies:** Plans 03, 05, 06, 07, 08, 10, 11, 12, and 21. Plan 01 is an
indirect dependency of each. Do not scaffold placeholder commands for absent
APIs; execute this plan after these feature contracts land so the command tree,
help, schemas, and exit behavior are complete in one compatibility baseline.

## Command tree

```text
mibbeacon
  version | capabilities
  profile list|show|create|use|delete|login
  mib list|show|search|import|unload|resolve|workspace|pack
  agent list|get|create|update|delete|test
  group list|get|create|update|delete
  snmp get|get-next|get-bulk|walk|set|cancel
  trap receive|status|list|send|rule|automation
  tool poll|watch|discover|compare|ports|switch-map|cisco
  export monitoring|artifact
  diagnostics status|export
```

## Stable exit codes

`0` success, `2` usage/validation, `3` configuration/prerequisite, `4`
authentication/authorization, `5` not found, `6` conflict, `7` network/SNMP
failure, `8` partial result, `9` cancelled, `10` uncertain outcome, `70`
internal/software. JSON errors always include the numeric exit code and stable
engine error code.

### Task 1: Scaffold CLI and deterministic output

**Files:**
- Create: `apps/cli/package.json`
- Create: `apps/cli/tsconfig.json`
- Create: `apps/cli/src/main.ts`
- Create: `apps/cli/src/output.ts`
- Create: `apps/cli/src/output.test.ts`
- Modify: `package.json`

**Steps:**
1. Install current stable Commander compatible with Node 20.
2. Test TTY human tables, `--json`, `--ndjson`, `--csv`, no-color, quiet,
   stdout/stderr separation, BigInt/bytes/timestamps, partial results, and errors.
3. Machine output contains no localized labels and is stable by schema version.
   Human output may localize later but defaults English.
4. Refuse conflicting formats. NDJSON emits one object/line and a final terminal
   record for streamed operations.
5. Commit `feat(cli): add stable output and exit codes`.

### Task 2: Add profile/config/secret storage

**Files:**
- Create: `apps/cli/src/profiles.ts`
- Create: `apps/cli/src/profiles.test.ts`
- Create: `apps/cli/src/secrets.ts`
- Create: `apps/cli/src/secrets.test.ts`

**Steps:**
1. Config path follows platform conventions; mode 0600/secure ACL. Profiles store
   mode, data directory or remote URL/tenant, output defaults, and secret
   references only.
2. Local engine data defaults to a dedicated CLI profile directory, never the
   desktop data root. An explicit daemon connection is plan 17 behavior, not
   direct DB sharing.
3. Use a maintained OS keyring binding. If unavailable, refuse `--save-secret`;
   allow one-shot secrets only from TTY-hidden prompt or explicit `--*-stdin`.
   Never accept secret command-line values.
4. Test permissions, symlink attack, concurrent write, invalid config, keyring
   unavailable, secret deletion/rotation, and redaction.
5. Commit `feat(cli): manage secure CLI profiles`.

### Task 3: Add local engine lifecycle and signals

**Files:**
- Create: `apps/cli/src/local-engine.ts`
- Create: `apps/cli/src/local-engine.test.ts`
- Create: `apps/cli/src/run-context.ts`

**Steps:**
1. Build Node transport with host `cli-local`, profile data/DB, encrypted
   secrets, structured logger, and clean engine shutdown.
2. `SIGINT` first requests EngineAPI cancellation and exits 9 after terminal
   acknowledgement; second signal forces exit with a warning.
3. Side-effect request interrupted after dispatch returns uncertain/10 unless
   authoritative status proves success/failure.
4. Lock profile data to one writer. Read-only commands may not bypass a live
   writer unless a documented safe API exists.
5. Test startup/migration/lock/signal/shutdown; commit
   `feat(cli): run the engine locally`.

### Task 4: Implement MIB, resolver, agent, and group commands

**Files:**
- Create: `apps/cli/src/commands/mib.ts`
- Create: `apps/cli/src/commands/agent.ts`
- Create: `apps/cli/src/commands/group.ts`
- Create: `apps/cli/src/commands/catalog.test.ts`

**Steps:**
1. Map every command to EngineAPI; use IDs explicitly and deterministic
   pagination/sort. `mib import -` reads stdin; files use size/path validation.
2. External resolution requires `--allow-network` unless profile has explicit
   remembered consent. Noninteractive mode never prompts and returns 3.
3. Agent secrets use hidden/stdin inputs and SecretStore. `show --json` reports
   presence booleans only.
4. Add exact help examples and golden tests; commit
   `feat(cli): manage MIBs and agents`.

### Task 5: Implement SNMP and trap commands

**Files:**
- Create: `apps/cli/src/commands/snmp.ts`
- Create: `apps/cli/src/commands/trap.ts`
- Create: `apps/cli/src/commands/snmp.test.ts`

**Steps:**
1. GET/next/bulk/walk use saved agent plus OIDs. SET requires typed value syntax
   and `--confirm` in non-TTY; never infer a writable syntax ambiguously.
2. Stream walk/traps as NDJSON batches/records. Bound in-memory JSON output or
   require output file for configured maximum.
3. Trap receive is foreground until cancelled; local CLI does not daemonize.
   Explain desktop daemon/appliance alternative.
4. Send/rule/automation operations preserve ack/timeout/uncertain semantics.
5. Test with SNMP fixture and commit `feat(cli): run SNMP and trap workflows`.

### Task 6: Implement tools, exports, and diagnostics

**Files:**
- Create: `apps/cli/src/commands/tools.ts`
- Create: `apps/cli/src/commands/exports.ts`
- Create: `apps/cli/src/commands/diagnostics.ts`
- Create: `apps/cli/src/commands/tools.test.ts`

**Steps:**
1. Provide poll/watch/discovery/compare/ports/switch/Cisco start/status/cancel/
   export commands according to installed APIs.
2. Monitoring export drafts accept JSON/YAML input with schema validation and
   secret scanning.
3. Diagnostic export prints the redaction preview in TTY and requires
   `--confirm`; noninteractive requires both `--confirm` and output path.
4. Test full command mapping and commit `feat(cli): expose tools and exports`.

### Task 7: Documentation, completions, and acceptance

**Files:**
- Create: `docs/CLI.md`
- Create: `apps/cli/src/completions.ts`
- Create: `apps/cli/src/help-smoke.test.ts`
- Modify: `package.json`

**Steps:**
1. Generate shell completions for bash/zsh/fish/PowerShell without embedding
   profiles/secrets.
2. Document output schemas, exit codes, cancellation, examples, secret inputs,
   local data isolation, and scripting stability policy.
3. Golden-test `--help` and representative JSON/NDJSON.
4. Run:

```bash
rtk pnpm --filter @mibbeacon/cli test
rtk pnpm --filter @mibbeacon/cli build
rtk pnpm typecheck
rtk pnpm lint
rtk pnpm test
```

5. Smoke Linux/macOS/Windows where available, smaller-model CLI audit, and parent
   review. Commit `test(cli): verify local scripting surface`.

## Acceptance criteria

- No secret can appear in argv, config, output, logs, or completion.
- JSON/NDJSON schemas and exit codes are stable and documented.
- Cancellation/uncertain side effects map accurately to exit status.
- Local CLI never races the desktop/daemon database.
