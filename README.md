# MIB Beacon

<p align="center">
  <img src="assets/brand/mib-beacon.svg" width="220" alt="MIB Beacon logo" />
</p>

MIB Beacon is an experimental, open-source, cross-platform SNMP toolkit. It can
import and browse SMIv1/SMIv2 modules, query SNMP agents, send and receive traps, and
optionally resolve missing MIB dependencies from configured online sources.

Current version: **0.8.3**. Treat every build as prerelease software.

> [!CAUTION]
> **AI-generated, unaudited software — use at your own risk.** This software has been
> created entirely through a mix of **Claude Fable 5**, **Claude Opus 4.8**, and
> **GPT 5.6 Sol**, used between medium and maximum reasoning levels. These AI models
> are the only sources of input on the code itself. No human work has been performed
> to ensure that the software is secure, correctly implemented, reliable, or fit for
> any particular purpose. This is a **quick-and-dirty hack job**, may contain serious
> defects or vulnerabilities, and should not be trusted in a corporate, production,
> safety-critical, or otherwise sensitive environment without an independent human
> security review, code audit, and thorough testing. Do not expose it directly to the
> public internet or use real credentials or sensitive network data unless you have
> independently accepted those risks.

## Quick links

- **Source repository:** <https://github.com/LibreStatic/mib-beacon>
- **Downloads and releases:** <https://github.com/LibreStatic/mib-beacon/releases>
- **Latest release:** <https://github.com/LibreStatic/mib-beacon/releases/latest>
- **Release checklist:** [`docs/RELEASE-CHECKLIST.md`](docs/RELEASE-CHECKLIST.md)
- **Setup and implementation documentation:** [`docs/plans/README.md`](docs/plans/README.md)
- **Runtime compatibility findings:** [`docs/plans/SPIKE-RESULTS.md`](docs/plans/SPIKE-RESULTS.md)
- **Packaging details:** [`docs/plans/10-packaging-release.md`](docs/plans/10-packaging-release.md)
- **License:** [`LICENSE`](LICENSE)

If the GitHub release page is empty or unavailable, no public binary has been
published yet. Build the application from source using the instructions below.

## Why MIB Beacon instead of iReasoning?

[iReasoning MIB Browser](https://www.ireasoning.com/mibbrowser.shtml) is an active,
capable product, but it is still a proprietary Java/Swing application: its free tier
is limited to personal use and 10 loaded MIB modules, while tools such as the trap
sender, graphs, and discovery sit in paid tiers. MIB Beacon is being built as the
maintained, genuinely free and open-source alternative: no license keys, no module
caps, native desktop packages, and a mobile experience for field work.

The rest of the field leaves the same opening. This is the competitive landscape
captured during the 2026 product-planning research:

| Tool                             | Status                        | Where it falls short                                                                                                              |
| -------------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **iReasoning MIB Browser**       | Active, proprietary           | Java/Swing; free tier is personal-use only and capped at 10 MIBs; trap sender, graphs, and discovery require $495-$895/seat tiers |
| **SnmpB**                        | Abandoned (last release 2019) | Crash-prone, memory leaks, no packaging pipeline, and a dated Qt UI                                                               |
| **mbrowse / qtmib / Tkmib**      | Abandoned (2010-2014)         | GTK2/Qt4-era applications limited mostly to walk/get workflows                                                                    |
| **ManageEngine MibBrowser Free** | Freeware lead generation      | Unmaintained Java application, no trap sender, and not open source                                                                |
| **net-snmp CLI**                 | Active                        | The command-line workhorse, but it has no GUI, a strict parser, and cryptic errors                                                |
| **LibreNMS**                     | Active                        | A full NMS rather than an interactive MIB browser; no ad-hoc query UI                                                             |

The clearest opportunity is one none of those products covers: a maintained,
cross-platform FOSS GUI that can automatically resolve missing MIB dependencies from
online sources.

### Feature comparison with iReasoning

This matrix describes the intended v1 scope, not a promise that every row is complete
in the current beta. **✅** means v1 scope, **🔜** means designed now but planned for a
later release, and **➕** marks a MIB Beacon differentiator. See the
[product vision and feature matrix](docs/plans/00-product-vision.md) for the planning
source and accepted gaps.

| Category | Feature                                                                     | iReasoning            | MIB Beacon                                                                         |
| -------- | --------------------------------------------------------------------------- | --------------------- | ---------------------------------------------------------------------------------- |
| MIB      | SMIv1/v2 load and lenient parsing                                           | ✅ headline feature   | ✅ structured diagnostics showing what failed, where, and what was recovered ➕    |
| MIB      | Module cap                                                                  | 10 in free tier       | ✅ none                                                                            |
| MIB      | Persistent load list, module metadata, and unload                           | ✅                    | ✅                                                                                 |
| MIB      | **Online dependency auto-resolution**                                       | ❌                    | ✅ ➕                                                                              |
| MIB      | **Custom MIB sources (FTP/HTTP/JSON catalog/GitHub)**                       | ❌                    | ✅ ➕                                                                              |
| Browse   | Tree with node-type icons and properties panel                              | ✅                    | ✅                                                                                 |
| Browse   | Find in tree                                                                | ✅ by name            | ✅ fuzzy search across name, OID, and description ➕                               |
| Browse   | Unknown numeric OID to online lookup                                        | ❌                    | ✅ ➕                                                                              |
| Query    | Get/GetNext/GetBulk/Set/Walk/GetSubtree                                     | ✅                    | ✅                                                                                 |
| Query    | SNMPv1/v2c/v3 with SHA-2 auth and AES-256 privacy                           | ✅                    | ✅; AES-192 is an accepted engine gap                                              |
| Query    | Per-agent credential memory and agent table                                 | ✅                    | ✅ encrypted at rest ➕                                                            |
| Query    | Address groups for multi-agent operations                                   | ✅                    | ✅                                                                                 |
| Query    | Streaming results, cancellation, raw PDU view, and export                   | ✅                    | ✅                                                                                 |
| Query    | Actionable SNMPv3 error messages                                            | ❌ generic errors     | ✅ ➕                                                                              |
| Table    | Index-decoded rows, polling, rotation, and CSV export                       | ✅                    | ✅                                                                                 |
| Table    | Cell Set and RowStatus row creation/deletion                                | ✅                    | ✅                                                                                 |
| Traps    | Receiver for v1/v2c/v3 and informs, with decode and detail views            | ✅ basic free support | ✅                                                                                 |
| Traps    | Trap persistence and search                                                 | ✅ paid               | ✅                                                                                 |
| Traps    | Sender for v1/v2c traps and informs, presets, and NOTIFICATION-TYPE prefill | ✅ $495 tier          | ✅                                                                                 |
| Traps    | Rules/actions engine: filter to sound, command, email, or forward           | ✅ paid               | ✅ preview; automation runs while the engine is running                            |
| Tools    | Performance graphs with rate/delta and export                               | ✅ paid               | ✅                                                                                 |
| Tools    | Watches and polls                                                           | ✅ paid               | ✅; threshold actions in preview                                                   |
| Tools    | Subnet discovery                                                            | ✅ paid               | ✅                                                                                 |
| Tools    | Compare two devices side by side                                            | ✅ paid               | ✅                                                                                 |
| Tools    | **Walk-file save/load and offline diff**                                    | Partial               | ✅ ➕                                                                              |
| Tools    | Port view for interface utilization and errors                              | ✅ paid               | ✅                                                                                 |
| Tools    | Ping and traceroute                                                         | ✅ paid               | ✅ desktop hosts; not available on mobile                                          |
| Tools    | Switch port mapper and Cisco snapshot                                       | ✅ paid               | ✅ preview; depends on the MIBs the device answers; not verified on Cisco hardware |
| Platform | Windows, macOS, and Linux                                                   | ✅ Java               | ✅ native packages                                                                 |
| Platform | **Android/iOS phone and tablet**                                            | ❌                    | ✅ ➕                                                                              |
| Platform | Dark mode, HiDPI, and responsive UI                                         | ❌                    | ✅ ➕                                                                              |
| Export   | Prometheus `snmp_exporter` and Zabbix configuration exports                 | ❌                    | ✅ preview; review the generated files before deploying ➕                         |
| Misc     | Bookmarks combining agent, OID, and operation                               | ✅                    | ✅                                                                                 |
| Misc     | Log window with decoded packet exchange                                     | ✅                    | ✅                                                                                 |
| Misc     | CLI and scripting                                                           | ✅ bolted-on `.bat`   | 🔜 post-v1; the engine is already reusable                                         |

## Runtime kinds

MIB Beacon has three runtime kinds. They share the same application UI and engine API,
but place the UI and the SNMP-capable engine in different processes:

| Runtime kind | UI                                   | SNMP engine                    | Best for                                                         |
| ------------ | ------------------------------------ | ------------------------------ | ---------------------------------------------------------------- |
| **Desktop**  | Electron window on the same computer | Electron main process          | A single Linux, Windows, or macOS workstation                    |
| **Mobile**   | Native Android/iOS application       | In the mobile application      | Field work from a phone or tablet on the management network      |
| **Web LAN**  | Any modern browser on the LAN        | Per-tenant workers on one host | Shared, authenticated browser access without installing a client |

In **Web LAN** mode, browser requests travel over HTTPS and an authenticated WebSocket to
the server, and all SNMP, trap, resolver, and tool traffic originates from the server host.
Production requires sign-in, a TLS reverse proxy, and isolated tenant workers. The loopback
development mode (`pnpm dev:server`) has no TLS and runs the engines in the server process.
Neither is meant to be exposed to the internet.

## Choose a download

Each GitHub release is intended to include the following assets:

| Platform                        | Release asset    | Use it for                                                            |
| ------------------------------- | ---------------- | --------------------------------------------------------------------- |
| Linux                           | `.AppImage`      | Most glibc-based distributions; portable, no system install           |
| Debian/Ubuntu/Linux Mint        | `.deb`           | Native installation with `apt`                                        |
| Fedora/RHEL/Rocky/Alma/openSUSE | `.rpm`           | Native installation with `dnf`, `yum`, or `zypper`                    |
| Linux                           | `.flatpak`       | Sandboxed installation on distributions with Flatpak                  |
| Windows 10/11                   | `.exe`           | NSIS desktop installer                                                |
| macOS                           | `.dmg`           | Desktop application image                                             |
| Android                         | `.apk`           | Direct sideloading onto a device                                      |
| Android                         | `.aab`           | Store upload; **not directly installable** by end users               |
| iOS/iPadOS                      | `*-unsigned.ipa` | Advanced sideloading or re-signing only; not a normal App Store build |
| All                             | `SHA256SUMS`     | Checksums for verifying downloaded assets                             |

Release assets are named approximately
`MIB-Beacon-<version>-<platform>-<architecture>.<extension>`. Choose the architecture
that matches the device (`x86_64`/`x64` for most PCs, `arm64` for ARM devices).

### Verify a download

Download `SHA256SUMS` alongside the selected installer. On Linux, from the download
directory:

```bash
sha256sum -c SHA256SUMS --ignore-missing
```

On macOS, calculate a checksum and compare it with the matching line in
`SHA256SUMS`:

```bash
shasum -a 256 MIB-Beacon-*.dmg
```

On Windows PowerShell:

```powershell
Get-FileHash .\MIB-Beacon-*.exe -Algorithm SHA256
```

Checksums only detect a damaged or substituted download; they do not make this
unaudited software safe.

## Install a release

### Linux: AppImage (generic)

Use this on Ubuntu, Debian, Fedora, openSUSE, Arch, Manjaro, and most other
glibc-based desktop distributions:

```bash
chmod +x MIB-Beacon-*.AppImage
./MIB-Beacon-*.AppImage
```

The AppImage remains wherever it was downloaded or moved; deleting that file removes
the application. Some distributions require FUSE for AppImage support. Alpine Linux
uses musl rather than glibc and is not an official native target; use Flatpak where
available or build and test the software yourself.

> [!WARNING]
> On a default Ubuntu 24.04 installation, AppArmor may deny unprivileged user
> namespaces while the FUSE-mounted AppImage cannot use Electron's setuid sandbox.
> The generated AppImage launcher then falls back to Chromium's `--no-sandbox` mode.
> Prefer the Flatpak or a native deb/rpm package when process isolation matters, and
> do not use this AppImage for sensitive or corporate workloads without an independent
> security review. Do not weaken the host-wide AppArmor/user-namespace policy merely
> to suppress this warning.

### Debian, Ubuntu, Linux Mint, Pop!_OS, and derivatives

```bash
sudo apt install ./MIB-Beacon-*.deb
```

Uninstall with:

```bash
sudo apt remove mib-beacon
```

### Fedora

```bash
sudo dnf install ./MIB-Beacon-*.rpm
```

### RHEL, Rocky Linux, AlmaLinux, and compatible distributions

```bash
sudo dnf install ./MIB-Beacon-*.rpm
# On older releases: sudo yum install ./MIB-Beacon-*.rpm
```

### openSUSE

```bash
sudo zypper install ./MIB-Beacon-*.rpm
```

### Arch Linux and Manjaro

There is currently no official Arch package. Use the AppImage above, or install the
release Flatpak bundle:

```bash
flatpak install --user ./MIB-Beacon-*.flatpak
flatpak run com.librestatic.mibbeacon
```

The Flatpak bundle is not the same as a Flathub listing. Until the application is
published on Flathub, install the downloaded `.flatpak` file directly.

### Windows 10/11

1. Download the `.exe` installer from the release page.
2. Verify its SHA-256 checksum.
3. Run the installer and choose the installation directory when prompted.
4. Start **MIB Beacon** from the Start menu.

The installer is machine-wide so it can register `.mib`, `.my`, and `.smi` file
associations; Windows will ask for administrator approval.

The tag workflow distributes a clearly named unsigned Windows beta installer by default.
It verifies that the installer and installed executable are intentionally unsigned, then
installs, launches, verifies file associations, and uninstalls it before publication.
SmartScreen and unknown-publisher warnings are expected. Only proceed after downloading
from the project release page and verifying `SHA256SUMS`; do not disable Windows security
features globally. Signed Authenticode installers are an opt-in future release option.
Uninstall from **Settings → Apps → Installed apps**.

### macOS

1. Download the `.dmg` matching the Mac architecture.
2. Verify its SHA-256 checksum.
3. Open the DMG and drag **MIB Beacon** into **Applications**.
4. Eject the DMG, then launch MIB Beacon from Applications.

The tag workflow distributes a clearly named unsigned macOS beta DMG by default. It
mounts the DMG and smoke-tests the unsigned application before publication. Gatekeeper
will warn because no Developer ID signature or notarization ticket is present. Only
proceed after downloading from the project release page and verifying `SHA256SUMS`; use
Finder's per-app open flow if necessary and never disable Gatekeeper globally. Signed and
notarized DMGs are an opt-in future release option.

### Android

1. Download the `.apk` from the release page. Do not download the `.aab` for direct
   installation.
2. Verify the checksum on a trusted computer.
3. Allow installation from the specific browser or file-manager app when Android asks.
4. Open the APK and confirm installation.
5. Revoke the “install unknown apps” permission afterward.

The application requires native networking modules, so **Expo Go is not supported**.

### iOS and iPadOS

The release workflow produces an **unsigned device IPA**. It cannot be installed through
the App Store or by opening it normally. It must be re-signed or installed with a
compatible third-party sideloading tool and a valid Apple provisioning identity. The
exact process depends on that tool and Apple account and is intentionally not presented
as a supported one-click installation. Do not install it on a sensitive device.

## First-time setup

1. **Launch MIB Beacon.** Application state and imported modules are stored locally.
2. **Import a MIB.** Open **Browse**, choose **Import MIBs**, select a `.mib`, `.my`,
   `.smi`, or text MIB file, review the detected module and dependencies, then import it.
3. **Configure an SNMP target.** In the operation/query workspace, enter the device host,
   port, and SNMP version. For v1/v2c provide a community; for v3 provide the username,
   security level, and authentication/privacy settings required by the device.
4. **Test with a harmless read.** Query `1.3.6.1.2.1.1.1.0` (`sysDescr.0`) before trying
   walks, Sets, or trap operations.
5. **Review online resolution.** Open **Settings → Privacy & automation**. The resolver
   is enabled on a fresh install but asks for your consent, naming the hosts, before its
   first external request. Automatic resolution of missing imports is off until you turn
   it on, and you can disable the resolver entirely.
6. **Configure traps.** Start with UDP port **1162**, which does not normally require
   administrator/root privileges. Point the sending device at the computer running MIB
   Beacon and allow that UDP port through the host firewall.

### Trap receiver ports on Linux

The standard SNMP trap port, UDP 162, is privileged on Linux. Keep MIB Beacon listening
on its default port, 1162. If devices can only send to 162, redirect that port in the host
firewall with nftables (this affects traps arriving from the network, not from the same
host, and lasts until reboot unless added to your nftables configuration):

```bash
sudo nft add table inet mibbeacon
sudo nft 'add chain inet mibbeacon prerouting { type nat hook prerouting priority dstnat; }'
sudo nft add rule inet mibbeacon prerouting udp dport 162 redirect to :1162
```

Remove it with `sudo nft delete table inet mibbeacon`. Alternatively,
`sudo sysctl net.ipv4.ip_unprivileged_port_start=162` lets every unprivileged process on
the host bind port 162 and above, after which MIB Beacon can listen on 162 directly.

Do not add file capabilities (`setcap`) to the MIB Beacon executable: the dynamic loader
then ignores the path to the bundled libraries and the application no longer starts.
Windows and macOS users should also use 1162 rather than running the whole application as
administrator/root.

## Files and directories

### Source tree

```text
apps/desktop       Electron desktop shell and desktop packaging configuration
apps/mobile        Expo/React Native Android and iOS application
apps/server        Optional LAN web server and headless SNMP engine
packages/app       Shared screens, navigation, and application state
packages/core      Sessions, operations, MIB store, trap store, and orchestration
packages/smi       SMIv1/SMIv2 parsing and diagnostics
packages/transport Platform-specific network, filesystem, crypto, and storage adapters
packages/resolver  Online and custom MIB resolution
packages/ui        Shared user-interface components
packaging/flatpak  Flatpak manifest and desktop metadata
dev/snmpd          Docker-based SNMP test agent
docs/plans         Architecture, implementation, runtime, and packaging documentation
tests              Repository-level verification tests
```

### Generated files

- Desktop build output: `apps/desktop/out/`
- Desktop installers/packages: `apps/desktop/release/`
- Android APK: `apps/mobile/android/app/build/outputs/apk/release/`
- Android AAB: `apps/mobile/android/app/build/outputs/bundle/release/`
- iOS build output: `apps/mobile/ios/build/`

These directories may not exist until their corresponding build has run.

### Application data

The desktop application stores `mibbeacon.db`, resolver data, encrypted resolver secrets,
and window state in Electron's per-user application-data directory. The usual locations
are under `~/.config/` on Linux, `%APPDATA%` on Windows, and
`~/Library/Application Support/` on macOS; the exact subdirectory can vary by package and
OS. Back up the complete MIB Beacon directory before modifying or removing it.

The optional source-run LAN server defaults to:

```text
~/.mibbeacon/server/
```

The Docker Compose Web LAN runtime instead stores the same data in the named volume
`mib-beacon_mibbeacon-server-data`.

Mobile data lives in the application sandbox managed by Android or iOS and is normally
removed when the application is uninstalled.

## Build and run from source

### Prerequisites

- Git
- Node.js **22.13 or newer** (the engine uses the built-in `node:sqlite` module)
- pnpm **10.33.2** (the version pinned in `package.json`)
- A graphical desktop session for Electron
- Optional: Docker for the local SNMP test agent
- Android builds: Android Studio/SDK, Java, and an emulator or device
- iOS builds: macOS, Xcode, CocoaPods, and an Apple-compatible toolchain

Clone and install the workspace:

```bash
git clone https://github.com/LibreStatic/mib-beacon.git
cd mib-beacon
corepack enable
corepack prepare pnpm@10.33.2 --activate
pnpm install --frozen-lockfile
```

If the installed Node distribution does not include Corepack, install the pinned pnpm
version using the official pnpm installation method before running `pnpm install`.

### Desktop development

```bash
pnpm dev:desktop
```

Build distributables on the target operating system:

```bash
# Linux: AppImage, deb, and rpm
pnpm --filter @mibbeacon/desktop dist:linux

# Windows PowerShell: NSIS exe
pnpm --filter @mibbeacon/desktop dist:windows

# macOS: dmg
pnpm --filter @mibbeacon/desktop dist:mac
```

Cross-platform packaging is not guaranteed; build Windows packages on Windows and macOS
packages on macOS.

### Android development build

```bash
pnpm --filter @mibbeacon/mobile prebuild --platform android
pnpm dev:mobile
```

### iOS development build

Run this on macOS with Xcode installed:

```bash
pnpm --filter @mibbeacon/mobile prebuild --platform ios
pnpm --filter @mibbeacon/mobile ios
```

### Web LAN server

The LAN server runs on one trusted host and serves the UI to browsers on the management
network. It is the control plane: users sign in with a password (and a TOTP code when
enrolled), pick a tenant, and work against that tenant's own engine worker over an
authenticated WebSocket. SNMP, traps, resolver, and tool traffic originate from the
workers on the server host. Backup, restore, upgrade, and rollback are covered by the
[appliance operations guide](docs/APPLIANCE-OPERATIONS.md). Keep the server on a trusted,
firewalled network and never forward its ports from a router.

Production needs a TLS reverse proxy in front of the server and a container runtime.
`compose.yml` is the canonical deployment; `docker-compose.yml` is a compatibility
symlink to it.

#### Rootless deployment (default)

The server gets the runtime socket so it can start one worker container per tenant.
A rootless runtime confines that power to your own unprivileged user. The server asks the
runtime at startup and refuses to run against a rootful one unless you opt in.

1. Enable [rootless Docker](https://docs.docker.com/engine/security/rootless/) or the
   rootless Podman API socket (`systemctl --user enable --now podman.socket`), then point
   the CLI and Compose at it:

   ```bash
   export MIB_BEACON_RUNTIME_SOCKET="$XDG_RUNTIME_DIR/docker.sock"
   # Podman (not covered by automated tests): export MIB_BEACON_RUNTIME_SOCKET="$XDG_RUNTIME_DIR/podman/podman.sock"
   export DOCKER_HOST="unix://$MIB_BEACON_RUNTIME_SOCKET"
   ```

2. Create the secret key and the worker IPC directory outside the source checkout. Keep
   the key: without it, saved credentials cannot be decrypted. Never change it while
   keeping the data volume.

   ```bash
   install -d -m 700 "$HOME/.config/mibbeacon-server" "$HOME/.mibbeacon-ipc"
   (umask 077 && openssl rand -base64 32 > "$HOME/.config/mibbeacon-server/secret.key")
   export MIB_BEACON_SERVER_SECRET_KEY_FILE="$HOME/.config/mibbeacon-server/secret.key"
   export MIB_BEACON_WORKER_IPC_ROOT="$HOME/.mibbeacon-ipc"
   ```

3. Build the worker image and reference it by digest. The server refuses unpinned images.

   ```bash
   docker build -f apps/server/Dockerfile.worker -t mibbeacon-worker .
   export MIB_BEACON_WORKER_IMAGE="$(docker image inspect mibbeacon-worker --format '{{index .RepoDigests 0}}')"
   ```

   If that list is empty (Docker without the containerd image store), push the image to a
   registry you control and use the `name@sha256:...` reference it reports.

4. Tell the server how browsers reach it, then start it in bootstrap mode once:

   ```bash
   export MIB_BEACON_SERVER_TRUSTED_TLS_PROXY=true
   export MIB_BEACON_ALLOWED_ORIGINS=https://beacon.example.lan
   MIB_BEACON_BOOTSTRAP=1 docker compose -f compose.yml up -d --build
   docker compose -f compose.yml exec mibbeacon-server cat /data/bootstrap.token
   ```

5. Open the HTTPS address, enter the one-time token, create the first administrator, and
   create a tenant. Then restart without bootstrap mode:
   `docker compose -f compose.yml up -d`. See
   [appliance bootstrap](docs/APPLIANCE-BOOTSTRAP.md).

Keep the IPC root short (58 bytes at most): Unix socket addresses are limited in length.

Workers run as UID and GID 10001. The control plane creates one IPC directory per tenant
with mode `2770` and group 10001, and each worker socket has mode `0660`. Compose adds
group 10001 to the control container for this.

Each tenant worker runs on its own bridge network, separate from the control plane.

The server publishes TCP 8899 on `127.0.0.1` only, for the TLS proxy. Follow its output
with `docker compose -f compose.yml logs -f mibbeacon-server` and stop it with
`docker compose -f compose.yml down`. Adding `-v` also deletes the data volume.

#### TLS reverse proxy

The server does not terminate TLS. `MIB_BEACON_SERVER_TRUSTED_TLS_PROXY=true` states that
a proxy you trust does, and makes the server read the client address from the last
`X-Forwarded-For` entry. Caddy forwards that header and WebSockets by default:

```caddyfile
beacon.example.lan {
  tls internal
  reverse_proxy 127.0.0.1:8899
}
```

Nginx needs both set explicitly:

```nginx
map $http_upgrade $connection_upgrade {
  default upgrade;
  ''      close;
}

server {
  listen 443 ssl;
  server_name beacon.example.lan;
  ssl_certificate     /etc/nginx/tls/beacon.crt;
  ssl_certificate_key /etc/nginx/tls/beacon.key;
  client_max_body_size 64m;

  location / {
    proxy_pass http://127.0.0.1:8899;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_read_timeout 3600s;
  }
}
```

#### Receiving traps

Trap ports belong to tenant workers, not to the control plane. Map each tenant ID to a
host UDP port, restart the server, and start that tenant's trap receiver on the same port:

```bash
export MIB_BEACON_WORKER_TRAP_PORTS=<tenant-id>=1162
```

A rootless runtime cannot publish ports below 1024 without host configuration.

#### Rootful Docker (explicit opt-in)

Access to a rootful Docker socket is equivalent to root on the host. Use it only if you
accept that. The override runs the control plane as UID 1000, so hand it the key and the
IPC directory first:

```bash
sudo chown 1000:1000 "$MIB_BEACON_SERVER_SECRET_KEY_FILE"
sudo install -d -o 1000 -g 10001 -m 750 /var/lib/mibbeacon/worker-ipc
export MIB_BEACON_WORKER_IPC_ROOT=/var/lib/mibbeacon/worker-ipc
export MIB_BEACON_RUNTIME_SOCKET=/var/run/docker.sock
export DOCKER_GID="$(stat -c '%g' "$MIB_BEACON_RUNTIME_SOCKET")"
docker compose -f compose.yml -f compose.rootful.yml up -d --build
```

#### Source development

Development mode has no TLS, listens on loopback only, and runs tenant engines inside the
server process. It is not a deployment mode.

```bash
export MIB_BEACON_SERVER_SECRET_KEY="$(openssl rand -base64 32)"
MIB_BEACON_SERVER_DEV_LOCALHOST=true MIB_BEACON_BOOTSTRAP=1 pnpm dev:server
# Open http://localhost:8899
```

Keep the same key if you want to reuse the development data directory.

#### Configuration variables

| Variable                                       | Default                                   | Purpose                                                                                                                                                                                     |
| ---------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MIB_BEACON_SERVER_HOST`                       | `0.0.0.0`; `127.0.0.1` in development     | Listen address. Development mode accepts loopback only                                                                                                                                      |
| `MIB_BEACON_SERVER_PORT`                       | `8899`                                    | HTTP and WebSocket port                                                                                                                                                                     |
| `MIB_BEACON_SERVER_BIND`                       | `127.0.0.1`                               | Compose: host address on which the port is published                                                                                                                                        |
| `MIB_BEACON_SERVER_DATA`                       | `~/.mibbeacon/server`; `/data` in Compose | Database and cache directory                                                                                                                                                                |
| `MIB_BEACON_SERVER_SECRET_KEY`                 | unset                                     | Base64 32-byte key that encrypts saved credentials                                                                                                                                          |
| `MIB_BEACON_SERVER_SECRET_KEY_FILE`            | unset; required by Compose                | Owner-only file holding that key                                                                                                                                                            |
| `MIB_BEACON_SERVER_GENERATE_SECRET_KEY`        | `false`                                   | Let a development server create and store a key                                                                                                                                             |
| `MIB_BEACON_SERVER_TRUSTED_TLS_PROXY`          | unset                                     | Must be `true` in production                                                                                                                                                                |
| `MIB_BEACON_ALLOWED_ORIGINS`                   | required in production                    | Comma-separated `https://` origins that browsers use                                                                                                                                        |
| `MIB_BEACON_BOOTSTRAP`                         | `0`                                       | `1` enables creation of the first administrator                                                                                                                                             |
| `MIB_BEACON_SERVER_METRICS`                    | `false`                                   | Enable admin-authenticated aggregate `/metrics`                                                                                                                                             |
| `MIB_BEACON_SERVER_DEV_LOCALHOST`              | unset                                     | `true` selects loopback-only development mode                                                                                                                                               |
| `MIB_BEACON_ENABLE_LEGACY_ENGINE_BRIDGE`       | unset                                     | Development only: the unauthenticated `/ws` engine bridge                                                                                                                                   |
| `MIB_BEACON_TENANT_WORKER_RUNTIME`             | `in-process`; Compose sets `docker`       | Production requires `docker`                                                                                                                                                                |
| `MIB_BEACON_WORKER_IMAGE`                      | required with `docker`                    | Digest-pinned worker image                                                                                                                                                                  |
| `MIB_BEACON_WORKER_NETWORK`                    | `mibbeacon-workers`                       | Prefix of the per-tenant bridge networks                                                                                                                                                    |
| `MIB_BEACON_WORKER_IPC_ROOT`                   | required with `docker`                    | Absolute host path for worker sockets                                                                                                                                                       |
| `MIB_BEACON_WORKER_IPC_GID`                    | `10001`                                   | Group shared with the workers for those sockets                                                                                                                                             |
| `MIB_BEACON_WORKER_TRAP_PORTS`                 | unset                                     | `<tenant-id>=<udp-port>` pairs, comma separated                                                                                                                                             |
| `MIB_BEACON_DOCKER_ALLOW_ROOTFUL`              | `false`                                   | `true` accepts a rootful daemon                                                                                                                                                             |
| `MIB_BEACON_DOCKER_DAEMON_TRUST`               | unset                                     | Optional assertion (`rootless` or `rootful`); startup fails if the daemon differs                                                                                                           |
| `MIB_BEACON_DOCKER_BINARY`                     | `docker`                                  | Container CLI used by the server                                                                                                                                                            |
| `MIB_BEACON_RUNTIME_SOCKET`                    | required by Compose                       | Host path of the Podman or Docker socket                                                                                                                                                    |
| `MIB_BEACON_CONTAINER_USER`                    | `0:0`                                     | Compose: user of the control container, unprivileged on the host under rootless                                                                                                             |
| `DOCKER_GID`                                   | required by `compose.rootful.yml`         | Group owning the rootful socket                                                                                                                                                             |
| `MIB_BEACON_BACKUP_DIR`                        | `<data>/backups`; `/backups` in Compose   | Where encrypted backup archives are written.                                                                                                                                                |
| `MIB_BEACON_BACKUP_VOLUME`                     | `mibbeacon-server-backups`                | Compose volume or host directory mounted at `/backups`.                                                                                                                                     |
| `MIB_BEACON_BACKUP_KEEP`                       | `7`                                       | Archives of each kind to keep after a backup.                                                                                                                                               |
| `MIB_BEACON_SERVER_ALLOW_UNVERIFIED_MIGRATION` | `false`                                   | Development escape hatch: migrate at start without a verified backup.                                                                                                                       |
| `MIB_BEACON_MAX_ACTIVE_WORKERS`                | `20`                                      | Tenant workers that may run at once.                                                                                                                                                        |
| `MIB_BEACON_PREWARM_TENANTS`                   | unset                                     | Tenants that start with the server, so polling and watches continue: unset or `all` for every enabled tenant (none if they exceed the worker limit), `none`, or comma-separated tenant IDs. |
| `MIB_BEACON_WORKER_RSS_WARNING_BYTES`          | `536870912`                               | Worker memory use that logs a warning; 512 MiB is also the container limit.                                                                                                                 |

## Run a hosted release build

Pushing a version tag such as `v0.8.3` runs the complete no-cost beta matrix:
AppImage, deb, rpm, Flatpak, clearly named unsigned NSIS and DMG packages, signed Android
APK/AAB, and the unsigned IPA. A manual **Release** run from the GitHub Actions web UI
must target an existing matching version tag and can independently select each output,
including either the signed or unsigned Windows/macOS variant. The published inventory
and checksum gate adapt to that selection.

After the new release is published and its downloads are verified, the workflow keeps the
last 5 stable releases and the previous prerelease and deletes older releases. Git tags
are never deleted.

Signed Windows NSIS and signed/notarized macOS DMG are disabled by default because their
credentials require paid programs. Selecting a signed variant requires its documented
credentials; selecting its unsigned beta variant does not. APK/AAB always require the
Android release-keystore credentials. Use selective manual runs to test target families,
and label unsigned desktop packages as beta/testing artifacts.

## Validate a source checkout

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm verify:release-metadata
```

After building the complete local Linux and Android release inventory, inspect the
identity and hashes embedded in the artifacts themselves:

```bash
pnpm audit:artifact-identity
```

With KVM, QEMU, `qemu-img`, OpenSSH, and approximately 2 GB of temporary storage available,
the current x86_64 AppImage can also be exercised in a fresh official Ubuntu 24.04 VM. The
audit verifies the Ubuntu image's published checksum before booting it and records any sandbox
fallback honestly:

```bash
pnpm audit:ubuntu-vm-appimage
```

For a real local SNMP test agent:

```bash
docker compose -f dev/snmpd/docker-compose.yml up -d --build
pnpm spike:engine
```

## Security and operational notes

- Assume the code and binaries contain vulnerabilities until independently audited.
- Use a lab network and test credentials, not production SNMP communities or SNMPv3
  secrets.
- SNMPv1 and SNMPv2c community strings are not encryption. Prefer correctly configured
  SNMPv3 where possible.
- Online MIB resolution sends module names and requests to configured external sources.
  It is enabled by default, contacts nothing before you consent, and can be disabled.
  Automatic resolution during import is off by default.
- A JSON catalog may only point downloads at its own host and at hosts you list for it.
  Engine servers additionally refuse private and link-local addresses on other hosts
  unless you allow that for the source.
- Credentials and secret headers are not forwarded when a redirect leaves the origin, and
  SSH credentials are sent only to a server whose host key you confirmed.
- Vendor MIB packs come only from publishers whose signing key you trust, and are
  downloaded after you accept the license, size, and hosts for that version.
- Review imported vendor MIBs and their licenses before redistributing them.
- Prefer UDP 1162 for traps rather than elevated execution.
- The production LAN deployment requires sign-in and a TLS reverse proxy, and uses a
  rootless container runtime unless you explicitly opt in to a rootful one. Keep it on a
  trusted, firewalled network.

## Documentation map

The current documentation is implementation-oriented:

- [`docs/plans/00-product-vision.md`](docs/plans/00-product-vision.md) — product scope and feature matrix
- [`docs/plans/01-architecture.md`](docs/plans/01-architecture.md) — architecture and security boundaries
- [`docs/plans/02-scaffolding-and-spike.md`](docs/plans/02-scaffolding-and-spike.md) — development environment and feasibility work
- [`docs/plans/03-mib-catalog-and-parser.md`](docs/plans/03-mib-catalog-and-parser.md) — MIB import and catalog behavior
- [`docs/plans/04-snmp-operations.md`](docs/plans/04-snmp-operations.md) — agent setup and SNMP operations
- [`docs/plans/05-trap-receiver-sender.md`](docs/plans/05-trap-receiver-sender.md) — trap configuration
- [`docs/plans/06-online-mib-resolution.md`](docs/plans/06-online-mib-resolution.md) — resolver behavior and privacy
- [`docs/plans/07-custom-sources.md`](docs/plans/07-custom-sources.md) — custom HTTP/FTP/JSON/GitHub sources
- [`docs/plans/10-packaging-release.md`](docs/plans/10-packaging-release.md) — packages, signing, updates, and releases
- [`docs/user/custom-sources.md`](docs/user/custom-sources.md) — HTTP, JSONPath, FTP/FTPS, and GitHub source examples
- [`docs/user/faq.md`](docs/user/faq.md) — DES, Expo Go, mobile traps, permissions, and privacy
- [`docs/user/updates-signing-and-stores.md`](docs/user/updates-signing-and-stores.md) — updater, OTA, credentials, and store policy
- [`docs/RELEASE-CHECKLIST.md`](docs/RELEASE-CHECKLIST.md) — release-candidate evidence matrix

Start with this README for installation and first-time setup, then use the linked plan
for the relevant subsystem. Some planned features or publication steps may still be
incomplete in the beta.

## Contributing

Read [`CONTRIBUTING.md`](CONTRIBUTING.md) for the development gates, workspace
conventions, and definition of done. Any contribution should preserve the
local-first design, opt-in network access, actionable errors, and cancellable operations.
Report suspected vulnerabilities privately as described in [`SECURITY.md`](SECURITY.md).

## License

MIB Beacon is licensed under [GPL-3.0-or-later](LICENSE).
