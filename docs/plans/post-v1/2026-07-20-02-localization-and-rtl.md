# Localization and RTL Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Ship English, Spanish, Portuguese, French, and Arabic UI with correct RTL behavior and pseudo-locale regression coverage.

**Architecture:** Introduce one typed message catalog in `packages/app`, use `i18next` plus `react-i18next` for interpolation/plurals, and keep protocol/error identifiers locale-neutral. Persist a user override while defaulting to the OS/browser locale. Layout direction is derived from the active locale and tested independently from translated copy.

**Tech Stack:** TypeScript, i18next, react-i18next, React Native `I18nManager`, React Native Web, Vitest.

---

**Dependencies:** Plan 01.

**Locked locales:** `en`, `es`, `pt`, `fr`, `ar`, plus test-only `en-XA`
expanded pseudo-locale and `ar-XB` bidi pseudo-locale.

**Non-goals:** Translating MIB-authored descriptions, OID names, SNMP values,
logs, JSON keys, CLI JSON/NDJSON, or public API machine fields.

### Task 1: Add the typed i18n core

**Files:**
- Create: `packages/app/src/i18n/index.ts`
- Create: `packages/app/src/i18n/types.ts`
- Create: `packages/app/src/i18n/pseudo.ts`
- Create: `packages/app/src/i18n/i18n.test.ts`
- Modify: `packages/app/package.json`
- Modify: `packages/app/src/index.ts`

**Step 1: Install compatible stable packages**

Use the current non-prerelease `i18next` and `react-i18next` versions compatible
with React 19 and Node 20. Check current official docs through Context7 before
editing. Install with workspace filtering:

```bash
rtk pnpm --filter @mibbeacon/app add i18next react-i18next
```

Expected: package and lockfile update only.

**Step 2: Write failing core tests**

Tests must prove:

- fallback to English;
- Spanish selection from `es-AR`;
- Arabic is RTL;
- one/count plurals render correctly;
- interpolation escapes or renders as plain text, never markup;
- pseudo-locales preserve placeholders while expanding or adding bidi markers;
- missing keys fail CI rather than returning the key silently.

**Step 3: Run red**

```bash
rtk pnpm vitest run packages/app/src/i18n/i18n.test.ts
```

Expected: missing module.

**Step 4: Implement the core**

Use a literal English catalog as the type source. Export:

```ts
export type SupportedLocale = 'en' | 'es' | 'pt' | 'fr' | 'ar';
export interface LocalePreference {
  mode: 'system' | 'explicit';
  locale?: SupportedLocale;
}
export function createI18n(options: {
  preference: LocalePreference;
  systemLocales: readonly string[];
  includePseudoLocales?: boolean;
}): Promise<i18n>;
export function isRtlLocale(locale: string): boolean;
```

Do not initialize a process-global instance in tests. Production creates one
instance at the app host boundary.

**Step 5: Run green and commit**

```bash
rtk pnpm vitest run packages/app/src/i18n/i18n.test.ts
rtk git add package.json pnpm-lock.yaml packages/app
rtk git diff --cached --check
rtk git commit -m "feat(app): add typed localization core"
```

### Task 2: Create complete locale catalogs and CI parity check

**Files:**
- Create: `packages/app/src/i18n/locales/en.ts`
- Create: `packages/app/src/i18n/locales/es.ts`
- Create: `packages/app/src/i18n/locales/pt.ts`
- Create: `packages/app/src/i18n/locales/fr.ts`
- Create: `packages/app/src/i18n/locales/ar.ts`
- Create: `packages/app/src/i18n/catalog-parity.test.ts`

**Step 1: Inventory user-facing strings**

Search only maintained source, excluding generated licenses, vendored parser,
build output, and tests:

```bash
rtk grep -R -n -E '<(Label|Text|Button)|title=|label=|message:' packages/app/src --exclude='*.test.ts' --exclude='vendor-*' --exclude-dir=generated
```

Create hierarchical keys by domain (`common`, `navigation`, `agents`, `browse`,
`liveMibs`, `query`, `traps`, `tools`, `settings`, `errors`, `commands`).

**Step 2: Add a parity test before translations**

The test recursively compares key sets, placeholder names, and plural variants
against English. It rejects empty translations and accidental duplicate English
copy in non-English catalogs except allowlisted technical terms.

**Step 3: Fill all five catalogs**

Use natural locale-specific copy, preserve MIB/SNMP/OID product terms, and use
Arabic punctuation/direction correctly. Do not concatenate translated fragments.

**Step 4: Run and commit**

```bash
rtk pnpm vitest run packages/app/src/i18n/catalog-parity.test.ts
rtk git add packages/app/src/i18n
rtk git commit -m "feat(app): add five locale catalogs"
```

### Task 3: Persist locale preference and host initialization

**Files:**
- Create: `packages/app/src/i18n/locale-storage.ts`
- Create: `packages/app/src/i18n/locale-storage.test.ts`
- Modify: `packages/app/src/store.ts`
- Modify: `packages/app/src/AppRoot.tsx`
- Modify: `apps/desktop/src/renderer/main.tsx`
- Modify: `apps/server/src/web/main.tsx`
- Modify: `apps/mobile/App.tsx`

**Step 1: Test storage and stale-write ordering**

Cover system default, explicit locale, invalid stored value fallback, storage
failure, and two rapid changes where the older persistence completion must not
overwrite the newer in-memory preference.

**Step 2: Implement the store**

Persist under `mibbeacon:locale:v1`. Initialization renders the English boot
shell until hydration completes, then applies the selected locale atomically.
Never flash LTR content after Arabic becomes active.

**Step 3: Apply direction**

On web/desktop, set `document.documentElement.lang` and `dir`. On native, use
logical layout styles and `I18nManager`; if a direction change requires reload,
show a clear restart action and last-confirmed state rather than pretending it
applied. Do not call force-RTL in tests or at module import.

**Step 4: Test and commit**

```bash
rtk pnpm vitest run packages/app/src/i18n/locale-storage.test.ts
rtk git add packages/app/src apps
rtk git commit -m "feat(app): persist locale and layout direction"
```

### Task 4: Migrate shared chrome, Settings, and commands

**Files:**
- Modify: `packages/app/src/AppRoot.tsx`
- Modify: `packages/app/src/navigation.ts`
- Modify: `packages/app/src/command-palette.ts`
- Modify: `packages/app/src/components/CommandPalette.tsx`
- Modify: `packages/app/src/screens/SettingsScreen.tsx`
- Modify: `packages/app/src/settings-navigation.ts`
- Test: `packages/app/src/command-palette.test.ts`
- Test: `packages/app/src/settings-responsive.test.ts`

**Step 1: Write tests using Spanish and Arabic**

Assert translated navigation/commands, stable command IDs, translated search
keywords, locale Settings options, logical start/end alignment, and no clipped
Arabic labels.

**Step 2: Add the Language & region Settings section**

Offer System, English, Español, Português, Français, and العربية. Show
queued/updating/success/error when a remote preference store is later used.
Register `preferences:language` in the Command Palette.

**Step 3: Replace shared literals**

Migrate application chrome, dialogs, toasts, capability gates, Settings, command
labels, and accessibility labels. Keep command IDs/history keys unchanged.

**Step 4: Run tests and commit**

```bash
rtk pnpm vitest run packages/app/src/command-palette.test.ts packages/app/src/settings-responsive.test.ts packages/app/src/i18n
rtk git add packages/app/src
rtk git commit -m "feat(app): localize app chrome and settings"
```

### Task 5: Migrate feature screens in bounded commits

**Files:**
- Modify: `packages/app/src/screens/BrowseScreen.tsx`
- Modify: `packages/app/src/screens/LiveMibsScreen.tsx`
- Modify: `packages/app/src/screens/QueryScreen.tsx`
- Modify: `packages/app/src/screens/AgentsScreen.tsx`
- Modify: `packages/app/src/screens/TrapsScreen.tsx`
- Modify: `packages/app/src/screens/ToolsScreen.tsx`
- Modify: `packages/app/src/screens/MibsScreen.tsx`
- Modify: `packages/app/src/components/AgentProfileDialog.tsx`
- Modify: `packages/app/src/components/AgentProfileFormFields.tsx`
- Modify: `packages/app/src/components/CommandPalette.tsx`
- Modify: `packages/app/src/components/FileImportFlow.tsx`
- Modify: `packages/app/src/components/ImportProgressPanel.tsx`
- Modify: `packages/app/src/components/MibCatalogControls.tsx`
- Modify: `packages/app/src/components/OidLookupPanel.tsx`
- Modify: `packages/app/src/components/PacketConsole.tsx`
- Modify: `packages/app/src/components/SwipeActionRow.tsx`
- Modify: `packages/app/src/components/ToastHost.tsx`
- Modify: `packages/app/src/components/TrapComposerDialog.tsx`
- Modify: `packages/app/src/components/VarbindEditor.tsx`
- Modify: `packages/app/src/components/WorkspaceHeader.tsx`

**Step 1: Migrate one domain at a time**

For each screen: add/adjust a focused test, run it red, replace literals with
whole-message translations, run green, and commit. Suggested commit sequence:
Browse/MIBs, Live MIBs, Query/Agents, Traps, Tools, shared dialogs.

**Step 2: Enforce no new raw literals**

Add an ESLint rule or source-audit test scoped to application JSX props/text.
Allowlist MIB names, OIDs, glyphs, test IDs, and developer diagnostics only.

**Step 3: Run full tests**

```bash
rtk pnpm test
rtk pnpm typecheck
rtk pnpm lint
```

Expected: PASS.

### Task 6: RTL, pseudo-locale, and accessibility acceptance

**Files:**
- Create: `dev/audit/i18n-layout-smoke.py`
- Create: `docs/audits/post-v1-i18n.md`
- Modify: `package.json`

**Step 1: Add screenshot/a11y automation**

Capture every main screen at 390×844, 768×1024, and 1440×900 in `en-XA` and
`ar-XB`, light and dark. Fail on horizontal page overflow, clipped required
controls, missing accessible names, console errors, or an unreachable scroll
endpoint.

**Step 2: Validate real Arabic**

Check tree indentation, tables, code/OID LTR isolation, dialogs, focus order,
icons with directional meaning, numeric fields, charts, and 130% text scaling.
Do not mirror nondirectional glyphs or network diagrams automatically.

**Step 3: Android emulator pass**

Switch between English and Arabic, restart, verify persistence/direction,
keyboard navigation where available, system back behavior, and scroll reach.

**Step 4: Final gates**

```bash
rtk pnpm audit:i18n-layout
rtk pnpm typecheck
rtk pnpm lint
rtk pnpm test
rtk pnpm build:desktop
```

**Step 5: Smaller-model audit, parent review, and commit**

After fixing accepted findings:

```bash
rtk git add packages/app apps dev/audit docs/audits package.json pnpm-lock.yaml
rtk git diff --cached --check
rtk git commit -m "test(app): verify localized responsive layouts"
```

## Acceptance criteria

- All five production locales have identical typed keys/placeholders.
- Arabic changes layout direction without corrupting LTR technical data.
- Pseudo-locales catch expansion and bidi defects automatically.
- Stable APIs, command IDs, logs, JSON, and OIDs are never translated.
- Every maintained user-facing screen is localized and passes responsive,
  accessibility, hostile-theme, and Android checks.
