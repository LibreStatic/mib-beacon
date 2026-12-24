# Switch Port Mapper Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Correlate switch ports, VLANs, learned MACs, IP neighbors, and LLDP peers using standard MIBs, with confidence/source evidence and snapshot comparison.

**Architecture:** A core topology service performs bounded table walks through existing agent/session APIs, normalizes each evidence source, and joins by bridge-port/ifIndex/VLAN/MAC/IP. Results are immutable snapshots stored in SQLite and streamed to a responsive Tools workspace.

**Tech Stack:** TypeScript, existing SNMP engine/session pool, BRIDGE-MIB, Q-BRIDGE-MIB, LLDP-MIB, IP-MIB, SQLite, Vitest.

---

**Dependencies:** Plans 01 and 02.

## Locked public model

```ts
export interface SwitchMapEndpoint {
  vlanId?: number;
  mac: string;
  ipAddresses: string[];
  bridgePort?: number;
  ifIndex?: number;
  interfaceName?: string;
  neighbor?: { chassisId?: string; portId?: string; systemName?: string };
  confidence: 'high' | 'medium' | 'low';
  evidence: Array<'dot1d-fdb' | 'dot1q-fdb' | 'bridge-port' | 'ip-net-to-physical' | 'legacy-arp' | 'lldp'>;
}
```

High confidence requires a direct FDB→bridge-port→ifIndex chain. Medium permits
one inferred association (for example MAC→IP). Low is displayed but never
presented as authoritative.

### Task 1: Add normalization and correlation fixtures

**Files:**
- Create: `packages/core/src/tools/switch-map/types.ts`
- Create: `packages/core/src/tools/switch-map/normalize.ts`
- Create: `packages/core/src/tools/switch-map/normalize.test.ts`
- Create: `packages/core/src/tools/switch-map/fixtures.ts`

**Steps:**
1. Build fixtures for classic BRIDGE-MIB FDB/base-port mapping, Q-BRIDGE
   `dot1qVlanFdbId` plus `dot1qTpFdbTable`, shared-VLAN-learning FDB IDs mapped
   to multiple VLANs, LLDP, IP-MIB neighbor table, legacy ARP, LAG interfaces,
   duplicate MACs across VLANs, stale FDB entries, and missing tables.
2. Test MAC/octet/OID-index decoding and deterministic join/sort.
3. Treat `dot1qTpFdbTable`'s first index as an FDB ID, never as a VLAN ID.
   Resolve it through current VLAN rows' `dot1qVlanFdbId`. If zero or multiple
   VLANs map to the FDB ID, preserve the FDB candidate set and show
   unknown/shared-FDB ambiguity rather than inventing one VLAN.
4. Never merge identical MACs across resolved VLANs. Preserve every evidence
   row and warning used to calculate confidence.
5. Run tests and commit `feat(tools): normalize switch topology evidence`.

### Task 2: Implement capability probing and bounded collection

**Files:**
- Create: `packages/core/src/tools/switch-map/service.ts`
- Create: `packages/core/src/tools/switch-map/service.test.ts`
- Modify: `packages/core/src/tools/service.ts`

**Steps:**
1. Test probe order and partial support. Walk only supported roots:
   `dot1dBasePortIfIndex`, `dot1dTpFdbTable`, the current VLAN table fields
   required for `dot1qVlanFdbId`, `dot1qTpFdbTable`, `ipNetToPhysicalTable`
   with legacy ARP fallback, and LLDP remote table.
2. Use existing walk batching, cancellation, retries, and session pool. Default
   maximum 100,000 raw rows and expose truncation explicitly.
3. Capture collection timestamps per table. Warn when evidence ages differ by
   more than 60 seconds.
4. Handle SNMPv1/noSuchName, access denied, timeout, and unsupported tables as
   partial results; malformed index/value is a row diagnostic, not a process
   crash.
5. Test independent-VLAN-learning, shared-VLAN-learning, missing VLAN/FDB
   mapping, duplicate FDB ID candidates, and time-mark changes during collection.
6. Run tests and commit `feat(tools): collect switch topology`.

### Task 3: Persist snapshots, diffs, and exports

**Files:**
- Modify: `packages/core/src/db/migrate.ts`
- Create: `packages/core/src/db/switch-map-store.ts`
- Create: `packages/core/src/db/switch-map-store.test.ts`
- Create: `packages/core/src/tools/switch-map/diff.ts`
- Create: `packages/core/src/tools/switch-map/diff.test.ts`

**Steps:**
1. Add snapshot metadata, compressed/canonical JSON payload hash, warnings, and
   agent ID. Default retention 20 snapshots per agent.
2. Diff keys are `(vlanId, mac)`. Classify moved port, IP changed, neighbor
   changed, appeared, disappeared, and confidence/evidence change.
3. Export deterministic CSV and JSON. CSV includes one IP per row or a documented
   joined representation; never hide multiple IPs.
4. Test restart, retention, diff, and export; commit
   `feat(tools): persist switch map snapshots`.

### Task 4: Expose EngineAPI and event stream

**Files:**
- Modify: `packages/core/src/api/engine-api.ts`
- Modify: `packages/core/src/bridge.ts`
- Modify: `packages/core/src/proxy.ts`
- Modify: `packages/core/src/events.ts`
- Test: `packages/core/src/bridge.test.ts`

**Steps:**
1. Add `tools.switchMap.probe/start/status/cancel/snapshots/get/diff/export`.
2. Stream stage, table, rows collected, warnings, and handle revision over
   `tools`; fetch final rows through `get` to avoid huge event broadcasts.
3. Test bridge/proxy and stale operation handling.
4. Commit `feat(core): expose switch mapping API`.

### Task 5: Build the mapper workspace

**Files:**
- Modify: `packages/app/src/screens/ToolsScreen.tsx`
- Create: `packages/app/src/components/SwitchPortMapper.tsx`
- Create: `packages/app/src/switch-port-mapper.test.ts`
- Modify: `packages/app/src/command-palette.ts`
- Modify: `packages/app/src/screens/SettingsScreen.tsx`

**Steps:**
1. If no agent exists, provide select/create profile in context and auto-select
   the new profile. Test no blank top panel.
2. Show capability probe summary before collection. The table supports interface,
   VLAN, MAC, IP, neighbor, confidence, evidence, and warning filters.
3. Detail view explains the exact evidence chain. Low-confidence rows never use
   the same visual treatment as high confidence.
4. Snapshot and diff selection remain reachable on compact screens through
   deliberate scroll/pane navigation.
5. Settings: row cap, stale-evidence threshold, snapshot retention, and default
   inclusion of low-confidence rows.
6. Commands: Open mapper, Run/cancel, Save snapshot, Compare snapshots, Export,
   Focus filter.
7. Run tests and commit `feat(app): add switch port mapper`.

### Task 6: Fixture and acceptance validation

Create a deterministic SNMP fixture or recorded adapter responses for complete,
partial, and hostile tables. Do not require a real production switch in CI.

Run:

```bash
rtk pnpm vitest run packages/core/src/tools/switch-map packages/core/src/db/switch-map-store.test.ts packages/app/src/switch-port-mapper.test.ts
rtk pnpm typecheck
rtk pnpm lint
rtk pnpm test
```

Then perform real-agent opt-in evidence when available, responsive/RTL/theme/
accessibility/Android checks, smaller-model audit, parent review, and commit
`test(tools): verify switch mapping workflows`.

## Acceptance criteria

- Every displayed correlation exposes confidence and evidence.
- Partial/unsupported tables produce useful partial maps, never fabricated data.
- Collection is bounded, cancellable, restart-safe, and export deterministic.
- Agent prerequisites, Settings, commands, and responsive reachability comply
  with `AGENTS.md`.
