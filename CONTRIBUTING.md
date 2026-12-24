# Contributing to MIB Beacon

MIB Beacon is GPL-3.0-or-later software. Contributions are accepted under the
same license; there is no CLA. Submit only work you have the right to license.

## Development workflow

1. Install Node.js 22.13+ and pnpm 10.
2. Run `pnpm install --frozen-lockfile`.
3. Make a focused change with regression tests.
4. Run `pnpm release:prepare` when dependencies or the version change.
5. Run `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm verify:docs`,
   `pnpm verify:licenses`, and `pnpm verify:release-metadata`.
6. Run `pnpm build:desktop` when dependencies or desktop code change.

## Workspace conventions

- `apps/desktop`, `apps/mobile`, and `apps/server` are thin hosts; shared screens and
  state live in `packages/app`, engine behavior in `packages/core`, and platform
  networking in `packages/transport`.
- Code, comments, commit messages, and documents are written in English.
- Interface strings go through the localization layer in `packages/app/src/i18n`, with
  every bundled language updated.
- Project rules for layout, accessibility, settings, and commands are in
  [`AGENTS.md`](AGENTS.md).

## Definition of done

A change is done when the gates above pass, behavior is covered by a test that fails
without the change, user-facing behavior is documented, and interface changes were
checked at phone, tablet, and desktop sizes with keyboard access.

Do not commit credentials, packet captures containing credentials, generated
private keys, vendor MIB collections, or resolver cache contents. Network
resolution must remain disabled until the user gives consent. New platform
permissions require a written rationale and release-manifest verification.

Bug fixes should include the failure mode, root cause, regression test, and any
platform-specific manual verification in the pull request.
