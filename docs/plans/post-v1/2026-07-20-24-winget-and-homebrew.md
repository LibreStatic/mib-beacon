# WinGet and Homebrew Distribution Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Generate, validate, smoke-test, and prepare submissions for signed MIB Beacon releases in WinGet and Homebrew Cask.

**Architecture:** Release automation derives catalog manifests from the canonical version and published immutable assets after signature/checksum verification. Repository-local templates/tests produce submission-ready files, but external upstream pull requests remain explicit human-reviewed gates.

**Tech Stack:** WinGet manifest schemas/tools, Windows Sandbox, Homebrew Cask, macOS VM/runner, GitHub Actions.

---

**Dependencies:** Plan 17 and the existing signed Windows/macOS release workflow.

## Locked identities

- WinGet package ID: `LibreStatic.MIBBeacon`.
- Homebrew cask token: `mib-beacon`.
- Product: `MIB Beacon`; publisher: `LibreStatic`.
- Stable releases only; prereleases are never submitted to community catalogs.

### Task 1: Generate WinGet manifests

**Files:**
- Create: `packaging/winget/manifest.template.yaml`
- Create: `packaging/winget/installer.template.yaml`
- Create: `packaging/winget/locale.en-US.template.yaml`
- Create: `packaging/winget/generate.mjs`
- Create: `tests/winget-manifest.test.ts`

**Steps:**
1. Generate current schema version, package version, signed NSIS x64 installer
   URL/SHA-256, installer switches/scope, upgrade code/product code if required,
   release date/notes URL, license/homepage, tags, and file extensions.
2. Reject prerelease, unsigned installer, mutable URL, checksum mismatch,
   version/tag mismatch, or missing uninstall/upgrade metadata.
3. Run `winget validate` on Windows and official sandbox test against the
   generated manifest.
4. Verify install, launch smoke, upgrade, file association, daemon opt-in
   remains off, uninstall.
5. Commit `feat(release): generate WinGet manifests`.

### Task 2: Generate Homebrew Cask

**Files:**
- Create: `packaging/homebrew/mib-beacon.rb`
- Create: `packaging/homebrew/generate.mjs`
- Create: `tests/homebrew-cask.test.ts`

**Steps:**
1. Use notarized universal DMG or explicit architecture blocks if artifacts stay
   split. Include immutable URL/SHA, name/desc/homepage, `app "MIB Beacon.app"`,
   zap paths limited to user-created app support/cache/preferences, and caveats
   for daemon enablement.
2. Reject prerelease, unnotarized/unstapled DMG, mutable URL, checksum/version
   mismatch, or destructive zap outside MIB Beacon paths.
3. Run `brew style`, `brew audit --new-cask`, install, launch smoke, upgrade,
   uninstall, and zap on clean macOS.
4. Commit `feat(release): generate Homebrew Cask`.

### Task 3: Add release preparation and provenance gates

**Files:**
- Create: `dev/prepare-package-catalogs.mjs`
- Modify: `.github/workflows/release.yml`
- Modify: `tests/release-identity.test.ts`
- Create: `docs/PACKAGE-CATALOGS.md`
- Create: `docs/INSTALL-WINGET.md`
- Create: `docs/INSTALL-HOMEBREW.md`

**Steps:**
1. After stable GitHub Release publication, download published assets/checksums,
   verify Authenticode/Developer ID/Gatekeeper/stapling, then generate catalog
   bundles.
2. Attach catalog bundle plus checksums/attestation to release.
3. Do not automatically open upstream PRs. Document exact sparse checkout,
   validation, one-version-per-PR, reviewer response, and update procedure.
4. Keep both install guides explicitly `external-gated` with validation commands
   but no claimed public install path until the corresponding upstream
   submission is accepted.
5. Assert README install commands only appear after upstream acceptance, not
   merely local generation.
6. Commit `feat(release): prepare desktop catalog submissions`.

### Task 4: External submission evidence and acceptance

1. WinGet: submit one version to `microsoft/winget-pkgs`, capture validation/
   sandbox/moderation evidence and final `winget install LibreStatic.MIBBeacon`.
2. Homebrew: submit to `Homebrew/homebrew-cask`, capture audit/review evidence and
   final `brew install --cask mib-beacon`.
3. If external acceptance is unavailable, mark it blocked without weakening
   local tests or claiming availability.
4. Run:

```bash
rtk pnpm vitest run tests/winget-manifest.test.ts tests/homebrew-cask.test.ts tests/release-identity.test.ts
rtk pnpm verify:release-metadata
rtk pnpm verify:artifacts
```

5. Run smaller-model packaging audit and parent review. Commit
   `docs(release): record desktop catalog evidence` only when evidence exists.

## Acceptance criteria

- Generated manifests reference only signed/notarized immutable stable assets.
- Official validation and clean-machine install/upgrade/uninstall pass.
- External catalog acceptance is never claimed before upstream evidence.
- Background daemon remains explicit opt-in after catalog installation.
