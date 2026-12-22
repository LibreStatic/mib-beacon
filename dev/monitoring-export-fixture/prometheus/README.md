# Prometheus validator fixture

The `generator` and `exporter-check` services in `../compose.yml` run the official
`snmp_exporter` 0.30.1 generator and its `--dry-run` config check against an
export rendered from the bundled MIBs by `../generate-sample.ts`. No credentials
or deployment targets are involved.

```sh
MONITORING_EXPORT_RUN_DOCKER=1 node dev/audit/monitoring-export-validation.mjs
```
