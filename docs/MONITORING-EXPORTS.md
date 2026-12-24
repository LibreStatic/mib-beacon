# Monitoring exports

MIB Beacon can save a confirmed monitoring draft and render it locally from
loaded MIB metadata. The Tools → Exports wizard supports:

- Prometheus `snmp_exporter` generator input pinned to `0.30.1`;
- Zabbix YAML pinned to `7.4`;
- deterministic ASCII metric names, stable Zabbix UUIDs, and repeatable output;
- explicit validation for inaccessible nodes, missing table indexes, duplicate
  names, invalid labels, and version mismatches.

Several objects can be exported together. Scalars are read as their `.0`
instance, a table or row expands to its readable columns, sibling columns can
label each other (lookups), and each metric accepts a type, scale or help
override. "Preview files" shows the rendered output before anything is saved.

## Secret boundary

Generated files contain symbolic placeholders only. Communities, SNMPv3 keys,
passwords, host addresses, authenticated URLs, and tenant identifiers must be
provided in the deployment system, never in a MIB Beacon draft. In the values
you type, the engine rejects credential-like fields, IPv4, IPv6 and MAC
addresses and qualified host names before persistence, and it scans rendered
text for credentials again before creating the ZIP artifact. A single-label
host name cannot be told apart from an ordinary word, so review labels. MIB
metadata such as descriptions is published text and is exported as written.

The ZIP is written to the local engine FileStore. It is not uploaded or sent to
an external service. Browser downloads read the artifact through bounded chunks;
native hosts may share the local artifact metadata through the platform share
surface.

## Validation boundary

Unit tests parse the rendered YAML. `dev/audit/monitoring-export-validation.mjs`
renders samples from the bundled MIBs and, with `MONITORING_EXPORT_RUN_DOCKER=1`
(as CI does), runs the official `snmp_exporter` 0.30.1 generator and config check
and imports the template into a disposable Zabbix 7.4. The generator needs the
MIB files that define the selected objects; they are not part of the export.
Unsupported or incomplete MIB metadata blocks export or produces an explicit
warning; indexes are never guessed.
