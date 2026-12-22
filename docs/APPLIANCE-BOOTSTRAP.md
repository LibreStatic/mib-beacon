# MIB Beacon appliance bootstrap

Bootstrap is deliberately disabled unless the operator explicitly starts the
server with `MIB_BEACON_BOOTSTRAP=1`. A normal start does not create a setup
endpoint or issue a token.

## First administrator

1. Start the fresh appliance in the explicit mode. For a deployment, follow the
   [README steps](../README.md#rootless-deployment-default). For source
   development on loopback:

   ```bash
   export MIB_BEACON_SERVER_SECRET_KEY="$(openssl rand -base64 32)"
   MIB_BEACON_SERVER_DEV_LOCALHOST=true MIB_BEACON_BOOTSTRAP=1 pnpm dev:server
   ```

2. Read the one-time token from `<data-dir>/bootstrap.token` (in Compose,
   `docker compose exec mibbeacon-server cat /data/bootstrap.token`). The file is
   created with mode `0600`; do not copy the token into a URL, shell history,
   ticket, or log. The token is 256 bits and expires after 30 minutes. If the
   server cannot issue it, the startup log states why.
3. Open the web application. It asks for the token and the first local
   administrator's username, display name, and password. Scripts can send the
   same fields (`token`, `username`, `displayName`, `password`) as a JSON
   `POST` to `/setup/bootstrap`.
4. The token is stored only as a hash in `control.db`, consumed atomically, and
   the setup route is disabled after the first successful creation; it then
   answers `410 Gone`. Restarting after bootstrap cannot reopen setup, even if
   the environment flag remains.

The unauthenticated engine bridge exists only as an explicit loopback development
switch. The server refuses it in production.

## Break-glass administrator

The first bootstrap administrator is marked as the local break-glass
appliance-admin. It must remain a local identity and cannot be converted to an
OIDC-only identity. Disabling it requires a different enabled local
appliance-admin and an exact confirmation naming that replacement username.
All bootstrap and break-glass changes are recorded in the redacted control
audit stream.

## Next steps

Create a backup key pair and take a first backup as described in the
[appliance operations guide](APPLIANCE-OPERATIONS.md#backup).
