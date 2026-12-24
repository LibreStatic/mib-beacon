# Custom MIB source examples

External resolution is enabled on a fresh install, but nothing is contacted until
you approve the prompt that names the hosts; automatic resolution of missing
imports is off by default. Imported definitions are untrusted input: review
diagnostics and source attribution before using them for Set operations.

## HTTP template

Use `@mib@` where the requested module name belongs:

```text
https://example.net/mibs/@mib@.mib
```

Alternatively configure a base URL and a fixed extension; the resolver tries
bounded filename variants. Basic-auth passwords and secret headers remain in
the engine's encrypted secret store and are omitted from exports.

## JSON catalog and JSONPath

For this catalog:

```json
{
  "modules": [
    { "name": "IF-MIB", "download": "https://example.net/mibs/IF-MIB.txt" },
    { "name": "SNMPv2-MIB", "download": "https://example.net/mibs/SNMPv2-MIB.txt" }
  ]
}
```

configure:

```text
Name JSONPath: $.modules[*].name
URL JSONPath:  $.modules[*].download
```

Preview fetches the live catalog and shows at most the first 4 KiB of raw JSON.
A name path is optional when module names can be derived safely from URLs.

Downloads are limited to the catalog's own host. If the catalog points at other
hosts, the preview lists them; add the ones you accept to **Additional download
hosts**, which also adds them to the consent prompt. Engine servers refuse
private and link-local addresses on those hosts unless you allow private
addresses for the source.

## SFTP and SCP

Use **Read host key** to fetch the server's SHA-256 fingerprint. No credential is
sent while reading it. Compare the value with the one your server administrator
published, confirm it, and save. SSH sources need an engine host with encrypted
secret storage.

## Browsing and importing remote files

**Settings → Resolver sources** can browse WebDAV, SSH, and FTP sources. Select a
file to import it or copy its path; the same actions are in the Command Palette.

## Vendor MIB packs

Packs are signed bundles from a publisher you trust. Add a publisher with its
HTTPS manifest URL and Ed25519 public key, and confirm the fingerprint. Before
anything is downloaded you review the version, license, size, modules, and hosts.
Daily update checks are off by default and the storage quota is configurable.

## FTP / explicit FTPS

Example anonymous FTP source:

```text
Host: ftp.example.net
Port: 21
Mode: FTP
Anonymous: yes
Path template: /pub/mibs/@mib@
Fixed extension: .mib
```

Passive mode is used. Explicit FTPS verifies the certificate and hostname on a
Node/Electron engine host; it is intentionally unavailable in the mobile
in-process engine. Credentials are never written to exported source JSON.

## GitHub tree

Provide owner, repository, branch, and an optional path prefix. A token is
optional for public repositories and is stored by reference when supplied.
The implementation uses the GitHub tree API rather than scraping HTML.
