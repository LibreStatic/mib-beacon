# MIB Beacon Post-v1 Implementation Plans

This directory turns every genuine post-v1 declaration in `README.md`,
`docs/plans/00-product-vision.md`, plans 01–10, and `DESIGN.md` into a bounded,
decision-complete implementation plan. The plans are intentionally verbose: the
executor is assumed to be a capable but smaller/faster model with no prior
knowledge of this repository.

## Source-of-truth rules

1. `docs/plans/COMPLETION-AUDIT.md` decides whether a feature already exists.
2. `README.md` and `docs/plans/00-product-vision.md` define intended product scope.
3. An old `Out of scope` paragraph is a lead, not proof that work is still missing.
4. Before executing any plan, compare its assumptions with current `HEAD`. If a
   later change already delivered a task, add evidence to the plan and skip that
   task rather than reimplementing it.
5. Do not fold external account, signing, moderation, or store-review evidence
   into local implementation status.

## Global execution contract

Every plan in this directory uses the following contract in addition to its
feature-specific steps.

- Start in a dedicated worktree created from a clean, current `master`.
- Read `AGENTS.md`, this file, the selected plan, its dependencies, and every
  referenced source file before editing.
- Use `@using-superpowers`, `@test-driven-development`,
  `@executing-plans`, and `@verification-before-completion`.
- Use `rtk` in front of shell commands, including every segment of a command
  chain. Use `rtk proxy` only when filtered output hides required evidence.
- Work one plan at a time and follow its tasks in order. Do not begin a
  dependent plan until all dependency acceptance gates are green.
- Keep each code change in the red/green/refactor loop. Each numbered step
  should take roughly two to five minutes.
- Stage only files named by the current task. Run `rtk git diff --cached --check`
  and inspect the staged snapshot before every commit.
- A prose instruction ending in `commit \`<message>\`` is an exact checkpoint,
  not a suggestion. Run the following commands with only that task's named
  paths substituted for `<task-paths>`:

  ```bash
  rtk git add -- <task-paths>
  rtk git diff --cached --check
  rtk git diff --cached
  rtk git commit -m "<message>"
  ```

- Do not silently relax security, licensing, accessibility, platform, or test
  requirements to make a task pass.
- If current source structure differs from a referenced path, locate the
  replacement by symbol, update the plan's implementation note, and keep the
  architectural boundary. Stop if the boundary itself no longer exists.

## Cross-cutting product requirements

Every UI-bearing plan must explicitly satisfy these requirements:

- Expose user-changeable behavior in Settings.
- Add keyboard-suitable behavior to the global Command Palette.
- Keep prerequisite-dependent screens nonblank, explain what is missing, and
  provide create/select/permission actions in context.
- Keep remote drafts separate from last-confirmed state. Show queued, updating,
  success, error, and uncertain states; reject stale responses; roll back
  authoritative failures; reconcile uncertain outcomes.
- Keep content reachable at compact, medium, and expanded breakpoints with
  deliberate scrolling where reflow would be unreliable.
- Preserve runtime WCAG 2.2 AA repair for imported and bundled themes, readable
  disabled controls, screen-reader names, focus order, 130% font scaling, and
  reduced-motion behavior.
- Run a browser pass at phone, tablet, and desktop sizes. Native changes also
  require a quick Android emulator pass when an SDK/AVD is available.
- Ask a smaller validation agent to audit the implementation in this fallback
  order: Luna 5.6 medium, Terra 5.6 medium, then Opus 4.8 medium. The parent
  model must independently review the diff and the subagent findings.

## Stable post-v1 boundaries

- MIB Beacon remains GPL-3.0-or-later and self-hosted.
- The team/NOC deployment is a management-network appliance, not a SaaS
  collector.
- Each tenant owns a separate engine process, data directory, SQLite database,
  and secret key. A separate control database owns identities and routing.
- Local password/TOTP supports bootstrap and break-glass; optional OIDC provides
  SSO. Human roles are `appliance-admin`, `tenant-admin`, `operator`, and
  `viewer`; service accounts have explicit tenant scopes.
- The appliance exposes versioned `/api/v1` JSON plus authenticated,
  tenant-bound WebSocket events. Internal `EngineAPI` dispatch is not public.
- The CLI supports both local-engine and remote-appliance profiles with one
  command vocabulary.
- Diagnostics remain local and export-only. No automatic telemetry or crash
  upload is introduced.
- Vendor MIB payloads are never bundled. A pack manager may download only after
  signed-manifest verification and explicit license/size consent.
- Automatic external MIB resolution without the configured consent policy
  remains prohibited.
- MIB editing means a validated text workspace with semantic diff, not a visual
  ASN.1 generator.
- Arbitrary command actions have two separate tiers: direct executable/argv and
  full shell scripts. The shell tier is off by default and appliance-admin-only.
- Desktop tray UI communicates state to the user; it is not an operating-system
  survival primitive. Service managers, Android foreground-service integration,
  persisted work, restart, and reconciliation provide lifecycle resilience.
- iOS trap receive remains foreground-only.

## Dependency order

| Wave | Plan | Depends on | Primary result |
| --- | --- | --- | --- |
| 0 | [01 Runtime capabilities](2026-07-20-01-runtime-capabilities-and-settings.md) | — | Host capability contract |
| 0 | [02 Localization and RTL](2026-07-20-02-localization-and-rtl.md) | 01 | Five locales and bidi-safe UI |
| 1 | [03 Automation runtime](2026-07-20-03-automation-action-runtime.md) | 01 | Durable action queue/executors |
| 1 | [04 Trap/watch actions](2026-07-20-04-trap-and-watch-action-surfaces.md) | 02, 03 | Rule authoring and state UI |
| 1 | [05 MIB workspace/diff](2026-07-20-05-mib-source-workspace-and-semantic-diff.md) | 01, 02 | Safe text editing and compare |
| 1 | [06 Resolver protocols](2026-07-20-06-resolver-remote-protocols-and-browsing.md) | 01, 02 | SFTP/SCP/WebDAV/FTP browse |
| 1 | [07 Resolver health](2026-07-20-07-resolver-source-health.md) | 06 | Health probes and dashboard |
| 1 | [08 Vendor packs](2026-07-20-08-on-demand-vendor-mib-packs.md) | 01, 02 | Signed on-demand packs |
| 1 | [09 Parser responsiveness](2026-07-20-09-parser-responsiveness-and-worker-offload.md) | 01 | Evidence-gated worker offload |
| 1 | [10 Switch mapper](2026-07-20-10-switch-port-mapper.md) | 01, 02 | Standards-based L2 map |
| 1 | [11 Cisco snapshot](2026-07-20-11-cisco-device-snapshot.md) | 10 | Read-only Cisco inventory |
| 1 | [12 Monitoring exports](2026-07-20-12-prometheus-and-zabbix-exports.md) | 01, 02 | Prometheus/Zabbix configs |
| 2 | [13 Appliance identity](2026-07-20-13-appliance-control-plane-auth-tenancy.md) | 01 | Auth, tenancy, RBAC |
| 2 | [14 Tenant engines](2026-07-20-14-appliance-tenant-engine-workers.md) | 13 | Process/data isolation |
| 2 | [15 Appliance API/UI](2026-07-20-15-appliance-api-and-admin-ui.md) | 02, 03, 05–08, 10–14, 21 | Versioned remote surface |
| 2 | [16 Appliance operations](2026-07-20-16-appliance-deployment-backup-and-operations.md) | 15 | Hardened deployment/restore |
| 2 | [17 Desktop daemon/tray](2026-07-20-17-desktop-daemon-and-tray.md) | 01, 03 | Always-on local runtime |
| 2 | [18 Android foreground runtime](2026-07-20-18-android-foreground-runtime.md) | 01, 03 | OS-supported Android runtime |
| 2 | [19 Local CLI](2026-07-20-19-local-cli-and-scripting.md) | 03, 05–08, 10–12, 21 | Stable local scripting surface |
| 1 | [21 Local diagnostics](2026-07-20-21-local-diagnostics-and-issue-guide.md) | 01, 02 | Redacted export and issue guide |
| 3 | [20 Remote CLI](2026-07-20-20-remote-cli-and-api-client.md) | 15, 19 | Authenticated remote scripting |
| 3 | [22 Motion/visual regression](2026-07-20-22-motion-and-visual-regression.md) | 02 | Reduced-motion and snapshots |
| 3 | [23 Linux repos/Snap](2026-07-20-23-linux-package-repositories-and-snap.md) | 17 | apt/COPR/Snap delivery |
| 3 | [24 WinGet/Homebrew](2026-07-20-24-winget-and-homebrew.md) | 17 | Desktop catalogs |
| 3 | [25 Google Play](2026-07-20-25-google-play-release.md) | 18, 21, 22 | Play production path |
| 3 | [26 TestFlight/App Store](2026-07-20-26-testflight-and-app-store.md) | 21, 22 | Signed Apple publication |
| 4 | [27 Roadmap reconciliation](2026-07-20-27-roadmap-documentation-reconciliation.md) | Plans actually delivered | Honest public status |

Plans in the same wave may be implemented independently only when they do not
share migrations or the same host entrypoint. Plans 03→04, 06→07,
10→11, 13→14→15→16, 21→19, 15+19→20, and the explicit release dependencies are
strictly sequential.

## Declaration traceability

| Declaration | Source | Disposition |
| --- | --- | --- |
| Trap sound, command, email, forward actions | README; plans 00, 05 | Plans 03–04 |
| Watch actions beyond OS notification | plans 08 | Plans 03–04 |
| Headless/scheduled polling and receiver | plans 05, 08, 10 | Plans 16–18 |
| Android background receive | plan 05 | Plan 18 |
| Switch port mapper | README; plans 00, 08 | Plan 10 |
| Cisco snapshot | README; plans 00, 04, 08 | Plan 11 |
| Prometheus and Zabbix exports | README; plans 00, 08 | Plan 12 |
| CLI and scripting | README; plan 00 | Plans 19–20 |
| MIB module compare and MIB editing | plan 03 | Plan 05 |
| SFTP/SCP, FTP browse, WebDAV | plan 07 | Plan 06 |
| Source health monitoring/dashboard | plan 07 | Plan 07 |
| Vendor MIB packs/licensing | plan 06 | Plan 08 |
| Parser worker if responsiveness fails | plan 01 | Plan 09 |
| Team/NOC server path | plan 01 | Plans 13–16 |
| Full i18n and RTL | plan 09 | Plan 02 |
| Animation polish and screenshot automation | plan 09 | Plan 22 |
| Crash reports/telemetry reconsideration | plan 10 | Plan 21, local-only |
| apt/COPR, Snap, WinGet, Homebrew | plan 10 | Plans 23–24 |
| Play Store and signed TestFlight/App Store | plan 10 | Plans 25–26 |
| Headless/server distribution | plan 10 | Plan 16 |

## Items deliberately not replanned

- Custom/imported themes and runtime contrast normalization are complete.
- SNMPv3 notification sending is complete.
- The Live MIB device-value grid and editors are complete.
- Windows Authenticode and macOS signing/notarization workflow foundations
  already exist; later publication plans reuse them and distinguish missing
  credentials/live evidence.
- Auto-resolution without the configured user consent policy remains prohibited.
- Bundling third-party vendor MIB payloads remains prohibited.
- An iOS background trap receiver is not promised.

## Required final evidence for each implementation plan

1. Targeted red/green test transcript.
2. `rtk pnpm typecheck`, `rtk pnpm lint`, and `rtk pnpm test` with no new
   failures, unless the plan documents a narrower pre-commit batch and a final
   full gate.
3. Relevant build/package command.
4. Mobile/tablet/desktop browser evidence for UI work.
5. Android emulator evidence for native Android work.
6. Accessibility and hostile-theme evidence for new screens.
7. Smaller-model review findings plus the parent model's disposition of every
   finding.
8. `rtk git status --short`, `rtk git diff --check`, and a scoped staged diff.

External account approvals, marketplace moderation, physical Apple hardware, and
credentials may remain recorded gates. They never justify skipping locally
testable code, schema, packaging, or documentation work.
