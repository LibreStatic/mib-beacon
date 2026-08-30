# Monitoring exports

MIB Beacon can save a confirmed monitoring draft and render it locally from
loaded MIB metadata. The Tools → Exports wizard supports:

- Prometheus `snmp_exporter` generator input pinned to `0.30.1`;
- Zabbix YAML pinned to `7.4`;
- deterministic ASCII metric names, stable Zabbix UUIDs, and repeatable output;
- explicit validation for inaccessible nodes, missing table indexes, duplicate
  names, invalid labels, and version mismatches.

## Secret boundary

Generated files contain symbolic placeholders only. Communities, SNMPv3 keys,
passwords, host addresses, authenticated URLs, and tenant identifiers must be
provided in the deployment system, never in a MIB Beacon draft. The engine
rejects credential-like fields and network addresses before persistence and
scans rendered text again before creating the ZIP artifact.

The ZIP is written to the local engine FileStore. It is not uploaded or sent to
an external service. Browser downloads read the artifact through bounded chunks;
native hosts may share the local artifact metadata through the platform share
surface.

## Validation boundary

Unit tests validate the shared model and deterministic renderers. Acceptance
against the official `snmp_exporter` generator and Zabbix 7.4 importer remains a
release gate requiring the pinned Docker fixtures and a manual review of the
resulting files. Unsupported or incomplete MIB index metadata blocks export or
produces an explicit warning; indexes are never guessed.
