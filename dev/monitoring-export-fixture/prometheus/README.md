# Prometheus validator fixture

This directory is intentionally credential-free. It documents the external
validator boundary for the Prometheus `snmp_exporter` generator pinned to
`0.30.1`; generated MIB Beacon artifacts are supplied by a caller at runtime.

The Docker service in `../compose.yml` is optional and does not claim a local
validation pass. A release/operator environment must provide the official
generator invocation and fixture MIBs, then retain its output as evidence.
