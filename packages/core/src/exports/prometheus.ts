import type { MonitoringExportModel, MonitoringExportNode } from './monitoring-model';
import { renderYaml } from './yaml';

export interface PrometheusExportResult {
  yaml: string;
  readme: string;
}

function syntaxType(node: MonitoringExportNode): string {
  const syntax = node.syntax?.toLocaleLowerCase() ?? '';
  if (syntax.includes('counter')) return 'counter';
  if (syntax.includes('gauge') || syntax.includes('integer') || syntax.includes('unsigned')) return 'gauge';
  return 'DisplayString';
}

function metric(node: MonitoringExportNode): Record<string, unknown> {
  return {
    name: node.name,
    oid: node.oid,
    type: syntaxType(node),
    help: node.description ?? `MIB metric ${node.name}`,
    ...(node.units ? { scale: 1, offset: 0 } : {}),
    ...(node.indexes?.length
      ? {
          indexes: node.indexes.map((label) => ({ labelname: label, type: 'DisplayString' })),
        }
      : {}),
    ...(node.enumValues
      ? { enum_values: Object.fromEntries(Object.entries(node.enumValues).sort(([a], [b]) => a.localeCompare(b))) }
      : {}),
    ...(node.units ? { overrides: { units: node.units } } : {}),
  };
}

export function renderPrometheusGenerator(model: MonitoringExportModel): PrometheusExportResult {
  const moduleName = model.name.toLocaleLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_|_$/g, '') || 'mibbeacon';
  const walk = model.walkRoots.length > 0 ? model.walkRoots : model.nodes.filter((node) => node.walk).map((node) => node.oid);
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
        walk,
        metrics: model.nodes.map(metric),
      },
    },
  };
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
    ].join('\n'),
  };
}
