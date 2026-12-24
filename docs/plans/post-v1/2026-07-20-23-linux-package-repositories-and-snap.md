# Linux Package Repositories and Snap Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Distribute signed deb/rpm updates through apt/COPR and add a confined Snap package with install, update, rollback, and trap/daemon capability guidance.

**Architecture:** Reuse verified electron-builder deb/rpm artifacts. Generate a static signed apt repository for GitHub Pages, build RPMs in COPR from a source archive/spec, and add an electron-builder Snap target with least-required plugs. Release workflows prepare and validate metadata; external publication requires configured credentials and explicit release gates.

**Tech Stack:** electron-builder, apt repository metadata/GPG, COPR, Snapcraft, GitHub Actions, Linux VMs.

---

**Dependencies:** Plan 17. The appliance/container distribution from plan 16 is
independent of these desktop Linux package channels.

### Task 1: Strengthen deb/rpm package metadata and daemon integration

**Files:**
- Modify: `apps/desktop/package.json`
- Create: `packaging/linux/postinstall.sh`
- Create: `packaging/linux/preremove.sh`
- Create: `tests/linux-package-metadata.test.ts`

**Steps:**
1. Assert package ID/version/arch, desktop/icons, license, dependencies,
   file associations, service-manager assets, and uninstall cleanup.
2. Never enable daemon/start-at-login during install. Install service templates
   only; user enables through Settings.
3. Preserve user data/config across upgrade/uninstall unless explicit purge.
4. Test deb/rpm extraction and commit `feat(packaging): prepare repository packages`.

### Task 2: Build signed static apt repository

**Files:**
- Create: `packaging/apt/build-repo.sh`
- Create: `packaging/apt/verify-repo.sh`
- Create: `packaging/apt/mib-beacon.sources`
- Create: `docs/INSTALL-APT.md`
- Modify: `.github/workflows/release.yml`

**Steps:**
1. Generate `pool`, `dists/stable/main/binary-{amd64,arm64}`, Packages/Release,
   compressed indexes, InRelease/Release.gpg, and immutable version entries.
2. Signing key comes from GitHub secret/hardware-compatible CI integration;
   public key/fingerprint is committed, private key never is.
3. Default documented URL is the configured GitHub Pages project path; workflow
   has one variable and refuses placeholder publication.
4. Verify signatures, checksums, architecture/version, clean Debian/Ubuntu
   install, upgrade previous→current, rollback pin/manual downgrade, launch, and
   uninstall.
5. Pages publication occurs only for stable tags after artifact/signature tests.
6. Commit `feat(release): publish signed apt repository`.

### Task 3: Add COPR source RPM

**Files:**
- Create: `packaging/rpm/mib-beacon.spec`
- Create: `packaging/rpm/build-srpm.sh`
- Create: `packaging/rpm/verify-copr.sh`
- Create: `docs/INSTALL-COPR.md`
- Modify: `.github/workflows/release.yml`

**Steps:**
1. Build a reproducible source archive/spec; do not upload a prebuilt foreign RPM
   as the source package unless COPR policy explicitly requires that model.
2. Spec installs application/desktop/icons/service assets under standard paths
   and does not start daemon.
3. Local mock/Fedora container builds/install/launch/uninstall.
4. COPR API token/project publication is external-gated. Project default
   `librestatic/mib-beacon`; record moderation/availability separately.
5. Commit `feat(release): add COPR package source`.

### Task 4: Add Snap packaging

**Files:**
- Modify: `apps/desktop/package.json`
- Create: `packaging/snap/snapcraft.yaml`
- Create: `packaging/snap/verify-snap.sh`
- Create: `docs/INSTALL-SNAP.md`
- Modify: `.github/workflows/release.yml`

**Steps:**
1. Use `packaging/snap/snapcraft.yaml` as the single Snap policy source and stage
   the verified Electron Linux output into it. Configure name `mib-beacon`,
   stable confinement, desktop integration, and only required plugs (`network`,
   `network-bind`, desktop/wayland/x11, and audio only when plan 04 sound
   actions are present). Do not add removable-media access in this plan.
2. Document that privileged UDP 162 and daemon/service-manager behavior may be
   constrained; use configurable unprivileged port and Snap-supported background
   behavior rather than classic confinement.
3. Build with current official Electron Snap guidance. Run `snap-review`, install
   in a clean VM, launch, SNMP GET, trap receive on allowed port, update channel,
   revert, and remove.
4. Store upload credentials/name ownership are external gates. Stable channel
   promotion requires manual approval after candidate smoke.
5. Commit `feat(release): package confined Snap`.

### Task 5: Provenance and cross-distro acceptance

**Files:**
- Modify: `.github/workflows/release.yml`
- Modify: `dev/scan-release-artifacts.mjs`
- Create: `docs/audits/post-v1-linux-channels.md`

**Steps:**
1. Produce checksums, SBOM/license inventory, and GitHub artifact attestations
   for deb/rpm/source RPM/Snap/repository metadata.
2. Ensure no vendor MIBs, credentials, test keys, or mutable latest-only URL is
   embedded.
3. Test Ubuntu/Debian apt, Fedora COPR/local RPM, and Ubuntu Snap. Record external
   store/repo publication separately from local validation.
4. Run release metadata, license, artifact scan, smaller-model packaging audit,
   and parent review. Commit `test(release): verify Linux distribution channels`.

## Acceptance criteria

- apt repository metadata/artifacts are signed and clean-VM upgrade tested.
- COPR source/spec is reproducible and policy-compatible.
- Snap uses least privilege and honestly documents port/background limitations.
- No installer enables background execution without user consent.
