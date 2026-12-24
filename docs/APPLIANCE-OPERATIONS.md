# MIB Beacon appliance operations

Deployment, health, backup, restore, upgrade, rollback, key rotation, and incident
handling for the multi-tenant server. Install it first with the
[rootless deployment steps](../README.md#rootless-deployment-default), then create the
first administrator as described in [Appliance bootstrap](APPLIANCE-BOOTSTRAP.md).

The commands below assume the shell variables of the deployment steps are still set and:

```bash
compose() { docker compose -f compose.yml "$@"; }
cli() { compose exec -T mibbeacon-server node dist/cli.cjs "$@"; }
offline() { compose run --rm --no-deps -T "$@"; }
```

A rootless Podman user socket is used through the same Docker CLI. The automated smoke
test runs against rootless Docker; rootless Podman is not covered by it.

## Placement and network

- Run the appliance on a management network. Never publish it to the internet.
- The server listens on loopback only. A TLS reverse proxy is the only way in:
  [Caddy](../packaging/appliance/caddy.example) or
  [Nginx](../packaging/appliance/nginx.example). Both forward WebSockets, which the web
  interface needs. Session cookies are always `Secure`, so plain HTTP cannot sign in.
- Set `MIB_BEACON_SERVER_TRUSTED_TLS_PROXY=true` only when such a proxy is the only client
  of the published port. The server then takes the client address from the last
  `X-Forwarded-For` entry. List every browser origin in `MIB_BEACON_ALLOWED_ORIGINS`.
- Plain HTTP exists only for source development on loopback
  (`MIB_BEACON_SERVER_DEV_LOCALHOST=true`).
- Firewall: allow the proxy's HTTPS port from operator networks, and each configured trap
  port (UDP) from your devices. Nothing else needs to be reachable.
- Egress: workers send SNMP (UDP 161), ping and traceroute, and, when you configure them,
  resolver sources, SMTP, and OIDC. Restrict egress to what you use.
- DNS and NTP must work on the host. TOTP, OIDC, sessions, and TLS all depend on a
  correct clock.

### Appliance identity and shared daemons

The first start writes `appliance.json` into the data directory. Its ID is part of the name
of every new worker container, tenant network, and tenant volume, so two appliances on one
container daemon cannot touch each other's resources, even after restoring the same backup.
Each one still needs its own port, IPC root, and trap ports.

The control database records which volume holds each tenant, including volumes that existed
before the ID and keep their names, and keeps a second copy of the ID. Keep `appliance.json`
with the data directory. It is not part of a backup: an appliance restored from a backup
keeps its own ID. A damaged, missing, or mismatching file stops the server rather than being
replaced; the message says what to put back.

A volume that holds a tenant and is not on the daemon stops that tenant with a message that
names it. No empty volume is created instead, and a full backup fails until the volume is back
or the tenant is restored, so retention removes no earlier backup. Check first that
`DOCKER_HOST` points at the daemon that has the volume.

## Secrets

| Secret                | Where it lives                                                            | If you lose it                                              |
| --------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Appliance master key  | `MIB_BEACON_SERVER_SECRET_KEY_FILE`, mode `0600`, outside the data volume | Stored credentials can only be recovered from a full backup |
| Bootstrap token       | `/data/bootstrap.token`, 30 minutes, single use                           | Restart with bootstrap enabled                              |
| Backup identity (age) | Off the appliance, in your password manager or vault                      | No backup can ever be opened                                |

Generate the master key with `openssl rand -base64 32`. In production the server refuses a
generated or placeholder key. The master key also signs CSRF tokens and protects TOTP
secrets, identity-provider secrets, and every tenant key.

## Health, logs, and capacity

- `GET /health/live` answers without authentication with the API version and status only.
- `GET /api/v1/health/ready` (appliance administrator) reports the control database,
  migrations, free disk, supervisor, worker counts, and queues. It contains no tenant names.
- `GET /metrics` is off unless `MIB_BEACON_SERVER_METRICS=true`, and then requires an
  appliance administrator. It exports counts only. There is no loopback or address
  exemption, so a scraper must send an administrator's session cookie.
- The image health check uses `/health/live`.
- Logs go to standard output and hold no credentials. Bound them in the runtime, as
  [compose.production.yml](../packaging/appliance/compose.production.yml) does, and keep
  them as long as your policy requires. The audit history lives in the control database.
- Each tenant worker is limited to 512 MiB, one CPU, and 128 processes, and at most
  `MIB_BEACON_MAX_ACTIVE_WORKERS` (20) run at once. A backup or upgrade may use one worker
  above that limit, so that a full appliance can still be backed up. Plan about 1 GiB of
  memory for the control plane and 512 MiB per active tenant. A memory warning is logged; a worker is
  never stopped just for a warning.
- Disk: a restore or upgrade builds a second copy of every tenant before switching, and
  keeps the previous one until `cleanup`. Keep free space of at least twice the data size.

## Backup

Create the key pair once, on a trusted workstation, with [age](https://age-encryption.org):

```bash
age-keygen -o mibbeacon-backup-identity.txt   # keep this file OFF the appliance
```

The appliance only needs the public recipient (`age1...`). It never invents or stores a
backup password.

```bash
cli backup --recipient age1yourrecipient...                   # whole appliance
cli backup --recipient age1yourrecipient... --tenant <id>     # one tenant
cli list
```

The server keeps running. API writes are answered with `503` and engine operations wait for
the few moments it takes to snapshot the control database and every tenant; streaming the
archive happens afterwards. If a tenant worker does not reach a consistent point in time,
the backup fails and no partial archive remains. A quarantined tenant must be retried or
removed first.

Appliance administrators can do the same in **Administration > Backups**: create a backup
of the whole appliance or of one tenant, see whether one is running, list the archives, and
compare each archive with its checksum. The Command Palette has `Create a backup`,
`Verify the newest backup`, and `Refresh the backup list`. The API equivalents are
`GET` and `POST /api/v1/admin/backups` (body `{"recipient":"age1..."}`) and
`POST /api/v1/admin/backups/{name}/verify`. Comparing a checksum does not prove that an
archive decrypts; that needs the private identity and the offline `verify` command.
Restore, upgrade, and rollback stay offline commands, and the screen shows them.

There is deliberately no download endpoint: a stolen administrator session must not be able
to take an archive off the host. Copy archives with the commands below.

Archives are written to `/backups` (volume `mibbeacon-server-backups`; set
`MIB_BEACON_BACKUP_VOLUME` to a directory on another disk) as
`mibbeacon-full-<time>.mbbak` plus a `.sha256` file. The newest
`MIB_BEACON_BACKUP_KEEP` (7) archives of each kind are kept. Copy them off the host:

```bash
compose cp mibbeacon-server:/backups/. ./offsite/
( cd offsite && sha256sum -c ./*.sha256 )
```

Schedule backups with cron or a systemd timer running the `cli backup` line.

### What an archive contains

|                                                   | Full                                 | Single tenant     |
| ------------------------------------------------- | ------------------------------------ | ----------------- |
| Control database (identities, memberships, audit) | yes                                  | no                |
| Appliance master key                              | yes                                  | never             |
| That tenant's data key                            | wrapped, inside the control database | yes, only its own |
| Tenant databases, credentials, exports            | all                                  | one               |

The whole stream is encrypted to your recipient and authenticated, so truncation and
alteration are detected. Encryption does not prove who wrote an archive: anyone who knows
the public recipient can produce one. Restore only archives you created, from storage you
control. Key material is never written to disk unencrypted.

### Backup drill

Do this regularly. `verify` decrypts and checks every byte; `rehearse` also builds the data
on scratch volumes, starts a worker on each, and discards them. `rehearse` needs the server
stopped.

```bash
ID="$PWD/mibbeacon-backup-identity.txt"   # mode 0600; remove it from the host afterwards
offline -v "$ID:/run/backup-identity:ro" mibbeacon-server \
  node dist/cli.cjs verify --archive mibbeacon-full-<time>.mbbak --identity-file /run/backup-identity
compose stop mibbeacon-server
offline -v "$ID:/run/backup-identity:ro" mibbeacon-server \
  node dist/cli.cjs rehearse --archive mibbeacon-full-<time>.mbbak \
  --identity-file /run/backup-identity --new-master-key-file /run/secrets/mibbeacon-server-key
compose start mibbeacon-server
```

## Restore and disaster recovery

Restore only runs while the server is stopped; it refuses to start otherwise. It verifies
the whole archive, checks versions and schema, builds a new control database and new tenant
volumes beside the current ones, starts a worker on each, and only then switches. Any failure
or interruption before the switch leaves the current installation as it was. All sessions
and bootstrap tokens are revoked.

The switch is committed by writing one journal file, `maintenance/switch.json`, and then
moves the control database, the appliance credentials, and the release stamp into place. A
crash or disk error before the journal leaves the old data; after it, the next maintenance
command or server start finishes the switch before reading anything. The server does not
start while that fails, so fix the reported cause (usually a full or failing disk) and start
it again.

A release without this journal that runs after an interrupted switch writes to the old files.
The next command of this release then refuses to finish the switch and overwrites nothing;
the message names the journal to delete if you keep the data as it is now. A switch that an
earlier release left unfinished is detected too.

A restore with `--install-master-key` can be run again with the same file name: a file that
already holds the archived key is accepted. Do not delete that file unless you know the switch
did not happen, because the restored data needs the key.

Restoring never carries out actions. Automation runs that were queued or running in the
backup may already have run after it was taken, so they are listed as **uncertain** with the
code `RESTORED_COPY`. Review them in the run history and retry the ones that still need to
happen. `rollback` does the same with the older data it returns to. An in-place `upgrade`
keeps its queue, because nothing ran between its backup and the switch.

A restore never writes into a volume that already exists.

The configured master key decides what happens to stored secrets:

- `--new-master-key-file /run/secrets/mibbeacon-server-key` re-wraps every secret to the
  key this installation is configured with. Use this normally, and for a new host: create a
  new key first, deploy, then restore.
- `--install-master-key <new file>` writes the archived master key to a new `0600` file on a
  mounted directory. Point `MIB_BEACON_SERVER_SECRET_KEY_FILE` at it before starting.

```bash
compose stop mibbeacon-server          # on a new host: compose create mibbeacon-server
compose cp ./offsite/mibbeacon-full-<time>.mbbak mibbeacon-server:/backups/
# A copied file keeps the sender's uid, and the appliance has no capability to read
# another user's file. Use 0:0 on rootless (default) and 1000:1000 on rootful.
offline --user 0 --cap-add CHOWN mibbeacon-server \
  chown 0:0 /backups/mibbeacon-full-<time>.mbbak
offline -v "$ID:/run/backup-identity:ro" mibbeacon-server \
  node dist/cli.cjs restore --archive mibbeacon-full-<time>.mbbak \
  --identity-file /run/backup-identity --new-master-key-file /run/secrets/mibbeacon-server-key
compose up -d --wait
```

A single-tenant archive is restored the same way (without a key option). It becomes a
**new** tenant with a new ID, a new data key, and its credentials re-encrypted; the slug
gets a `-restored` suffix if taken (`--slug` chooses one). Memberships and service accounts
are not part of a tenant archive: assign them again.

## Upgrade

The new release refuses to open data written by an older one until it has been upgraded,
and never opens data written by a newer one. The sequence is: back up, stop, new images,
upgrade, start.

```bash
cli backup --recipient age1yourrecipient...         # with the old release still running
compose stop mibbeacon-server
git pull && compose build mibbeacon-server
docker build -f apps/server/Dockerfile.worker -t mibbeacon-worker .
export MIB_BEACON_WORKER_IMAGE="<name@sha256:... of the new worker image>"
offline -v "$ID:/run/backup-identity:ro" mibbeacon-server \
  node dist/cli.cjs upgrade --identity-file /run/backup-identity
compose up -d --wait
```

`upgrade` takes its own backup of the untouched data, rehearses the migration from that
backup, and only then applies it. If a step fails before the switch, nothing has changed:
start the previous images again. If the message says that the switch is **committed but not
finished**, do not start the previous images: fix the cause and run the new release again,
which finishes the switch. Releases older than this feature have no `cli backup`; the backup that
`upgrade` takes covers them.

Record the digests of the images you run (`docker image inspect --format
'{{index .RepoDigests 0}}'`). Rolling back needs them.

A release built by the release workflow also publishes
`ghcr.io/<owner>/<repository>/server` and `/worker`. Its
`MIB-Beacon-<version>-server-images.txt` asset lists both digests, next to one SPDX
SBOM per image and the third-party license inventory. Use those digests instead of
building, and verify where an image came from before running it:

```bash
gh attestation verify oci://ghcr.io/<owner>/<repository>/server@sha256:<digest> \
  --repo <owner>/<repository>
```

## Rollback

Migrations only go forward. Rolling back means returning to the data from before the switch
**and** running the previous images:

```bash
compose stop mibbeacon-server
offline mibbeacon-server node dist/cli.cjs rollback      # with the current images
git checkout <previous release> && compose build mibbeacon-server
export MIB_BEACON_WORKER_IMAGE="<previous worker digest>"
compose up -d --wait
```

The same command undoes a restore or a key rotation. Changes made after the switch are not
in the previous data. `cli history` lists the switches.

`rollback` starts a worker on each older volume to hold its queued actions, so it needs the
master key that protects that data. After undoing a restore that used another key, pass it
with `--previous-master-key-file`. If the queue of one tenant cannot be held, for example
because its older database is damaged, `rollback` stops and names the tenant. Pass
`--skip-tenant <id>` (repeatable) to roll back anyway, then check or restore that tenant before
using it: work queued in its older data may run again.

Always go back to an earlier release through `rollback`. A release refuses to open data with a
newer schema than its own, so starting an older image directly on upgraded data fails. You can
upgrade again after a rollback: tenants that the previous release added or restored in the
meantime keep their data.

When you are satisfied, free the space with `cleanup --keep 0` (server stopped). This deletes
the rollback databases and this appliance's volumes that nothing else references. A volume
without an appliance ID is deleted only if a database of this data directory records it; others
are listed as `unownedVolumes` and left alone. Two installations that both ran an earlier
release on one daemon can share such a name and cannot be told apart, so check with
`docker volume ls` before you run `cleanup` on a daemon shared in that way.

## Master key rotation

```bash
(umask 077 && openssl rand -base64 32 > "$HOME/.config/mibbeacon-server/secret.new.key")
compose stop mibbeacon-server
offline -v "$HOME/.config/mibbeacon-server/secret.new.key:/run/new-master-key:ro" mibbeacon-server \
  node dist/cli.cjs rotate-master-key --new-master-key-file /run/new-master-key
export MIB_BEACON_SERVER_SECRET_KEY_FILE="$HOME/.config/mibbeacon-server/secret.new.key"
compose up -d --force-recreate --wait
```

`--force-recreate` is required: Compose does not remount a changed secret file into an
existing container. The server refuses to start with a key that cannot open its tenant keys.

Tenant data is not re-encrypted; only the keys that the master key protects are re-wrapped,
in one transaction. Take a new backup afterwards and destroy the old key only after that.

## Incident response

1. Cut access at the proxy or firewall. Keep the data volume for analysis.
2. Take a full backup if the data is still trustworthy, and copy the logs.
3. Stop the server. Worker containers carry the `io.mibbeacon.appliance` label; remove any
   left over.
4. Rotate the master key, then the SNMP communities and SNMPv3 keys on the devices,
   service-account tokens, identity-provider secrets, and administrator passwords. A full
   restore or a suspected key leak requires all of them.
5. If the data may have been altered, restore a backup from before the incident.

Break-glass: the first administrator is a local account that cannot be turned into an
identity-provider account, so it works when the provider does not. Keep its password and
TOTP recovery codes offline. See [Appliance bootstrap](APPLIANCE-BOOTSTRAP.md).

## Data ownership and source

All data stays on your hosts. The appliance has no hosted collector, telemetry, or account
with us. Tenant data is yours to back up, export, and delete. MIB Beacon is free software
under the GPL-3.0-or-later; the images carry the license in `/app/LICENSE`, and the
corresponding source is the matching tag at
<https://github.com/FacuM/openmibcatalog_2>. If you distribute modified images, offer your
recipients that source too.
