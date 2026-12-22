# Zabbix validator fixture

The `zabbix-*` services in `../compose.yml` start a disposable Zabbix 7.4
(PostgreSQL, server and web API). The validation script imports the rendered
template through `configuration.import`, checks that items, discovery rules and
item prototypes exist, and removes the containers and volumes.

```sh
MONITORING_EXPORT_RUN_DOCKER=1 node dev/audit/monitoring-export-validation.mjs
```
