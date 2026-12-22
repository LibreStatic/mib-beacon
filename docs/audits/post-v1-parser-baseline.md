# Post-v1 Parser Responsiveness Baseline

Generated at `2026-08-30T17:02:57.748Z` on `node-cli` `v25.9.0` (`linux`/`x64`, `6.19.11-1-cachyos`).

## Scope

This is the Task 1 local baseline for the existing synchronous SMI parser. It runs direct parsing in one Node process and does not add or exercise a worker/offload implementation. The command emits the complete machine-readable JSON report to stdout; this Markdown file is the only persisted audit artifact in the permitted write set.

The thresholds are intentionally evaluated only for the host actually running this command. Android, iOS, browser, and Electron evidence is not inferred from this Linux/Node run.

## Host evidence

| Target | Status | Evidence |
| --- | --- | --- |
| Node CLI | tested-direct | This audit executed the existing parser directly in the current Node process. |
| Electron renderer | not-tested-external-gate | No Electron renderer was launched by this local audit. |
| Web browser | not-tested-external-gate | No browser runtime was launched by this local audit. |
| Android | not-tested-external-gate | No Android emulator or device was used; this Linux/Node run is not Android evidence. |
| iOS | not-tested-external-gate | No iOS runtime was used; no iOS evidence is claimed. |

## Product-path measurements (2026-12-22)

These supersede the host rows below for Electron. A 4.5 MiB module with 5,000 `OBJECT-TYPE`
definitions was imported through the production Electron build (Xvfb, host load average 19), with a
10 ms heartbeat in both the renderer and the main process.

| Phase                                   | Duration | Renderer max gap | Main max gap |
| --------------------------------------- | -------- | ---------------- | ------------ |
| File review (renderer web worker)       | 2,923 ms | 683 ms           | 43 ms        |
| Engine import (Node parser worker)      | 1,623 ms | 26 ms            | 255 ms       |

The engine installs the compiled modules returned by the worker and no longer parses the text a
second time. The 200 ms gap budget is still exceeded by the renderer review preparation and,
marginally, by the engine install. The web build was exercised functionally (the worker chunk loads
and completes a review) but not timed. Android and iOS were not measured: those hosts have no parser
worker and use the cooperative path, which yields between 1,000 parser lines while normalization and
reference resolution remain single blocking steps.

## Locked inputs

| Input | Kind | Bytes | SHA-256 |
| --- | --- | --- | --- |
| small-valid | representative-small | 98 | `49fd8f87c4dcd8186ab0af3fbd0896cd05a03cc719484df872a8935cad3dece7` |
| medium-valid | representative-medium | 9993 | `5821c0d1d4c57d5887c743115b35b0a39487332bc33d52336d7f957a6f3657dc` |
| large-valid-5mib | large-valid-5mib | 5242880 | `e202fc35c640ad8fc765aed4b983c9bf7b92d6583f2c8bc49afb9bb98c1d4c05` |
| malformed-truncated | malformed | 102 | `e4ac0e7ced7af55e1a00805f4bb0483a2aaf31af366d334a94d202644c4468cf` |
| adversarial-missing-import | adversarial | 161 | `edae16fcb7fa710acb36305a0d9dc9ba18ca8e8df4b5dca625020f5907b1dc76` |
| adversarial-unresolved-oid | adversarial | 154 | `1a52ccebb47097a1efefcd4267298343be5b086fb59c0468ba27c585e8c7a3d5` |
| import-heavy-corpus-1 | import-heavy-corpus | 1203031 | `7dea770b816ae28e6d7c1109fd7963bc608b51e592dedf2829293e914a005d22` |
| import-heavy-corpus-2 | import-heavy-corpus | 4628422 | `17a89f9ae6c6006476984a883f5be63e44c263ec7e432be7b93fd53857df5dad` |
| import-heavy-corpus-3 | import-heavy-corpus | 1599547 | `208d7d500909f805edee8966b84c0289d7abe8a106f05a3dabe782bf4dc98dc4` |

The generated large fixture is exactly 5 MiB. The optional import-heavy inputs are selected deterministically from the locally fetched revisions in `dev/corpus/corpus-lock.json` by import count and path. Missing corpora are reported as missing, not substituted with unpinned network data.

### Selected corpus files

| Corpus | Path | Import references |
| --- | --- | --- |
| netdisco | netapp/netapp.mib | 566 |
| netdisco | nortel/rapid_city.mib | 537 |
| netdisco | siemens/SN-MSPS-SCX-MIB.txt | 463 |

## Direct measurements

- Samples: `27` (`PARSER_AUDIT_REPEATS=3`)
- Maximum main-thread block: **1424.02 ms**
- p95 main-thread block: **1403.68 ms**
- Maximum 5 MiB heartbeat gap: **1424.02 ms**
- Maximum cancellation acknowledgement: **1424.02 ms**
- Deterministic result hashes across repeats: **yes**

| Check | Status | Measured | Threshold |
| --- | --- | ---: | ---: |
| max-main-thread-block | failed | 1424.02 ms | 100 ms |
| p95-main-thread-block | failed | 1403.68 ms | 50 ms |
| large-module-heartbeat-gap | failed | 1424.02 ms | 200 ms |
| cancellation-acknowledgement | failed | 1424.02 ms | 250 ms |

**Direct threshold result: failed.** A failed direct threshold is evidence for a later offload decision; no offload is implemented in this slice.

## Evidence caveats

- This Task 1 audit measures only the existing direct parser; it adds no worker or offload path.
- The direct parser has no cancellation API, so cancellation is requested immediately before parsing and acknowledged only when synchronous parsing returns. This is not an interruptibility measurement.
- Heap peak is a sampled lower bound from before/after snapshots because synchronous parsing prevents in-flight polling on the same event loop.
- The complete machine-readable report is emitted as JSON on stdout. Only this Markdown summary is persisted in the permitted write set.

## Reproduction

```bash
pnpm audit:parser-responsiveness
```

Optional local controls are `PARSER_AUDIT_REPEATS`, `PARSER_AUDIT_HEARTBEAT_MS`, and `PARSER_AUDIT_CORPUS_LIMIT`. The corpus source itself is never fetched by this audit; use `pnpm corpus:fetch` first when the locked import-heavy subset is desired.
