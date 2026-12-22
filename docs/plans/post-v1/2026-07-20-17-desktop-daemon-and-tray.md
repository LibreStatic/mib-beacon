# Desktop Daemon and Tray Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Let desktop users run traps, polls, and automation after closing the GUI through an optional single-user daemon with authenticated local IPC and a clear tray/menu-bar status surface.

**Architecture:** Add a standalone Node daemon that exclusively owns the engine, SQLite, secrets, sockets, polling, and automation when enabled. Electron becomes a typed local-IPC client. Unix sockets/named pipes use per-user permissions plus a rotating token; systemd user units, launchd agents, and a Windows user service supervise lifecycle.

**Tech Stack:** Node `net` IPC, Electron Tray/Menu, systemd user services, launchd LaunchAgents, Windows Service, TypeScript, Vitest.

---

**Dependencies:** Plans 01 and 03.

**Non-goals:** Multi-user desktop service, elevated process priority, Windows
critical-process flags, pretending a tray icon prevents termination, or sharing
one database between embedded and daemon engines.

## Locked modes

- `embedded`: current behavior; GUI owns engine and stops it on exit.
- `daemon`: daemon exclusively owns runtime/data; every GUI window is a client.
- Switching modes requires a controlled shutdown, data compatibility check, and
  restart. Two owners can never open the same DB.
- Start at login defaults off. Closing the GUI defaults to leaving an already
  enabled daemon running, with explanatory first-run choice.

### Task 1: Define authenticated local IPC

**Files:**
- Create: `apps/daemon/package.json`
- Create: `apps/daemon/tsconfig.json`
- Create: `apps/daemon/src/protocol.ts`
- Create: `apps/daemon/src/protocol.test.ts`
- Create: `apps/daemon/src/socket-path.ts`
- Create: `apps/daemon/src/socket-path.test.ts`

**Steps:**
1. Protocol messages: hello/challenge/auth, capabilities, typed request/result,
   subscribe/event, status, drain, shutdown, rotate-token.
2. Frame with length-prefix and maximum 64 MiB. Reject malformed/oversized/
   unauthenticated messages, wrong protocol/app version, duplicate IDs, and stale
   generations.
3. Unix socket under runtime directory mode 0700/socket 0600; Windows named pipe
   name includes current user SID hash and validates peer identity where the
   runtime API permits.
4. Add a 256-bit token stored in a user-private 0600 file after ownership/mode
   verification. On Windows set current-user ACL using a small audited platform
   helper; refuse daemon mode if secure ACL cannot be applied.
5. Use challenge-response HMAC so token is not sent directly. Rotate after
   enablement and on explicit revoke.
6. Commit `feat(daemon): define authenticated local IPC`.

### Task 2: Build daemon runtime and ownership lock

**Files:**
- Create: `apps/daemon/src/main.ts`
- Create: `apps/daemon/src/runtime.ts`
- Create: `apps/daemon/src/runtime.test.ts`
- Create: `apps/daemon/src/ownership-lock.ts`
- Create: `apps/daemon/src/ownership-lock.test.ts`
- Modify: `package.json`
- Modify: `pnpm-workspace.yaml`

**Steps:**
1. Lock file contains PID, start time, mode, protocol version, socket, and random
   instance ID; acquisition verifies whether the recorded process is the same
   live instance before treating it as active.
2. Daemon opens persistent SecretStore and engine only after lock and secure IPC
   setup succeed.
3. Shutdown rejects new requests, drains operations/actions for configured
   deadline, closes engine/storage/socket, then releases lock.
4. Crash leaves lock recoverable but never authorizes another instance solely by
   PID reuse.
5. Test two-start race, stale lock, crash, drain, restart, and action/poll
   recovery; commit `feat(daemon): own desktop engine runtime`.

### Task 3: Add service-manager installers

**Files:**
- Create: `packaging/daemon/mibbeacon.service`
- Create: `packaging/daemon/com.librestatic.mibbeacon.daemon.plist`
- Create: `packaging/daemon/windows-service.ps1`
- Create: `apps/daemon/src/service-manager.ts`
- Create: `apps/daemon/src/service-manager.test.ts`
- Create: `docs/DESKTOP-DAEMON.md`

**Steps:**
1. systemd user unit: `Restart=on-failure`, bounded restart delay, hardening
   compatible with network/data access, no root.
2. launchd per-user agent: KeepAlive on crash, not an always-on system daemon.
3. Windows per-user service/task implementation must run in the user's security
   context, set failure recovery, and avoid storing secrets in command arguments.
4. Install/uninstall/start/stop/status are explicit commands and idempotent.
   Start-at-login install is only after user opt-in.
5. Test rendered paths/quoting and dry-run; commit
   `feat(daemon): install per-user service managers`.

### Task 4: Make Electron a daemon client

**Files:**
- Create: `apps/desktop/src/main/daemon-client.ts`
- Create: `apps/desktop/src/main/daemon-client.test.ts`
- Modify: `apps/desktop/src/main/index.ts`
- Modify: `apps/desktop/src/main/bridge.ts`
- Modify: `apps/desktop/src/renderer/engine-proxy.ts`
- Modify: `apps/desktop/src/preload/index.ts`

**Steps:**
1. Test embedded/daemon selection, unavailable daemon, authentication, reconnect,
   event resubscribe, stale generation, uncertain side-effect request, and
   controlled mode switch.
2. In daemon mode, Electron must not create an engine, open DB/secrets, bind trap
   sockets, run polls, or execute actions.
3. Reuse EngineAPI proxy shape but keep private local protocol typed. On
   disconnect, show last confirmed data and uncertain in-flight actions until
   status reconciliation.
4. Mode migration does not copy data: both modes use the same per-user data root,
   but ownership lock ensures exclusive access.
5. Commit `feat(desktop): connect to background daemon`.

### Task 5: Add tray/menu-bar state and controls

**Files:**
- Create: `apps/desktop/src/main/tray.ts`
- Create: `apps/desktop/src/main/tray.test.ts`
- Create: `assets/tray/trayTemplate.png`
- Create: `assets/tray/trayTemplate@2x.png`
- Create: `assets/tray/tray-linux.png`
- Create: `assets/tray/tray-windows.ico`
- Modify: `apps/desktop/src/main/index.ts`

**Steps:**
1. States: embedded, daemon-starting, healthy-active, healthy-idle, paused,
   warning, error, disconnected. Icons have platform-appropriate monochrome/
   template variants and accessible titles.
2. Menu: Open MIB Beacon, runtime state/uptime, active trap receiver/poll/action
   counts, Pause/resume automation, Start/stop receiver where safe, Open runtime
   settings, Quit GUI, Stop daemon and quit.
3. Destructive stop requires confirmation in the GUI or a native dialog that
   states active work impact. `Quit GUI` never stops the daemon.
4. Tray updates are debounced and use confirmed daemon status; disconnect
   switches to warning without inventing stopped state.
5. Test menu/state mapping and commit `feat(desktop): add runtime tray status`.

### Task 6: Add Settings and Command Palette

**Files:**
- Modify: `packages/app/src/screens/SettingsScreen.tsx`
- Modify: `packages/app/src/command-palette.ts`
- Create: `packages/app/src/desktop-runtime-settings.test.ts`
- Modify: `packages/core/src/api/engine-api.ts`

**Steps:**
1. Runtime Settings: embedded/daemon, install status, start at login, close
   behavior, drain timeout, status, retry/reconcile, and open logs.
2. Changing remote service settings uses draft/confirmed/revision states.
   Installation failure restores confirmed mode and shows remediation.
3. Commands: Open runtime status, Start/stop/restart daemon, Pause/resume
   automation, Show/hide window, Quit GUI, Stop daemon and quit.
4. Non-desktop hosts show capability explanations, not controls.
5. Test and commit `feat(app): manage desktop background runtime`.

### Task 7: Cross-platform acceptance

Run unit/full gates and packaged smoke on Linux, Windows, and macOS CI/VM where
available. Validate GUI close/reopen, OS logout/login opt-in, crash restart,
update handoff, two windows, socket/token tamper, and active work reconciliation.

```bash
rtk pnpm vitest run apps/daemon/src apps/desktop/src/main
rtk pnpm typecheck
rtk pnpm lint
rtk pnpm test
rtk pnpm build:desktop
```

Perform tray visual/accessibility review, responsive Settings checks,
smaller-model audit, and parent review. Commit
`test(desktop): verify daemon and tray lifecycle`.

## Acceptance criteria

- Exactly one process owns the desktop engine/data at a time.
- Local IPC is per-user, authenticated, versioned, bounded, and reconnectable.
- Tray and close/quit semantics never imply the daemon stopped when status is
  uncertain.
- Service supervision and persisted recovery—not priority escalation—provide
  resilience.
