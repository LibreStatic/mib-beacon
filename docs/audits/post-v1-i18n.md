# Post-v1 localization and RTL audit

Plan: [docs/plans/post-v1/2026-07-20-02-localization-and-rtl.md](../plans/post-v1/2026-07-20-02-localization-and-rtl.md).

## Automated controls

| Control                      | Where                                          | What fails                                                                                                                                          |
| ---------------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Raw literal budget           | `packages/app/src/i18n/literal-budget.test.ts` | A file gains a visible English literal (TypeScript AST scan of `packages/app/src` and `packages/ui/src`), or a budget is higher than the file needs |
| Catalog parity               | `packages/app/src/i18n/catalog-parity.test.ts` | Missing keys or different placeholders                                                                                                              |
| English copies               | `packages/app/src/i18n/catalog-copy.test.ts`   | A translated message equals the English one and is not made of allowlisted words                                                                    |
| Layout and translation smoke | `dev/audit/i18n-layout-smoke.py`               | Page overflow, off-screen text or a page error (exit status 1); clipped and untranslated text are listed                                            |

The literal budget stands at 136 literals in 22 files. They are internal invariant errors
(disposed controllers, lost engine ownership, duplicate action IDs), bundled theme names, the theme
parser messages in `packages/ui` (translated by `theme-import.ts`), protocol labels (`TX`, `RX`,
`PCAPNG`) and English search aliases. Lower a budget with `UPDATE_LITERAL_BUDGET=1`; never raise one.

## Pseudo-locales

`en-XA` expands every message and brackets it; `ar-XB` lays the interface out right to left. Neither
is offered in the interface. Set the web storage key `mibbeacon:i18n-audit` to `en-XA` or `ar-XB`
and reload.

## Dialogs and administration

`python3 dev/audit/i18n-layout-smoke.py --dialogs` also opens the main dialogs and every
administration section in es, fr and ar at 390x844, 800x840, 960x680, 820x1180 and 1366x850, light
and dark. It fails on page overflow, off-screen text, controls no scrolling reaches and page errors,
and lists clipped text and truncated tab or button labels. `--only <pattern>` limits it to matching
steps.

## Last smoke run

Command: `python3 dev/audit/i18n-layout-smoke.py --report <file>`. It builds the web client, starts a
throwaway server, and visits Browse, Query, Traps, Tools, Live MIBs, Agents, MIB Workspace, Settings
and the Command Palette. Exit status 0.

| Locale | Viewport | Screens | Page overflow | Clipped | Off-screen | Untranslated | Errors |
| ------ | -------- | ------- | ------------- | ------- | ---------- | ------------ | ------ |
| en     | 390x844  | 9       | 0             | 0       | 0          | 0            | 0      |
| en     | 1366x850 | 9       | 0             | 0       | 0          | 0            | 0      |
| en-XA  | 390x844  | 9       | 0             | 0       | 0          | 0            | 0      |
| en-XA  | 1366x850 | 9       | 0             | 0       | 0          | 0            | 0      |
| ar-XB  | 390x844  | 9       | 0             | 0       | 0          | 0            | 0      |
| ar-XB  | 1366x850 | 9       | 0             | 0       | 0          | 0            | 0      |
| es     | 390x844  | 9       | 0             | 0       | 0          | 0            | 0      |
| es     | 1366x850 | 9       | 0             | 0       | 0          | 0            | 0      |
| pt     | 390x844  | 9       | 0             | 0       | 0          | 0            | 0      |
| pt     | 1366x850 | 9       | 0             | 0       | 0          | 0            | 0      |
| fr     | 390x844  | 9       | 0             | 0       | 0          | 1            | 0      |
| fr     | 1366x850 | 9       | 0             | 0       | 0          | 1            | 0      |
| ar     | 390x844  | 9       | 0             | 0       | 0          | 0            | 0      |
| ar     | 1366x850 | 9       | 0             | 0       | 0          | 0            | 0      |

Findings:

- fr 390x844 palette: untranslated: 'Administration: Sessions'
- fr 1366x850 palette: untranslated: 'Administration: Sessions'

The only listed item is correct French: "Administration" and "Sessions" are French words.

## Not covered

- The smoke opens the first state of each workspace. Dialogs, error states, the appliance
  administration sections and data-dependent views are covered by unit tests and the literal budget,
  not by this run.
- `ar-XB` is checked for layout only.
- Native Android and iOS were not run, so right-to-left layout and `writingDirection` isolation are
  unverified there.
- Translations have not been reviewed by native speakers.
- Raw engine error detail, SNMP and MIB terms, product names, file names and log text stay in English
  by design.
- Resolver progress event kinds in the import panel are shown as sent by the engine.
