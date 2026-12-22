# TestFlight and App Store Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Produce a signed iOS archive, upload it to App Store Connect, validate through TestFlight, and prepare an evidence-gated App Store release.

**Architecture:** Hosted macOS CI archives the existing native iOS project using an Apple Distribution certificate, App Store provisioning, and App Store Connect API key. Source-controlled localized metadata/privacy answers and deterministic screenshots accompany the build. Upload targets TestFlight first; review/release are protected manual gates.

**Tech Stack:** Xcode, xcodebuild, App Store Connect API, TestFlight, GitHub Actions macOS, iOS simulator/physical tester evidence.

---

**Dependencies:** Plans 21 and 22.

**Platform boundary:** iOS remains foreground-only for trap receive/poll runtime.
Metadata and review notes must not imply Android foreground-service behavior.

### Task 1: Audit identity, capabilities, privacy manifest, and entitlements

**Files:**
- Modify: `apps/mobile/app.json`
- Modify: `apps/mobile/ios/MIBBeacon/Info.plist`
- Modify: `apps/mobile/ios/MIBBeacon/MIBBeacon.entitlements`
- Create: `apps/mobile/ios/MIBBeacon/PrivacyInfo.xcprivacy`
- Modify: `tests/release-identity.test.ts`
- Create: `docs/audits/post-v1-ios-capabilities.md`

**Steps:**
1. Keep bundle ID `com.librestatic.mibbeacon`, version synchronized, and monotonic
   build number.
2. Inventory entitlements/usage strings/required-reason APIs from app and
   dependencies. Remove unused capabilities; do not add background modes for
   trap receive.
3. Add privacy manifest declarations supported by code/dependency audit. No
   tracking domain/identifier declaration without an actual feature.
4. Build simulator/device archive metadata tests and commit
   `chore(ios): prepare App Store identity and privacy`.

### Task 2: Add signed App Store archive/export

**Files:**
- Create: `apps/mobile/ios/ExportOptions-AppStore.plist`
- Modify: `.github/workflows/release.yml`
- Create: `docs/APPLE-SIGNING.md`
- Modify: `docs/RELEASE-CREDENTIALS.md`

**Steps:**
1. Provision Apple Distribution P12/password, team ID, App Store Connect key ID/
   issuer/private key, and profile/automatic-signing access as encrypted secrets.
2. Temporary keychain imports certificate, restricts key access, archives
   `iphoneos` Release with current supported Xcode, and exports method
   `app-store-connect`.
3. Inspect archive/IPA: bundle/version/build, arm64 Mach-O, embedded profile,
   entitlements, distribution signature/team, privacy manifest, no debug flags,
   no unexpected files/vendor MIBs.
4. Delete temporary keychain/API key/profile material on every exit.
5. Keep existing unsigned IPA path clearly separate and never upload it.
6. Commit `feat(release): build signed iOS App Store archive`.

### Task 3: Commit localized App Store metadata

**Files:**
- Create: `packaging/app-store/locales/en-US/metadata.json`
- Create: `packaging/app-store/locales/es-AR/metadata.json`
- Create: `packaging/app-store/locales/pt-BR/metadata.json`
- Create: `packaging/app-store/locales/fr-FR/metadata.json`
- Create: `packaging/app-store/locales/ar-SA/metadata.json`
- Create: `packaging/app-store/assets/manifest.json`
- Create: `packaging/app-store/privacy.md`
- Create: `packaging/app-store/review-notes.md`
- Create: `tests/app-store-metadata.test.ts`

**Steps:**
1. Each `metadata.json` contains name, subtitle, description, keywords,
   promotional text, support/privacy URLs, category, copyright, release notes,
   and reviewer contact. The assets manifest expands the fixed screenshot IDs
   `01-browse`, `02-live-mibs`, `03-traps`, and `04-tools` for every required
   iPhone/iPad display class and locale; every referenced PNG must exist and be
   produced from the signed release candidate.
2. Copy claims only tested foreground iOS features and clearly describes LAN
   SNMP purpose/credentials/local data.
3. Privacy answers derive from dependency/network audit and local-only diagnostic
   policy. Test character limits, locale parity, screenshot dimensions, and
   release-note line breaks.
4. Review notes include a fixture/demo path that does not expose production
   credentials or require unavailable private infrastructure.
5. Commit `docs(ios): add App Store metadata source`.

### Task 4: Upload and process in App Store Connect

**Files:**
- Create: `dev/app-store/verify-build.mjs`
- Modify: `.github/workflows/release.yml`
- Create: `docs/APP-STORE-RELEASE.md`

**Steps:**
1. Upload signed IPA using the current Apple-supported Xcode/Transporter/altool
   API-key path. Pin build runner/Xcode and record command version.
2. Poll App Store Connect processing with bounded backoff; fail on Invalid
   Binary, compliance/privacy/metadata errors, or wrong version/build.
3. Attach build to an internal TestFlight group only. Do not auto-submit external
   beta or App Review.
4. Record build ID/version/hash/status/link without secrets.
5. Commit `feat(release): upload signed iOS build`.

### Task 5: TestFlight validation

**Files:**
- Create: `docs/audits/post-v1-testflight.md`
- Modify: `docs/APP-STORE-RELEASE.md`

**Steps:**
1. Internal tester on supported iPhone and iPad: clean install/update, import,
   profiles, GET/walk/SET confirmation, trap foreground behavior, file sharing,
   diagnostics, offline/errors, Arabic/RTL/themes/accessibility.
2. Explicitly verify backgrounding stops/limits receiver as documented and UI
   explains Android/appliance/desktop alternatives.
3. External TestFlight requires beta metadata and any Apple beta review; record
   availability as external evidence.
4. Resolve every crash/energy/network/privacy issue before App Review.

### Task 6: App Review and controlled release

**Files:**
- Modify: `docs/APP-STORE-RELEASE.md`
- Modify: `README.md` only after acceptance

**Steps:**
1. Protected manual workflow/API step attaches the exact TestFlight-tested build,
   metadata, privacy answers, export-compliance response, and review notes.
2. Submit manually, monitor status/reviewer messages, and answer without changing
   product claims. A changed binary gets a new build and repeats TestFlight.
3. Choose manual release or phased release. Roll forward with a new build for
   defects; document removal-from-sale/emergency response.
4. Add public App Store link only after Ready for Distribution evidence.

### Task 7: Final gates

```bash
rtk pnpm vitest run tests/app-store-metadata.test.ts tests/release-identity.test.ts
rtk pnpm verify:release-metadata
rtk pnpm verify:artifacts
```

Hosted macOS must also archive/export/verify/upload. Run smaller-model release/
privacy audit and parent review. Keep external credentials/TestFlight/App Review/
physical-device evidence explicit when unavailable.

## Acceptance criteria

- Uploaded IPA is distribution-signed, correctly provisioned, inspected, and
  distinct from unsigned sideload output.
- Privacy/entitlements/metadata match actual native behavior.
- TestFlight evidence precedes App Review.
- Public availability is never claimed before Apple's final status/link.
