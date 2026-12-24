# Visual regression

Screenshot comparison of the web interface. It catches layout, theme, right-to-left and
overflow changes that unit tests do not see.

## Commands

| Command              | Effect                                                                  |
| -------------------- | ----------------------------------------------------------------------- |
| `pnpm visual:test`   | Builds the web bundle and compares screenshots. Never writes baselines. |
| `pnpm visual:update` | Same rendering, but rewrites `dev/visual/baselines/`.                   |
| `pnpm visual:record` | Re-records the engine fixtures from a real server (rarely needed).      |

`visual:test` and `visual:update` need Docker. `visual:record` also needs Google Chrome
(override the path with `MIB_BEACON_VISUAL_CHROME`) and free TCP port 4173.

## When a comparison fails

Each failing case leaves `-expected.png`, `-actual.png` and `-diff.png` under
`dev/visual/results/artifacts/`, and `dev/visual/results/report/index.html` shows them side
by side. In CI the same directory is uploaded as the `visual-regression-<commit>` artifact.

If the change is intended, run `pnpm visual:update`, look at every changed image and explain
the change in the commit message. A missing baseline is a failure too; only
`visual:update` creates one.

## What is covered

`dev/visual/scenarios.mjs` declares 67 cases:

- Browse, Live MIBs, Query (after a Walk), Agents, Traps, Tools, MIB Workspace, Settings and
  Administration at 390x844, 800x840, 960x680, 820x1180 and 1366x850, in the light theme;
- Browse, Query, Traps, Settings and Administration in the dark theme and in Arabic at
  390x844 and 1366x850;
- the sign-in screen at 390x844 and 1366x850.

Besides the pixels, each case fails on a page error, on horizontal page overflow and on an
engine call or request that the fixtures do not contain.

The baselines take about 4.5 MB and the fixtures about 120 KB.

Not covered: dialogs, the Command Palette, loading and error states, installed or hostile
themes (contrast is covered by unit tests), content below the first viewport, and native
Android or desktop shells.

## Why the images are reproducible

- **One renderer.** Both commands run inside
  `mcr.microsoft.com/playwright:v<version>-noble`, where `<version>` is the installed
  `@playwright/test` version (currently 1.66.1, image digest
  `sha256:6e51ecafc37cbc4a35e851b5610767561f89e7f0de7d2e91032b74a24f854199`), with no
  network. Host fonts are not used, so a developer machine and CI render alike. The bundle is
  built on the host; only rendering happens in the container.
- **No live engine.** The browser loads the production bundle, and the appliance requests and
  engine socket are answered from `dev/visual/fixtures/engine.json`. Nothing fixture-related
  is part of the product build.
- **Frozen inputs.** Fixed clock, UTC, fixed locale, device scale factor 1, and the
  `visual-regression` motion mode, which forces instant motion.

The comparison allows no differing pixel, with a per-pixel tolerance of 0.1.

`traps-desktop-arabic` renders at 1365 pixels instead of 1366. At 1366 the columns of that
right-to-left table start at fractional positions, which Chromium rounds either way from run
to run, so text shifts by a pixel. A case can set its own `size` for this reason; prefer that
to a wider tolerance, which would also hide real changes.

Upgrading `@playwright/test` changes the image, so run `pnpm visual:update` in the same
change.

## Fixtures

Re-record only when the engine or appliance API used by these screens changes, or when a
case starts needing a call that was not recorded. The recorder starts a throwaway server and
a net-snmp container, seeds two agents and six traps, drives every case, removes
machine-specific strings and fails if a home directory or private address remains. A new
recording changes identifiers and timestamps, so follow it with `pnpm visual:update`.
