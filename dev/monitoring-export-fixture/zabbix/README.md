# Zabbix validator fixture

This directory is intentionally credential-free. It documents the external
validator boundary for Zabbix YAML pinned to `7.4` (the optional Compose image
uses the explicit `7.4.0` tag).

Import validation requires a disposable Zabbix environment and an approved
import mechanism. The Docker service in `../compose.yml` is external-gated;
the local audit never invents credentials or contacts a deployment target.
