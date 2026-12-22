import type { MonitoringExportModel, MonitoringExportNode } from './monitoring-model';
import { renderYaml } from './yaml';

export interface PrometheusExportResult {
  yaml: string;
  readme: string;
}

/**
 * The generator addresses MIB objects, not scalar instances: given a scalar
 * object it emits the ".0" GET itself and rejects an explicit "x.0".
 */
const objectOid = (node: MonitoringExportNode) =>
  node.kind === 'scalar' ? node.oid.replace(/\.0$/, '') : node.oid;

function walkList(model: MonitoringExportModel): string[] {
  const chosen = (
    model.walkRoots.length > 0
      ? model.nodes.filter(
          (node) =>
            model.walkRoots.includes(node.oid) || model.walkRoots.includes(objectOid(node)),
        )
      : model.nodes
  ).map(objectOid);
  // A selected table already covers its columns.
  return chosen.filter((oid) => !chosen.some((other) => oid.startsWith(`${other}.`)));
}

function lookups(model: MonitoringExportModel): Record<string, unknown>[] {
  const byOid = new Map(model.nodes.map((node) => [node.oid, node]));
  const entries = model.lookups.flatMap(({ source, target }) => {
    const indexes = byOid.get(source)?.indexes;
    return indexes?.length ? [{ source_indexes: indexes, lookup: target }] : [];
  });
  // Several source columns of one table describe the same lookup only once.
  return [...new Map(entries.map((entry) => [JSON.stringify(entry), entry])).values()];
}

function override(node: MonitoringExportNode): Record<string, unknown> | undefined {
  const { type, scale, help } = node.override ?? {};
  if (!type && scale === undefined && !help) return undefined;
  return {
    ...(type ? { type } : {}),
    ...(scale !== undefined ? { scale } : {}),
    ...(help ? { help } : {}),
  };
}

export function renderPrometheusGenerator(model: MonitoringExportModel): PrometheusExportResult {
  const moduleName =
    model.name
      .toLocaleLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_|_$/g, '') || 'mibbeacon';
  const renderedLookups = lookups(model);
  const overrides = Object.fromEntries(
    model.nodes.flatMap((node) => {
      const value = override(node);
      // Overrides are matched by metric (object) name or OID.
      return value ? [[objectOid(node), value]] : [];
    }),
  );
  // Only fields of generator v0.30.1's Config and ModuleConfig: it parses strictly.
  const ast = {
    auths: {
      replace_me_v2c: {
        version: 2,
        community: '${SNMP_COMMUNITY}',
      },
      replace_me_v3: {
        version: 3,
        username: '${SNMPV3_USERNAME}',
        security_level: 'authPriv',
        password: '${SNMPV3_AUTH_PASSWORD}',
        auth_protocol: 'SHA',
        priv_protocol: 'AES',
        priv_password: '${SNMPV3_PRIV_PASSWORD}',
      },
    },
    modules: {
      [moduleName]: {
        walk: walkList(model),
        ...(renderedLookups.length ? { lookups: renderedLookups } : {}),
        ...(Object.keys(overrides).length ? { overrides } : {}),
      },
    },
  };
  const modules = [...new Set(model.nodes.flatMap((node) => (node.module ? [node.module] : [])))].sort();
  const labels = Object.entries(model.labels);
  return {
    yaml: `${renderYaml(ast)}\n`,
    readme: [
      `# ${model.name} Prometheus generator input`,
      '',
      'This file is a deterministic generator input for snmp_exporter 0.30.1.',
      'Replace symbolic auth placeholders in deployment-managed files; MIB Beacon never writes credentials here.',
      '',
      `Polling interval: ${model.intervalSeconds}s`,
      `Metrics: ${model.nodes.length}`,
      `MIB modules the generator must load: ${modules.join(', ') || 'the modules defining the selected OIDs'}`,
      '',
      'Suggested Prometheus scrape settings (targets belong to your deployment):',
      '',
      '```yaml',
      `scrape_interval: ${model.intervalSeconds}s`,
      'params:',
      `  module: [${moduleName}]`,
      ...(labels.length
        ? [
            'relabel_configs:',
            ...labels.flatMap(([key, value]) => [
              `  - target_label: ${key}`,
              `    replacement: ${JSON.stringify(value)}`,
            ]),
          ]
        : []),
      '```',
    ].join('\n'),
  };
}
