# MIB Beacon appliance bootstrap

Bootstrap is deliberately disabled unless the operator explicitly starts the
server with `MIB_BEACON_BOOTSTRAP=1`. A normal start does not create a setup
endpoint or issue a token.

## First administrator

1. Start the fresh appliance in the explicit mode:

   ```bash
   MIB_BEACON_BOOTSTRAP=1 pnpm --filter @mibbeacon/server dev
   ```

2. Read the one-time token from `<data-dir>/bootstrap.token`. The file is
   created with mode `0600`; do not copy the token into a URL, shell history,
   ticket, or log. The token is 256 bits and expires after 30 minutes.
3. Submit the token and the first local administrator's username, display name,
   and password as a JSON `POST` body to `/setup/bootstrap` over the local
   setup channel. The response contains only the new identity ID.
4. The token is stored only as a hash in `control.db`, consumed atomically, and
   the setup route is disabled after the first successful creation. Restarting
   after bootstrap cannot reopen setup, even if the environment flag remains.

The current raw LAN bridge remains a transitional compatibility surface. It is
not a substitute for the authenticated appliance API planned in Plan 15; do
not expose it beyond a trusted management network until that migration is
complete.

## Break-glass administrator

The first bootstrap administrator is marked as the local break-glass
appliance-admin. It must remain a local identity and cannot be converted to an
OIDC-only identity. Disabling it requires a different enabled local
appliance-admin and an exact confirmation naming that replacement username.
All bootstrap and break-glass changes are recorded in the redacted control
audit stream.
