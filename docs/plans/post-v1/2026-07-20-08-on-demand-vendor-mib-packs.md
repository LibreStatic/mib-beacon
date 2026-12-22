# On-demand Vendor MIB Packs Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Discover, verify, download, update, and remove vendor MIB packs only after explicit license/size consent, without bundling third-party payloads.

**Architecture:** Bundle only a registry of trusted publisher public keys and manifest URLs. Fetch signed manifests after resolver consent, verify Ed25519 signatures before parsing entries, then verify every downloaded file by SHA-256 before importing through the existing catalog pipeline. Pack state is engine-hosted and transactional.

**Tech Stack:** TypeScript, Ed25519 verification, SHA-256, existing resolver/cache/catalog, SQLite, SecretStore-free public metadata, Vitest.

---

**Dependencies:** Plans 01 and 02.

## Signed manifest contract

Canonical JSON is UTF-8 RFC 8785/JCS. Detached signature metadata:

```json
{
  "schemaVersion": 1,
  "publisher": "example-vendor",
  "keyId": "example-2026",
  "generatedAt": "2026-07-20T00:00:00Z",
  "expiresAt": "2026-08-20T00:00:00Z",
  "packs": [{
    "id": "example-switches",
    "version": "2026.07",
    "displayName": "Example Switch MIBs",
    "license": {"name": "Vendor terms", "url": "https://...", "redistributable": false},
    "downloadBytes": 123456,
    "installedBytes": 234567,
    "files": [{"module": "EXAMPLE-MIB", "url": "https://...", "sha256": "...", "bytes": 1234}]
  }]
}
```

The signature covers the canonical manifest without a signature field.
Expiration, HTTPS, key ID, signature, file sizes, module names, hashes, and URL
origins are validated before presenting an install action.

### Task 1: Implement manifest verification

**Files:**
- Create: `packages/resolver/src/packs/manifest.ts`
- Create: `packages/resolver/src/packs/manifest.test.ts`
- Create: `packages/resolver/src/packs/trusted-publishers.ts`
- Modify: `packages/resolver/src/index.ts`

**Steps:**
1. Add valid signature fixtures and failures for changed byte, unknown/revoked
   key, expired/not-yet-valid manifest, duplicate pack/file/module, insecure URL,
   redirect off allowed origins, size mismatch, invalid hash, and oversized
   manifest.
2. Use a cross-runtime audited Ed25519/JCS implementation. If a new dependency
   is necessary, verify its current official docs, React Native compatibility,
   license, and bundle behavior before adding it.
3. Limit manifest to 2 MiB, 500 packs, 5,000 files, and 50,000 total modules.
4. Trusted key additions/revocations require a signed application release.
   Users may import a custom publisher only by supplying a manifest URL and
   public key fingerprint through an explicit trust dialog.
5. Run tests and commit `feat(resolver): verify signed pack manifests`.

### Task 2: Persist publisher, pack, and file state

**Files:**
- Modify: `packages/core/src/db/migrate.ts`
- Modify: `packages/core/src/db/migrate.test.ts`
- Create: `packages/core/src/db/mib-pack-store.ts`
- Create: `packages/core/src/db/mib-pack-store.test.ts`

**Steps:**
1. Test publisher trust, manifest snapshots, installed version, consent record,
   per-file hash/content reference, update availability, remove, rollback,
   replay, downgrade, key-rotation overlap, and restart recovery.
2. Persist the highest accepted `generatedAt` plus pack version for each
   publisher/key lineage. Reject an older still-valid manifest, replay, or
   version downgrade by default.
3. A downgrade requires a separate audited confirmation naming current and
   target versions after signature/license checks. Key rotation requires an
   overlap manifest signed by the currently trusted key; an unknown new key
   cannot reset rollback protection.
   The overlap manifest is the new key's manifest carrying
   `keyRotation: { previousPublicKey, signature }`, where `signature` is the
   previous key's Ed25519 signature over the RFC 8785 form of
   `{ type: "mibbeacon-pack-key-rotation-v1", publisher, keyId, keyFingerprint,
   previousKeyFingerprint }` (`sha256:<hex>` fingerprints of the raw keys). The
   operator still adds the new key through the trust dialog. Without a valid
   statement the refresh fails; with one, the previous key is retired and can no
   longer publish. A key the operator revoked cannot vouch for a successor.
4. Store license URL/name/hash and the exact consent timestamp/version.
5. Reuse content-addressed cache blobs; never duplicate payloads in SQLite.
6. Removing a pack unloads only modules whose content is not referenced by a
   user import, another pack, or active workspace revision.
7. Run tests and commit `feat(core): persist MIB pack state`.

### Task 3: Implement transactional install/update/remove

**Files:**
- Create: `packages/core/src/mib-pack-service.ts`
- Create: `packages/core/src/mib-pack-service.test.ts`
- Modify: `packages/core/src/resolver-service.ts`
- Modify: `packages/core/src/engine.ts`

**Steps:**
1. Test explicit-consent requirement, download cap, concurrency 3, cancellation,
   partial failure, hash mismatch, parser rejection, missing dependencies,
   successful atomic activation, update rollback, and uncertain disconnect.
2. Download into a temporary content namespace. Verify bytes/hash before parser.
3. Parse the complete candidate pack plus already loaded dependencies in an
   isolated catalog. Activate all or none.
4. Update keeps the prior version until new activation succeeds. Cancellation
   removes unreferenced temporary blobs.
5. No automatic download or update. Optional update checks are a Settings
   network feature and default off.
6. Run tests and commit `feat(core): install verified MIB packs`.

### Task 4: Expose EngineAPI and event streaming

**Files:**
- Modify: `packages/core/src/api/engine-api.ts`
- Modify: `packages/core/src/client.ts`
- Modify: `packages/core/src/bridge.ts`
- Modify: `packages/core/src/proxy.ts`
- Modify: `packages/core/src/events.ts`
- Test: `packages/core/src/bridge.test.ts`

**Steps:**
1. Add `resolver.packs.publishers/list/refresh/previewConsent/install/update/
   remove/status/cancel`.
2. Stream only progress counts, pack IDs, states, and redacted diagnostics on
   `resolver`; never payload or license page content.
3. Use operation handles/generations for stale-event rejection and status
   reconciliation.
4. Run tests and commit `feat(core): expose MIB pack operations`.

### Task 5: Build the pack manager UI

**Files:**
- Create: `packages/app/src/screens/MibPackManagerScreen.tsx`
- Create: `packages/app/src/mib-pack-manager.test.ts`
- Modify: `packages/app/src/screens/MibsScreen.tsx`
- Modify: `packages/app/src/screens/SettingsScreen.tsx`
- Modify: `packages/app/src/routes.ts`
- Modify: `packages/app/src/command-palette.ts`

**Steps:**
1. Test loading, unavailable/offline, empty registry, trust prompt, license/size
   consent, install/update/remove, cancel, uncertain reconciliation, and
   dependency errors.
2. Pack detail shows publisher/key fingerprint, version, download/installed
   sizes, file/module count, license name/link/hash, redistribution status, and
   last verification. Consent checkbox is version-specific and not prechecked.
3. Provide missing-vendor-MIB prerequisite actions from Browse/Cisco tools:
   select an existing matching pack or open filtered manager; auto-select newly
   installed modules.
4. Settings: trusted custom publishers, revoked keys, update-check opt-in, cache
   quota. No payload-bundling toggle exists.
5. Commands: Browse packs, Refresh manifests, Install/update/remove selected,
   Cancel, Copy publisher fingerprint.
6. Run tests and commit `feat(app): add signed MIB pack manager`.

### Task 6: Artifact, responsive, and security acceptance

1. Add a local fixture publisher with a test Ed25519 key, valid/expired/tampered
   manifests, hash failures, parse failures, and a successful pack.
2. Extend `dev/scan-release-artifacts.mjs` to fail on fixture/vendor MIB payloads
   outside test fixtures and to allow only public keys/manifest metadata.
3. Run:

```bash
rtk pnpm vitest run packages/resolver/src/packs packages/core/src/mib-pack-service.test.ts packages/app/src/mib-pack-manager.test.ts
rtk pnpm verify:artifacts
rtk pnpm typecheck
rtk pnpm lint
rtk pnpm test
```

4. Validate phone/tablet/desktop, Arabic, hostile themes, offline mode, Android,
   smaller-model audit, and parent review.
5. Commit `test(resolver): verify signed on-demand MIB packs`.

## Acceptance criteria

- No pack payload is bundled or downloaded without consent.
- A manifest or file signature/hash failure prevents all activation.
- License/version/size consent is exact and auditable.
- Updates are atomic and prior working content remains recoverable.
