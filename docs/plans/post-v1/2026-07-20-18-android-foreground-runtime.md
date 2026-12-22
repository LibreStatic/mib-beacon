# Android Foreground Runtime Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Keep explicitly selected trap receiving, polls, and automation active on Android through an OS-visible foreground service and persistent notification.

**Architecture:** A Kotlin `HeadlessJsTaskService` promotes itself immediately to a `specialUse` foreground service and starts an indefinite (`timeout = 0`) registered React Native headless task. That task owns one engine instance when the UI is absent; foreground UI connects to the same runtime coordinator rather than creating a second engine. Persistent SQLite state allows restart and reconciliation.

**Tech Stack:** Android/Kotlin, React Native 0.81 Headless JS, foreground-service notification, existing React Native transport/engine, Vitest/JUnit/emulator.

---

**Dependencies:** Plans 01 and 03.

**Platform policy:** This is Android-only. iOS remains foreground-only and must
show an explicit alternative. A foreground notification improves Android
lifecycle eligibility but does not guarantee the OS will never terminate the
process.

### Task 1: Prove one headless engine can own the runtime

**Files:**
- Create: `apps/mobile/src/background/runtime.ts`
- Create: `apps/mobile/src/background/runtime.test.ts`
- Modify: `apps/mobile/index.js`
- Modify: `apps/mobile/App.tsx`

**Steps:**
1. Add a `MobileRuntimeCoordinator` state machine: stopped, starting, running,
   paused, stopping, failed, reconciling. It owns the sole engine promise and
   reference-counted UI/background clients.
2. Register `MibBeaconBackgroundRuntime` using
   `AppRegistry.registerHeadlessTask`.
3. Headless task starts/reuses coordinator, waits until a native stop signal,
   then drains and resolves. It touches no UI.
4. Test simultaneous UI/task start, double start, task stop, engine failure,
   app foreground/background, and stale native events.
5. Commit `feat(android): coordinate one background engine`.

### Task 2: Implement native foreground service and notification

**Files:**
- Create: `apps/mobile/android/app/src/main/java/com/librestatic/mibbeacon/runtime/MibBeaconRuntimeService.kt`
- Create: `apps/mobile/android/app/src/main/java/com/librestatic/mibbeacon/runtime/RuntimeNotification.kt`
- Create: `apps/mobile/android/app/src/test/java/com/librestatic/mibbeacon/runtime/RuntimeNotificationTest.kt`
- Modify: `apps/mobile/android/app/src/main/AndroidManifest.xml`
- Create/modify: Android notification icons/resources

**Steps:**
1. Declare `FOREGROUND_SERVICE`,
   `FOREGROUND_SERVICE_SPECIAL_USE`, service type `specialUse`, and
   `PROPERTY_SPECIAL_USE_FGS_SUBTYPE` explaining continuous user-requested local
   network SNMP monitoring/trap receipt. Record the Play review gate.
2. `onCreate/onStartCommand` creates channel and calls `startForeground` within
   five seconds before starting JS work.
3. Use `HeadlessJsTaskConfig("MibBeaconBackgroundRuntime", data, 0, true)`;
   timeout 0 is the verified RN long-running-task contract.
4. Notification is ongoing and shows active/paused/warning/error, receiver/poll/
   queued-action counts, and Open/Pause-or-resume/Stop actions. Stop is explicit
   and persists user intent before shutdown.
5. `START_STICKY` may request recreation, but recreation starts work only when
   persisted `runtimeEnabled` is true. Never restart after user Stop/force-stop.
6. Test channel/intent/state rendering and commit
   `feat(android): add foreground runtime service`.

### Task 3: Add native module and durable control state

**Files:**
- Create: `apps/mobile/android/app/src/main/java/com/librestatic/mibbeacon/runtime/MibBeaconRuntimeModule.kt`
- Create: `apps/mobile/android/app/src/main/java/com/librestatic/mibbeacon/runtime/MibBeaconRuntimePackage.kt`
- Modify: `apps/mobile/android/app/src/main/java/com/librestatic/mibbeacon/MainApplication.kt`
- Create: `apps/mobile/src/background/native.ts`
- Create: `apps/mobile/src/background/native.test.ts`

**Steps:**
1. Native API: `status`, `start`, `pause`, `resume`, `stop`, `setStartAfterBoot`,
   and events with monotonic revision. No generic Intent/action surface.
2. Persist only enabled/paused/start-after-boot/last-stop-reason/revision in
   private SharedPreferences. Engine configuration remains in existing stores.
3. JS maintains confirmed/draft status and ignores stale native revisions.
   Lost response becomes uncertain and calls `status`.
4. Validate service-start restrictions and return structured
   `FOREGROUND_START_NOT_ALLOWED`, permission, notification-disabled, and
   special-use errors.
5. Test and commit `feat(android): bridge foreground runtime control`.

### Task 4: Add optional boot restart

**Files:**
- Create: `apps/mobile/android/app/src/main/java/com/librestatic/mibbeacon/runtime/RuntimeBootReceiver.kt`
- Create: `apps/mobile/android/app/src/test/java/com/librestatic/mibbeacon/runtime/RuntimeBootReceiverTest.kt`
- Modify: `apps/mobile/android/app/src/main/AndroidManifest.xml`

**Steps:**
1. Start-after-boot defaults off and requires an explicit Settings opt-in that
   explains persistent notification and Android restrictions.
2. Receiver handles documented boot/package-replaced actions only when both
   `runtimeEnabled` and `startAfterBoot` are true and user did not Stop.
3. Acquire the Headless JS wake lock before returning when starting from the
   receiver. Catch/report `ForegroundServiceStartNotAllowedException`.
4. Do not request battery-optimization exemption automatically. Provide a
   Settings deep link and factual guidance only.
5. Test opt-out/force-stop-equivalent state/version-specific failures; commit
   `feat(android): optionally resume runtime after boot`.

### Task 5: Reconcile work after process death

**Files:**
- Modify: `packages/core/src/tools/service.ts`
- Modify: `packages/core/src/automation/scheduler.ts`
- Modify: `packages/core/src/snmp/receiver.ts`
- Create: `apps/mobile/src/background/recovery.test.ts`

**Steps:**
1. On start, reconcile poll due times without burst replay: one immediate sample
   maximum/series, then normal cadence.
2. Restart trap receiver from last confirmed configuration; UDP packets lost
   while dead are explicitly unrecoverable and shown as a runtime gap.
3. Automation leased during death follows plan 03 uncertain/recovery rules.
4. Persist runtime start/stop/crash/gap records for diagnostics and UI.
5. Test SIGKILL-style restart using process/store fixtures; commit
   `feat(android): reconcile background runtime state`.

### Task 6: Build Settings, status, and commands

**Files:**
- Modify: `packages/app/src/screens/SettingsScreen.tsx`
- Modify: `packages/app/src/command-palette.ts`
- Create: `packages/app/src/android-runtime-settings.test.ts`
- Modify: `packages/app/src/AppRoot.tsx`

**Steps:**
1. Android Runtime Settings: enable, pause/resume, start after reboot, notification
   status/channel link, battery guidance, active components, last gap/error.
2. Enabling requires a clear summary and notification permission where required.
   If no trap/poll/action is configured, offer create/select in context.
3. Commands: Start/stop/pause/resume background runtime, Open Android runtime
   settings, Open notification settings.
4. iOS/web/desktop render capability explanation and correct alternative.
5. Test and commit `feat(app): manage Android foreground runtime`.

### Task 7: Emulator/device and policy acceptance

Run:

```bash
rtk pnpm vitest run apps/mobile/src/background packages/app/src/android-runtime-settings.test.ts
rtk pnpm typecheck
rtk pnpm lint
rtk pnpm test
rtk proxy bash -lc 'cd apps/mobile/android && ./gradlew testDebugUnitTest assembleDebug'
```

On emulator: start, background, swipe activity away, reopen, pause/resume from
notification, stop, process kill/recreation, reboot opt-in/out, notification
permission denied, network change, battery saver, and active trap/poll/action
reconciliation. Record device/API level and `adb logcat` evidence. Validate
Settings at three breakpoints, accessibility/RTL/themes, smaller-model audit,
and parent review. Commit `test(android): verify foreground runtime lifecycle`.

## Acceptance criteria

- Foreground notification is present whenever the background runtime is active.
- Only one JS engine runtime owns mobile data/sockets/schedules.
- User Stop is durable and never counteracted by sticky/boot restart.
- Process death produces explicit gaps/uncertain work and deterministic
  reconciliation rather than duplicate side effects.

