# Security policy

## Supported versions

Security fixes are released for the newest stable release, and for a published
prerelease only while it is newer than that stable release. Versions without a
prerelease suffix, including 0.x versions, are published as stable releases; they
are still beta software, so read the security disclaimer in the README.

## Private disclosure

Do **not** open a public issue for a suspected vulnerability or include secrets,
device addresses, communities, SNMPv3 keys, or packet captures in public.
Use GitHub's private vulnerability-reporting form:

<https://github.com/LibreStatic/mib-beacon/security/advisories/new>

Include the affected version/platform, reproduction steps, impact, and the
smallest sanitized proof available. If the private form is unavailable, wait
for a private channel to be restored rather than publishing exploit details.

No bounty, response-time SLA, or guarantee of a fix is currently offered.

## Server appliance

Run the appliance only on a management network, behind a TLS reverse proxy, on a rootless
container runtime. Keep the master key outside the data volume and the backup identity off
the appliance. Deployment, backup, key rotation, and incident procedures are in the
[appliance operations guide](docs/APPLIANCE-OPERATIONS.md). No data is sent to a hosted
service.
