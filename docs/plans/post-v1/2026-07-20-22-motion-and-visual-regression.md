# Motion and Visual Regression Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add restrained, configurable motion polish and a deterministic visual-regression matrix for responsive, themed, localized UI.

**Architecture:** Define semantic motion tokens and one reduced-motion resolver used by shared components. Use existing React Native animation primitives rather than per-screen libraries. Playwright captures deterministic web/server fixtures with animation disabled, while Android layout smoke covers native-only behavior.

**Tech Stack:** React Native Animated/LayoutAnimation where supported, TypeScript, Playwright, Vitest, existing audit fixtures.

---

**Dependencies:** Plan 02.

## Motion policy

- System reduced-motion is authoritative by default.
- User override: System, Reduce, Full; persisted in Settings.
- No animation is required to understand state, no flashing, no parallax, no
  continuous decorative animation, and no delayed access to controls.
- Durations: instant 0, fast 120 ms, normal 180 ms, slow 240 ms. Easing tokens
  are centralized.
- Visual-regression mode forces instant motion and stable time/random/network.

### Task 1: Add motion tokens and preference resolution

**Files:**
- Create: `packages/ui/src/motion.ts`
- Create: `packages/ui/src/motion.test.ts`
- Modify: `packages/ui/src/index.ts`
- Create: `packages/app/src/motion-preference.ts`
- Create: `packages/app/src/motion-preference.test.ts`
- Modify: `packages/app/src/store.ts`

**Steps:**
1. Test system/user/capture precedence, storage hydration, stale writes, and
   platform changes.
2. Export semantic transitions: fade, panel, dialog, toast, disclosure, status,
   reorder. Reduced variants are instant or short opacity-only.
3. Persist `mibbeacon:motion:v1`; invalid values fall back System.
4. Commit `feat(ui): add semantic motion preferences`.

### Task 2: Apply motion to shared primitives

**Files:**
- Modify: `packages/ui/src/primitives.tsx`
- Modify: `packages/ui/src/dialog.tsx`
- Modify: `packages/app/src/components/ToastHost.tsx`
- Modify: `packages/app/src/components/CommandPalette.tsx`
- Modify: `packages/app/src/components/SplitWorkspace.tsx`
- Modify: `packages/app/src/components/VerticalDockWorkspace.tsx`
- Create: `packages/app/src/motion-components.test.ts`

**Steps:**
1. Write tests proving final state, reduced-motion instant behavior, focus timing,
   interruption/reversal, unmount cleanup, and no layout-blocking overlay.
2. Animate dialogs/palette, toast enter/exit, disclosures, selected-tab/status
   transitions, and safe reorder feedback only.
3. Focus moves when semantic content is ready, not after decorative duration.
4. Do not animate large tables/trees row-by-row or live telemetry continuously.
5. Commit `feat(ui): apply restrained shared motion`.

### Task 3: Add Settings and Command Palette

**Files:**
- Modify: `packages/app/src/screens/SettingsScreen.tsx`
- Modify: `packages/app/src/command-palette.ts`
- Create: `packages/app/src/motion-settings.test.ts`

**Steps:**
1. Appearance offers System/Reduce/Full and a preview containing dialog,
   disclosure, status, and toast.
2. Command `Preferences: Motion` opens/scolls to the exact section; `Toggle
   reduced motion` is optional and must reflect confirmed state.
3. Test and commit `feat(app): configure motion`.

### Task 4: Build deterministic Playwright fixture state

**Files:**
- Create: `dev/visual/fixture-engine.ts`
- Create: `dev/visual/scenarios.ts`
- Create: `dev/visual/visual.config.ts`
- Modify: `apps/server/src/web/main.tsx`
- Modify: `apps/server/vite.config.ts`

**Steps:**
1. Create no-network fixture data for empty/prerequisite, populated, loading,
   error, uncertain, long-text, Arabic, large-table, dialogs, and commands.
2. `apps/server/src/web/main.tsx` loads `fixture-engine.ts` only through a
   compile-time `MIB_BEACON_VISUAL_FIXTURE` branch; `apps/server/vite.config.ts`
   defines it false for production and accepts true only for loopback-bound
   visual test mode. Add a production-bundle string/import audit proving the
   fixture and route are absent.
3. Freeze time/random, fonts, locale, animation, scroll, and viewport. Wait for
   explicit `data-visual-ready`, never arbitrary sleep.
4. Test production build lacks fixture hook. Commit
   `test(ui): add deterministic visual scenarios`.

### Task 5: Add screenshot matrix and baseline policy

**Files:**
- Create: `dev/visual/screenshots.spec.ts`
- Create: `playwright.config.ts`
- Create: `docs/VISUAL-REGRESSION.md`
- Modify: `package.json`
- Modify: `.github/workflows/ci.yml`

**Steps:**
1. Install current stable Playwright test package and pinned browser in CI.
2. Required matrix: 390×844, 768×1024, 1440×900; light/dark/hostile themes;
   English/Arabic/pseudo-expansion; representative scenarios per screen.
3. Also assert no page horizontal overflow, required scroll endpoint reachable,
   no console errors, and focus target visible.
4. Baselines use Linux CI. Updating requires explicit
   `pnpm visual:update`, reviewed diff artifact, and rationale. No automatic
   update on failure.
5. Mask only truly nondeterministic external/system content; do not mask layout
   defects.
6. Commit `test(ui): add visual regression matrix`.

### Task 6: Android and final acceptance

1. Extend `dev/audit/mobile-layout-smoke.py` for reduced/full motion, large text,
   Arabic, bottom insets, modal focus, and foreground notification/settings from
   plan 18 when present.
2. Run:

```bash
rtk pnpm vitest run packages/ui/src/motion.test.ts packages/app/src/motion-preference.test.ts packages/app/src/motion-components.test.ts
rtk pnpm visual:test
rtk pnpm typecheck
rtk pnpm lint
rtk pnpm test
```

3. Review screenshot diff artifact manually, run Android emulator, smaller-model
   visual/accessibility audit, and parent review.
4. Commit `test(ui): verify motion and responsive visuals`.

## Acceptance criteria

- System/user reduced-motion behavior is deterministic and configurable.
- Motion never gates information, focus, or input.
- Screenshot failures produce reviewable diffs and cannot rewrite baselines.
- Responsive, RTL, hostile-theme, overflow, scroll, and native layout evidence
  is automated.
