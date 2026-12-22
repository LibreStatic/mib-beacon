# Parser Responsiveness and Worker Offload Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Measure real MIB parsing responsiveness and offload parsing only on hosts that fail explicit interaction-blocking thresholds.

**Architecture:** First add reproducible per-host benchmarks and long-task telemetry. If a host fails, isolate the existing parser behind a serializable worker protocol rather than adding another parser. Node uses `worker_threads`, web uses a Web Worker, and React Native tries the current compatible worklet runtime before the deterministic fallback of a resumable parser state machine.

**Tech Stack:** TypeScript, existing SMI parser/corpus, worker_threads, Web Workers, React Native worklets when compatible, Vitest.

---

**Dependencies:** Plan 01.

**Stop rule:** If all hosts pass the thresholds in Task 1 with recorded evidence,
complete only Tasks 1 and 6 and mark offload tasks `not triggered`. Do not add
worker complexity speculatively.

## Thresholds

- Interactive desktop/web/Android: no individual main-JS-thread block over
  100 ms and p95 block no higher than 50 ms while importing the locked corpus.
- A single valid 5 MiB MIB: UI heartbeat gap no higher than 200 ms.
- Cancellation acknowledgement: within 250 ms.
- Worker protocol overhead: no more than 20% additional wall time versus direct
  parse on the same host.
- Memory: no more than 2× input plus parsed result over the current direct path,
  measured as a trend rather than a cross-runtime absolute.

### Task 1: Build reproducible host benchmarks

**Files:**
- Create: `packages/smi/src/parse-benchmark.ts`
- Create: `packages/smi/src/parse-benchmark.test.ts`
- Modify: `dev/corpus/run-corpus.ts`
- Create: `dev/audit/parser-responsiveness.ts`
- Create: `docs/audits/post-v1-parser-baseline.md`
- Modify: `package.json`

**Steps:**
1. Test benchmark percentile/heartbeat calculations with a fake clock.
2. Add locked inputs: representative small/medium files, one generated valid
   5 MiB module, import-heavy corpus subset, and malformed/adversarial fixtures.
3. Record wall time, event-loop heartbeat gaps, cancellation latency, memory
   before/peak/after, input hash, runtime/version, host, and result hash.
4. Add `audit:parser-responsiveness`; it writes JSON plus the Markdown summary
   and exits nonzero when thresholds fail.
5. Run on Node/Electron renderer/web and the available Android emulator. Do not
   claim iOS runtime evidence from Linux.
6. Commit `test(smi): measure parser responsiveness`.

### Task 2: Define a serializable parser job protocol

**Files:**
- Create: `packages/smi/src/worker/protocol.ts`
- Create: `packages/smi/src/worker/protocol.test.ts`
- Modify: `packages/smi/src/parser.ts`
- Modify: `packages/smi/src/types.ts`

**Steps:**
1. Write round-trip tests for input files, parser options, progress, diagnostics,
   serializable symbols/tables/imports, cancellation, and errors.
2. Extract a pure `parseToSnapshot(files, options, signalProgress)` that returns
   no functions, class instances, cyclic data, or host resources.
3. Add `applyParsedSnapshot(store, snapshot)` on the owning thread. Validate
   protocol version and input hash before apply.
4. Worker failure leaves the active catalog unchanged and reports a bounded
   diagnostic.
5. Run tests and commit `refactor(smi): define parser worker protocol`.

### Task 3: Offload Node and browser parsing when triggered

**Files:**
- Create: `packages/smi/src/worker/node-worker.ts`
- Create: `packages/smi/src/worker/node-client.ts`
- Create: `packages/smi/src/worker/web-worker.ts`
- Create: `packages/smi/src/worker/web-client.ts`
- Create: `packages/smi/src/worker/worker-client.test.ts`
- Modify: `packages/core/src/engine.ts`
- Modify: `packages/app/src/file-import.ts`
- Modify: `apps/desktop/electron.vite.config.ts`
- Modify: `apps/server/vite.config.ts`

**Steps:**
1. Test success, progress ordering, cancellation, crash, timeout, stale job
   completion, worker reuse, and shutdown.
2. Use a small pool: desktop/appliance
   `max(1, min(2, availableParallelism() - 1))`; browser one worker. Unit-test
   one-, two-, and N-core selection. Do not create a worker per file.
3. Transfer input `ArrayBuffer`s where possible. Never transfer active catalog
   ownership.
4. On worker crash, mark the job failed; do not silently rerun because a hostile
   input may crash repeatedly.
5. Run benchmark and targeted tests, then commit
   `perf(smi): offload parser on Node and web`.

### Task 4: Offload or resumably parse on React Native when triggered

**Files:**
- Create: `packages/smi/src/worker/native-client.ts`
- Create: `packages/smi/src/worker/native-client.test.ts`
- Modify: `apps/mobile/package.json`
- Modify: `apps/mobile/babel.config.js`
- Modify: `apps/mobile/metro.config.js`
- Modify: `packages/app/src/file-import.ts`

**Steps:**
1. Check current official compatibility for the maintained React Native worklet
   runtime with Expo/RN/Hermes versions in `apps/mobile`.
2. Build a throwaway production-like spike proving the actual parser bundle can
   execute, return the protocol snapshot, cancel, and survive app background/
   foreground. Record the result in the audit.
3. If the spike passes, implement the same worker client contract and remove
   spike-only code.
4. If it fails, do not add an incompatible dependency. Refactor parser token and
   declaration loops into a resumable state machine with a fixed 8 ms budget,
   yielding between chunks and checking cancellation. Result hashes must match
   direct parsing.
5. Run Android benchmark and integration import, then commit
   `perf(mobile): keep MIB parsing responsive`.

### Task 5: Surface progress, cancellation, and capability state

**Files:**
- Modify: `packages/core/src/api/engine-api.ts`
- Modify: `packages/core/src/events.ts`
- Modify: `packages/app/src/components/ImportProgressPanel.tsx`
- Modify: `packages/app/src/file-import.ts`
- Create: `packages/app/src/parser-progress.test.ts`

**Steps:**
1. Test ordered stages (`queued`, `parsing`, `applying`, terminal), progress
   clamping, cancellation, stale events, and worker-unavailable fallback.
2. Expose selected parser mode in Runtime capabilities and diagnostics, not as a
   user-selectable performance toggle.
3. Keep last confirmed catalog visible during parsing; applying is atomic.
4. Run tests and commit `feat(app): report parser worker progress`.

### Task 6: Final evidence and stop decision

Run:

```bash
rtk pnpm audit:parser-responsiveness
rtk pnpm corpus
rtk pnpm typecheck
rtk pnpm lint
rtk pnpm test
rtk pnpm build:desktop
```

Record each host as `passed-direct`, `passed-worker`, `passed-resumable`, or
`not-tested-external-gate`. Perform Android/import responsiveness, smaller-model
audit, and parent review. Commit evidence with
`test(smi): record parser responsiveness evidence`.

## Acceptance criteria

- No offload code lands without a measured failure.
- Direct and offloaded/resumable parses produce identical deterministic results.
- Cancellation and worker failure never mutate the active catalog.
- The final audit clearly separates tested hosts from external evidence gaps.
