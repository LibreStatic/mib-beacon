# Resolver Remote Protocols and Browsing Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add SFTP, SCP, WebDAV, and remote directory browsing while preserving resolver consent, validation, cancellation, and secret safety.

**Architecture:** Extend resolver source types and Transport with narrow optional SSH/file-listing capabilities. SFTP/SCP are Node-only and host-key-pinned; WebDAV uses the existing HTTP seam; FTP listing extends the existing passive client. A shared browser API returns bounded normalized entries independent of protocol.

**Tech Stack:** TypeScript, existing TCP/HTTP transports, `ssh2` on Node, SQLite, Vitest, Docker fixtures.

---

**Dependencies:** Plans 01 and 02.

## Locked source additions

```ts
type SourceConfig =
  | ExistingSourceConfig
  | { kind: 'sftp'; host: string; port: number; root: string; username: string; credentialRef: string; hostKeySha256: string }
  | { kind: 'scp'; host: string; port: number; pathTemplate: string; username: string; credentialRef: string; hostKeySha256: string }
  | { kind: 'webdav'; baseUrl: string; root: string; auth: HttpAuthConfig };

interface SourceBrowseEntry {
  name: string;
  path: string;
  kind: 'directory' | 'file';
  size?: number;
  modifiedAt?: number;
}
```

Browse responses cap at 1,000 entries and include `truncated`. Paths are
protocol-relative normalized POSIX paths; `..`, encoded traversal, NUL, and
absolute escape are rejected.

### Task 1: Generalize HTTP for WebDAV

**Files:**
- Modify: `packages/transport/src/types.ts`
- Modify: `packages/transport/src/node/http.ts`
- Modify: `packages/transport/src/react-native/misc.ts`
- Test: `packages/transport/src/node/transport.test.ts`
- Create: `packages/resolver/src/sources/webdav.ts`
- Create: `packages/resolver/src/sources/webdav.test.ts`

**Steps:**
1. Write failing tests for `PROPFIND`, XML multistatus parsing, Depth `0/1`,
   relative URL resolution, auth, cancellation, response/body caps, traversal,
   redirects, and TLS errors.
2. Extend `HttpRequest.method` to the explicit union `GET | POST | HEAD |
   PROPFIND`; add `bodyBytes` only if current adapters require it.
3. Implement namespace-insensitive DAV XML parsing without executing DTDs or
   external entities. Reject XML over 2 MiB and more than 1,000 responses.
4. `fetchModule` performs GET on the selected path and reuses existing MIB text
   validation/cache/attribution.
5. Run tests and commit `feat(resolver): add WebDAV source`.

### Task 2: Add host-key-pinned SSH transport

**Files:**
- Modify: `packages/transport/src/types.ts`
- Create: `packages/transport/src/node/ssh.ts`
- Create: `packages/transport/src/node/ssh.test.ts`
- Modify: `packages/transport/src/node/index.ts`
- Modify: `packages/transport/package.json`

**Steps:**
1. Add `SshFileClient` with `probeHostKey`, `listSftp`, `readSftp`, and `readScp`.
   It is optional on `Transport`.
2. Tests must prove password/private-key secret refs, encrypted SecretStore
   requirement, SHA-256 host-key match, mismatch rejection, timeouts,
   cancellation, download caps, symlink/root escape rejection, and redacted
   errors.
3. Use current stable `ssh2`. Never enable keyboard-interactive prompts,
   SSH-agent forwarding, remote commands, or TOFU on a saved source.
4. First test of an unsaved draft may return the observed fingerprint and
   `requires-confirmation`; saving requires the exact accepted fingerprint.
5. SCP is retrieval by constructed file path only. Directory browsing uses
   SFTP, never shell `ls`.
6. Run tests and commit `feat(transport): add pinned SSH file client`.

### Task 3: Extend FTP with safe directory listing

**Files:**
- Modify: `packages/resolver/src/ftp.ts`
- Modify: `packages/resolver/src/ftp.test.ts`
- Modify: `packages/resolver/src/ftp.docker.integration.test.ts`
- Modify: `dev/ftp-fixture/Dockerfile`
- Modify: `dev/ftp-fixture/README.md`
- Modify: `dev/ftp-fixture/docker-compose.yml`
- Modify: `dev/ftp-fixture/vsftpd.conf`
- Add fixtures under: `dev/ftp-fixture/mibs/`

**Steps:**
1. Add tests for MLSD, LIST fallback, passive data sockets, FTPS verification,
   spaces/non-ASCII names, file/directory type, caps, cancellation, and malicious
   listing lines.
2. Prefer MLSD. Use LIST only with a deliberately limited Unix/DOS parser and
   mark unknown rows unusable.
3. Never recurse automatically. One browse call lists one directory.
4. Keep React Native FTPS unavailable when hostname/certificate verification
   cannot be guaranteed; render the capability alternative.
5. Run unit and opt-in Docker integration tests, then commit
   `feat(resolver): browse FTP sources`.

### Task 4: Persist new source kinds and add resolver browser API

**Files:**
- Modify: `packages/resolver/src/sources/types.ts`
- Modify: `packages/resolver/src/resolver.ts`
- Modify: `packages/core/src/db/resolver-store.ts`
- Modify: `packages/core/src/resolver-service.ts`
- Modify: `packages/core/src/api/engine-api.ts`
- Modify: `packages/core/src/bridge.ts`
- Modify: `packages/core/src/proxy.ts`
- Test: `packages/core/src/resolver-engine.test.ts`

**Steps:**
1. Write failing round-trip/migration/API tests for all new source kinds and
   `resolver.sources.browse(sourceIdOrDraft, path, handleId)`.
2. Sensitive SSH and HTTP credentials remain SecretStore refs. Exported source
   config contains `credentialRequired: true`, never secret values.
3. Browse an unsaved draft without persisting it. A saved source uses confirmed
   config while an edit remains a local draft.
4. Stream batches on the existing resolver event channel and support
   cancellation. Stale batches are ignored by handle ID/generation.
5. Run tests and commit `feat(core): expose resolver source browsing`.

### Task 5: Build source editors and browser UI

**Files:**
- Modify: `packages/app/src/screens/SettingsScreen.tsx`
- Create: `packages/app/src/components/RemoteSourceBrowser.tsx`
- Create: `packages/app/src/resolver-source-browser.test.ts`
- Modify: `packages/app/src/command-palette.ts`

**Steps:**
1. Add source-kind forms with exact capability gates and inline TLS/host-key
   explanations. SSH credential choices: password or private key plus optional
   passphrase, all secret fields write-only.
2. Test connection discovers an SSH fingerprint but cannot persist it without
   explicit confirmation. A mismatch restores the last-confirmed source.
3. Browser supports breadcrumb/up, refresh, file select, filter, and pagination/
   truncation notice. Compact layouts use a fully scrollable page, not a clipped
   split pane.
4. Selecting a file can populate the path template or import it after the normal
   external-access consent flow.
5. Commands: Browse selected source, Test source, Refresh listing, Copy path,
   and Import selected MIB.
6. Run tests and commit `feat(app): browse remote resolver sources`.

### Task 6: Integration and acceptance

Create `dev/resolver-remote-fixture/compose.yml` with OpenSSH SFTP/SCP, WebDAV,
FTP/FTPS, valid/invalid MIBs, deep paths, hostile names, and rotated host key.
The fixture binds localhost only and uses test credentials.

Run:

```bash
rtk pnpm vitest run packages/resolver packages/transport/src/node/ssh.test.ts packages/core/src/resolver-engine.test.ts packages/app/src/resolver-source-browser.test.ts
rtk pnpm typecheck
rtk pnpm lint
rtk pnpm test
```

Then run the opt-in fixture transcript, browser phone/tablet/desktop pass,
Android capability-gate pass, Arabic/hostile-theme/accessibility checks,
smaller-model audit, parent review, and commit
`test(resolver): verify remote source protocols`.

## Acceptance criteria

- SSH host keys are pinned before a source can be saved.
- Credentials never enter SQLite, exports, logs, command lines, or UI reads.
- Every protocol shares bounded validation, attribution, consent, cancellation,
  and stale-event behavior.
- Unsupported native protocol combinations are explained rather than hidden.
