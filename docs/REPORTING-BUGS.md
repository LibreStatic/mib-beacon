# Reporting a MIB Beacon bug

1. Reproduce the issue with the smallest safe example and record the expected
   and actual result.
2. In **Settings → Privacy & automation**, write your optional note and choose
   **Preview bundle**. The preview shows the redacted text of every output file
   and of your note, with a count of the redactions. Select only the files you
   need, read each one, and do not attach anything sensitive.
3. Choose **Create local ZIP**. It contains exactly what the preview showed. Then
   **Download / share** it.
4. Choose **Copy issue template** (on Android and iOS, **Share issue template**)
   and **Open issue guide**, paste the template and attach the reviewed bundle
   yourself. The same actions are available in the Command Palette.

MIB Beacon does not upload diagnostics, send telemetry, or put bundle contents
in an issue URL. Secrets are always redacted; network, filesystem and account
identifiers are redacted unless you choose to preserve that category. Stored
communities, SNMPv3 keys, passwords and hosts are matched literally as well as
by pattern, but pattern matching cannot recognise every unstored value in free
text: a bare word typed in a note can be a password. Review before sharing, and
use the private security channel for vulnerabilities instead of the public issue
tracker.

The engine deletes its copy of a bundle when you delete it or close the panel,
and never keeps it longer than 24 hours. The filename and SHA-256 in the issue
template identify the local artifact; they do not grant access to it. GitHub
accounts and issue attachments are public.
