# Runtime Capabilities and Settings Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Give every host and client one typed, testable answer for which post-v1 capabilities are available and why unavailable features are gated.

**Architecture:** Extend `EngineInfo` with a serializable capability registry computed from injected host capabilities, not scattered platform checks. Propagate it unchanged through EngineAPI, Electron IPC, WebSocket proxies, and the app. Authorization remains a separate server concern.

**Tech Stack:** TypeScript, Vitest, existing EngineAPI bridge/proxy, Zustand, React Native/Web.

---

**Dependencies:** None.

**Non-goals:** This plan does not implement any capability. It does not infer
authorization, probe networks, or hide unsupported functionality without an
explanation.

## Locked contract

Add these public types in `packages/core/src/api/engine-api.ts`:

```ts
export type RuntimeHost =
  | 'desktop-embedded'
  | 'desktop-daemon'
  | 'android'
  | 'ios'
  | 'appliance'
  | 'cli-local'
  | 'cli-remote';

export type CapabilityAvailability =
  | { state: 'available' }
  | { state: 'requires-configuration'; reason: string; settingsTarget: string }
  | { state: 'unavailable'; reason: string; alternative?: string };

export interface EngineCapabilities {
  host: RuntimeHost;
  trapReceive: CapabilityAvailability;
  backgroundRuntime: CapabilityAvailability;
  commandDirect: CapabilityAvailability;
  commandShell: CapabilityAvailability;
  smtp: CapabilityAvailability;
  trapForward: CapabilityAvailability;
  resolverSsh: CapabilityAvailability;
  resolverWebDav: CapabilityAvailability;
  localFileWorkspace: CapabilityAvailability;
  applianceApi: CapabilityAvailability;
  diagnosticsExport: CapabilityAvailability;
}
```

`EngineInfo.capabilities` is always present. Adding a new host-dependent feature
without adding a capability key and tests is a review failure.

### Task 1: Add the host-capability input seam

**Files:**
- Modify: `packages/transport/src/types.ts`
- Modify: `packages/transport/src/node/index.ts`
- Modify: `packages/transport/src/react-native/index.ts`
- Test: `packages/transport/src/node/transport.test.ts`
- Test: `packages/transport/src/react-native/tcp.test.ts`

**Step 1: Write failing transport tests**

Assert that Node and React Native transports expose an immutable `host` value and
primitive support flags without importing Electron, Expo, or server modules.

```ts
expect(createNodeTransport({ host: 'desktop-embedded' }).host).toBe('desktop-embedded');
expect(createReactNativeTransport({ host: 'android' }).commands).toBeUndefined();
```

**Step 2: Prove the tests fail**

Run:

```bash
rtk pnpm vitest run packages/transport/src/node/transport.test.ts packages/transport/src/react-native/tcp.test.ts
```

Expected: TypeScript/test failure because the factories accept no `host`.

**Step 3: Add the minimum transport contract**

Add `RuntimeTransportHost` to `packages/transport/src/types.ts`, a readonly
`host` field to `Transport`, and required factory options. Do not derive host
from `process.platform`; desktop embedded, desktop daemon, appliance, and local
CLI are all Node.

**Step 4: Pass the targeted tests**

Run the command from Step 2. Expected: PASS.

**Step 5: Commit**

```bash
rtk git add packages/transport/src/types.ts packages/transport/src/node/index.ts packages/transport/src/node/transport.test.ts packages/transport/src/react-native/index.ts packages/transport/src/react-native/tcp.test.ts
rtk git commit -m "feat(core): identify runtime hosts"
```

### Task 2: Compute and expose `EngineCapabilities`

**Files:**
- Modify: `packages/core/src/api/engine-api.ts`
- Modify: `packages/core/src/engine.ts`
- Modify: `packages/core/src/index.ts`
- Test: `packages/core/src/bridge.test.ts`
- Test: `packages/core/src/notifications.test.ts`

**Step 1: Write the capability matrix test**

Cover every `RuntimeHost`. Assert, at minimum:

- `desktop-embedded`: direct commands and local workspace available; background
  runtime requires daemon configuration.
- `desktop-daemon`: background runtime and direct commands available.
- `android`: background runtime requires foreground-service configuration;
  direct/shell commands and SSH resolver unavailable.
- `ios`: background trap receive unavailable with foreground-only alternative.
- `appliance`: appliance API, direct commands, SMTP, forwarding, and SSH resolver
  available; shell is `requires-configuration`.
- `cli-local`: no long-running UI background runtime.
- `cli-remote`: reports the server registry returned by the appliance rather
  than guessing locally.

**Step 2: Run and observe failure**

```bash
rtk pnpm vitest run packages/core/src/bridge.test.ts packages/core/src/notifications.test.ts
```

Expected: `EngineInfo.capabilities` is missing.

**Step 3: Implement one pure builder**

Create an exported `buildEngineCapabilities(transport, configuration)` pure
function beside the EngineInfo types. Configuration contains only known enabled
state such as `shellActionsEnabled`; feature plans extend it. Never perform I/O
inside the builder.

**Step 4: Return it from `system.info()`**

Update every `createNodeTransport` and `createReactNativeTransport` call site to
pass an explicit host. A grep for a factory call without `host` must return zero.

**Step 5: Run tests and typecheck**

```bash
rtk pnpm vitest run packages/core/src/bridge.test.ts packages/core/src/notifications.test.ts
rtk pnpm typecheck
```

Expected: PASS.

**Step 6: Commit**

```bash
rtk git add packages/core/src packages/transport/src apps packages/app/src
rtk git diff --cached --check
rtk git commit -m "feat(core): expose runtime capabilities"
```

### Task 3: Add reusable prerequisite/capability UI

**Files:**
- Create: `packages/app/src/capabilities.ts`
- Create: `packages/app/src/components/CapabilityGate.tsx`
- Create: `packages/app/src/capabilities.test.ts`
- Modify: `packages/app/src/engine-context.tsx`
- Modify: `packages/app/src/AppRoot.tsx`

**Step 1: Test gate decisions**

Test `capabilityGateModel()` for available, configurable, and unavailable
states. The model must provide title, explanation, optional Settings target, and
optional alternative; it must never return an empty body.

**Step 2: Verify red**

```bash
rtk pnpm vitest run packages/app/src/capabilities.test.ts
```

Expected: module not found.

**Step 3: Implement the pure model and component**

`CapabilityGate` receives the authoritative `EngineInfo`, capability key,
children, `onOpenSettings`, and optional in-context action. It renders children
only for `available`. Required controls stay reachable through scrolling and
have accessible names.

**Step 4: Add engine-info refresh behavior**

Cache the last confirmed `EngineInfo` in app state. A refresh shows the old
confirmed value with an updating marker; a rejection preserves it; an uncertain
disconnect schedules reconciliation. Use a monotonically increasing request
revision so stale responses cannot overwrite newer state.

**Step 5: Pass tests**

```bash
rtk pnpm vitest run packages/app/src/capabilities.test.ts packages/app/src/button-state.test.ts
```

Expected: PASS.

### Task 4: Expose capabilities in Settings and Command Palette

**Files:**
- Modify: `packages/app/src/settings-navigation.ts`
- Modify: `packages/app/src/screens/SettingsScreen.tsx`
- Modify: `packages/app/src/command-palette.ts`
- Modify: `packages/app/src/command-palette.test.ts`
- Modify: `packages/app/src/AppRoot.tsx`

**Step 1: Add failing navigation/palette assertions**

Add `runtime` to `SettingsSectionId` and a
`preferences:runtime-capabilities` command that navigates and scrolls to the
section.

**Step 2: Run red tests**

```bash
rtk pnpm vitest run packages/app/src/settings-navigation.test.ts packages/app/src/command-palette.test.ts
```

Expected: missing section/command.

**Step 3: Implement the Runtime & capabilities section**

Show host, engine version, and every capability with text plus icon. A
configurable item links to its exact Settings target. Do not add toggles for
facts the user cannot change.

**Step 4: Run green tests**

Run the command from Step 2. Expected: PASS.

**Step 5: Commit**

```bash
rtk git add packages/app/src
rtk git diff --cached --check
rtk git commit -m "feat(app): explain runtime capabilities"
```

### Task 5: Cross-host and responsive acceptance

**Files:**
- Modify: `apps/desktop/src/main/index.ts`
- Modify: `apps/server/src/server.ts`
- Modify: `apps/mobile/App.tsx`
- Test: `tests/runtime-capabilities.test.ts`

**Step 1: Add a release-metadata-style source audit**

Assert every host entrypoint supplies the intended host and every capability key
has a user-visible label.

**Step 2: Run final automated gates**

```bash
rtk pnpm vitest run tests/runtime-capabilities.test.ts packages/app/src/capabilities.test.ts packages/app/src/command-palette.test.ts
rtk pnpm typecheck
rtk pnpm lint
rtk pnpm test
rtk pnpm build:desktop
```

Expected: all commands exit 0.

**Step 3: Validate UI**

Use the browser at approximately 390×844, 768×1024, and 1440×900. Confirm the
capability list scrolls, has no blank unavailable state, and remains readable
under hostile light/dark themes and 130% text scaling. Make a quick Android
emulator pass and confirm Android-specific alternatives.

**Step 4: Smaller-model audit and parent review**

Run the required fallback review from `README.md`. Fix every accepted finding,
repeat targeted tests, and record rejected findings with evidence.

**Step 5: Final commit**

```bash
rtk git add packages apps tests
rtk git diff --cached --check
rtk git commit -m "test(app): validate runtime capability gating"
```

## Acceptance criteria

- Every host returns a complete typed capability registry.
- Capability and authorization are never conflated.
- Unsupported features explain why and provide a valid alternative or settings
  action.
- No new feature plan needs a raw `Platform.OS` or `process.platform` check in
  shared app code.
- Browser, Android, bridge, typecheck, lint, and full tests are green.

