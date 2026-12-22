# Reporting a MIB Beacon bug

1. Reproduce the issue with the smallest safe example and record the expected
   and actual result.
2. In **Settings → Privacy & automation**, preview a local diagnostics bundle.
   Select only the sections needed, review every file, and remove anything
   sensitive before sharing.
3. Create the ZIP locally, then copy the generated issue template. Attach the
   reviewed bundle manually to the GitHub issue if its contents are appropriate
   for a public report.

MIB Beacon does not upload diagnostics, send telemetry, or put bundle contents
in an issue URL. Diagnostic archives must never contain SNMP communities,
SNMPv3 keys, passwords, tokens, private MIB material, packet payloads, or
unredacted host/user/path identifiers. Use the private security channel for
vulnerabilities instead of the public issue tracker.

The filename and SHA-256 in the issue template identify the local artifact; they
do not grant access to it. GitHub accounts and issue attachments may be public,
so review the archive immediately before attaching it.
