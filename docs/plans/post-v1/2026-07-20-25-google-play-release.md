# Google Play Release Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Publish the signed Android App Bundle through Play App Signing, internal/closed testing, policy/metadata review, staged production rollout, and rollback controls.

**Architecture:** Keep the existing Gradle AAB build and separate upload key from the Play-managed app-signing key. Commit localized store metadata and policy declarations as source. CI validates and uploads only to an internal track; promotion to closed/production is an explicit approval using the already-tested artifact.

**Tech Stack:** Android Gradle, AAB, Play App Signing, Google Play Developer API, GitHub Actions, Android emulator/physical-device evidence.

---

**Dependencies:** Plans 18, 21, and 22.

**Locked identity:** Package `com.librestatic.mibbeacon`; root version remains
canonical. Existing package identity cannot be changed after first publication.

### Task 1: Audit release manifest, SDK, permissions, and foreground service

**Files:**
- Modify: `apps/mobile/app.json`
- Modify: `apps/mobile/android/app/build.gradle`
- Modify: `apps/mobile/android/app/src/main/AndroidManifest.xml`
- Modify: `dev/verify-android-permissions.mjs`
- Modify: `tests/release-identity.test.ts`
- Create: `docs/audits/post-v1-play-permissions.md`

**Steps:**
1. Confirm current Play target API/deadlines from official Android/Play docs at
   implementation time; set compile/target without breaking tested minimum SDK.
2. Inventory every merged-manifest permission/component and map it to a shipped
   feature. Reject unexpected permission drift in CI.
3. Validate foreground runtime declarations from plan 18:
   `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_SPECIAL_USE`, service type/property,
   notification behavior, and Play Console foreground-service declaration.
4. Do not request location, contacts, advertising ID, exact alarm, overlay,
   accessibility service, VPN, or broad storage unless a separate approved plan
   adds a real feature.
5. Build/inspect AAB and commit `chore(android): prepare Play policy manifest`.

### Task 2: Establish Play App Signing and upload-key handling

**Files:**
- Modify: `apps/mobile/android/app/build.gradle`
- Modify: `.github/workflows/release.yml`
- Create: `docs/GOOGLE-PLAY-SIGNING.md`
- Modify: `docs/RELEASE-CREDENTIALS.md`

**Steps:**
1. Enroll the app in Play App Signing. Record app-signing certificate SHA-256
   and separate upload certificate SHA-256; never export/store Play's signing
   private key.
2. CI reconstructs upload keystore from secret, imports no debug fallback, signs
   AAB, verifies signer/version/package, and deletes key material.
3. Add documented upload-key rotation/loss procedure and least-privilege Play
   service account.
4. Local tests use an explicit temporary test key and cannot publish.
5. Commit `chore(android): separate Play upload signing`.

### Task 3: Commit localized listing and privacy metadata

**Files:**
- Create: `packaging/google-play/listings/en-US/listing.json`
- Create: `packaging/google-play/listings/es-419/listing.json`
- Create: `packaging/google-play/listings/pt-BR/listing.json`
- Create: `packaging/google-play/listings/fr-FR/listing.json`
- Create: `packaging/google-play/listings/ar/listing.json`
- Create: `packaging/google-play/assets/manifest.json`
- Create: `packaging/google-play/data-safety.md`
- Create: `packaging/google-play/foreground-service.md`
- Create: `tests/google-play-metadata.test.ts`

**Steps:**
1. Each `listing.json` contains title, short/full description, release-note
   templates, privacy/support URLs, category, and contact. The assets manifest
   expands the fixed screenshot IDs `01-browse`, `02-live-mibs`, `03-traps`,
   and `04-tools` for phone and tablet in every locale, plus the 512×512 icon
   and 1024×500 feature graphic; every referenced PNG must exist and be produced
   from the release build.
2. Copy describes actual native capabilities only, states Android foreground
   notification behavior, and does not claim iOS/server features.
3. Data Safety is derived from code/dependencies: local SNMP/diagnostics,
   optional user-directed network access, no automatic telemetry, no ad ID, no
   sale/sharing. Re-run dependency/network audit before final answers.
4. Arabic assets/text are RTL and all locale limits/newlines are tested.
5. Commit `docs(android): add Play listing and policy source`.

### Task 4: Add internal-track upload automation

**Files:**
- Create: `dev/google-play/prepare-upload.mjs`
- Create: `dev/google-play/verify-edit.mjs`
- Modify: `.github/workflows/release.yml`
- Create: `docs/GOOGLE-PLAY-RELEASE.md`

**Steps:**
1. Use the current supported Play Developer API/action, pinned by full commit
   SHA. Authenticate with a least-privilege service-account secret.
2. Upload the already verified AAB to `internal` as draft/in-progress, localized
   notes, without auto-promoting production.
3. Reject reused/non-monotonic versionCode, package/signature mismatch, missing
   metadata, policy declaration drift, or artifact hash differing from release.
4. Workflow output records edit/release ID, versionCode, track, artifact SHA,
   processing status, and link; never credentials.
5. Commit `feat(release): upload Android internal track`.

### Task 5: Internal and closed testing gates

**Files:**
- Create: `docs/audits/post-v1-play-testing.md`
- Modify: `docs/GOOGLE-PLAY-RELEASE.md`

**Steps:**
1. Internal testing on at least one current phone and tablet plus emulator:
   install/update, cold start, MIB import, agent profile, GET/walk/SET safety,
   trap send/receive, foreground runtime kill/restart/notification, diagnostics,
   RTL/themes, offline/failure behavior.
2. Closed testing validates fresh and upgrade cohorts, battery/network behavior,
   accessibility, foreground-service disclosure, crash/ANR/pre-launch reports.
3. Record defects and block promotion until resolved. TestFlight/Play analytics
   do not enable new in-app telemetry.
4. External tester/account availability is evidence-gated, not a reason to skip
   internal/local work.

### Task 6: Staged production and rollback

**Files:**
- Modify: `.github/workflows/release.yml`
- Modify: `docs/GOOGLE-PLAY-RELEASE.md`

**Steps:**
1. Manual protected workflow promotes the exact internal-tested version to
   production at 5%, then 20%, 50%, 100% with explicit approval/checklist.
2. At each stage inspect Play vitals/reviews and app support reports. Do not
   automatically advance.
3. Halt rollout on material regression. Roll forward with higher versionCode;
   do not promise binary rollback where Play disallows it.
4. Record final public listing URL/version and only then update public install
   docs.

### Task 7: Final gates

```bash
rtk pnpm vitest run tests/google-play-metadata.test.ts tests/release-identity.test.ts
rtk pnpm verify:release-metadata
rtk pnpm verify:artifacts
rtk proxy bash -lc 'cd apps/mobile/android && ./gradlew bundleRelease'
```

Verify AAB signature/package/version/permissions, screenshots, listing, policy,
smaller-model release audit, and parent review. Commit local implementation even
if account/review gates remain; commit publication evidence only when real.

## Acceptance criteria

- AAB uses the upload key and Play App Signing, never debug signing.
- Foreground-service type/use/disclosure matches actual plan-18 behavior.
- Internal/closed evidence precedes manual staged production.
- Store availability is not claimed before Play acceptance/public URL.
