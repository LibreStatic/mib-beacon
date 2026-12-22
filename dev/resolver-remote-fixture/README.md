# Remote resolver source fixture

Local SFTP/SCP (OpenSSH), WebDAV (lighttpd), and FTP/FTPS (vsftpd) servers with
valid and invalid MIBs, a deep path, hostile names, and two different SSH host
keys. Test use only: the credentials are `mibtest` / `mibtest` and every port is
bound to localhost.

```bash
docker compose -f dev/resolver-remote-fixture/compose.yml up -d --build
MIBBEACON_REMOTE_FIXTURE=1 pnpm exec vitest run \
  packages/resolver/src/sources/remote.docker.integration.test.ts
docker compose -f dev/resolver-remote-fixture/compose.yml down
```

Ports can be changed with `SFTP_PORT`, `SFTP_ROTATED_PORT`, `WEBDAV_PORT`,
`FTP_PORT`, `FTP_PASV_MIN`, and `FTP_PASV_MAX`; pass the same variables to the
test run.
