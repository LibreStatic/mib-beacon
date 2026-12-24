import type { MonitoringExportModel, MonitoringExportNode } from './monitoring-model';
import { renderYaml } from './yaml';

export interface ZabbixExportResult {
  yaml: string;
}

const TEMPLATE_GROUP = 'Templates/MIB Beacon';

function hash(value: string, seed: number): string {
  let result = (0x811c9dc5 ^ seed) >>> 0;
  for (const char of value) result = Math.imul(result ^ char.charCodeAt(0), 0x01000193) >>> 0;
  return result.toString(16).padStart(8, '0');
}

/** Zabbix requires 32 hex digits shaped as a UUIDv4, without hyphens. */
export function stableZabbixUuid(namespace: string, key: string): string {
  const hex = `${hash(namespace, 0)}${hash(key, 1)}${hash(`${namespace}:${key}`, 2)}${hash(key, 3)}`;
  return `${hex.slice(0, 12)}4${hex.slice(13, 16)}8${hex.slice(17, 32)}`;
}

function valueType(node: MonitoringExportNode): 'FLOAT' | 'TEXT' {
  if (node.override?.type)
    return node.override.type === 'gauge' || node.override.type === 'counter' ? 'FLOAT' : 'TEXT';
  const syntax = node.syntax?.toLocaleLowerCase() ?? '';
  return /integer|counter|gauge|timeticks|unsigned/.test(syntax) ? 'FLOAT' : 'TEXT';
}

export function renderZabbixTemplate(model: MonitoringExportModel): ZabbixExportResult {
  const namespace = `mibbeacon:${model.name}`;
  const uuid = (key: string) => stableZabbixUuid(namespace, key);
  const templateName = model.name.trim() || 'MIB Beacon export';
  const delay = `${model.intervalSeconds}s`;
  const tags = [
    { tag: 'source', value: 'mib-beacon' },
    ...Object.entries(model.labels).map(([tag, value]) => ({ tag, value })),
  ];
  const valueMaps = new Map<string, Record<string, unknown>>();

  const describe = (node: MonitoringExportNode) => {
    let valuemap: string | undefined;
    if (node.enumValues && valueType(node) === 'FLOAT') {
      valuemap = node.name;
      valueMaps.set(valuemap, {
        uuid: uuid(`valuemap:${node.oid}`),
        name: valuemap,
        mappings: Object.entries(node.enumValues)
          .sort(([, a], [, b]) => a - b)
          .map(([label, value]) => ({ value: String(value), newvalue: label })),
      });
    }
    const description = node.override?.help ?? node.description;
    const type = valueType(node);
    return {
      value_type: type,
      // Text history has no trends; Zabbix rejects the default for those items.
      ...(type === 'TEXT' ? { trends: '0' } : {}),
      ...(node.units ? { units: node.units } : {}),
      ...(description ? { description } : {}),
      ...(node.override?.scale !== undefined
        ? { preprocessing: [{ type: 'MULTIPLIER', parameters: [String(node.override.scale)] }] }
        : {}),
      ...(valuemap ? { valuemap: { name: valuemap } } : {}),
      tags,
    };
  };

  const items = model.nodes
    .filter((node) => node.kind === 'scalar')
    .map((node) => ({
      uuid: uuid(`item:${node.oid}`),
      name: node.name,
      type: 'SNMP_AGENT',
      snmp_oid: `get[${node.oid}]`,
      key: `mibbeacon.${node.name}`,
      delay,
      ...describe(node),
    }));

  // One discovery rule per conceptual row: a column's parent arc is its entry.
  const rows = new Map<string, MonitoringExportNode[]>();
  for (const node of model.nodes.filter((candidate) => candidate.kind === 'column')) {
    const entry = node.oid.slice(0, node.oid.lastIndexOf('.'));
    rows.set(entry, [...(rows.get(entry) ?? []), node]);
  }
  const discoveries = [...rows].map(([entry, columns]) => {
    const lookup = model.lookups.find(({ source }) => columns.some((column) => column.oid === source));
    const table = model.nodes.find(
      (node) =>
        (node.kind === 'table' || node.kind === 'entry') && `${entry}.`.startsWith(`${node.oid}.`),
    );
    const ruleName = table?.name ?? `${columns[0]!.name} rows`;
    const key = columns[0]!.name;
    return {
      uuid: uuid(`discovery:${entry}`),
      name: `${ruleName} discovery`,
      type: 'SNMP_AGENT',
      snmp_oid: `discovery[{#SNMPVALUE},${lookup?.target ?? columns[0]!.oid}]`,
      key: `mibbeacon.discovery.${key}`,
      delay,
      item_prototypes: columns.map((column) => ({
        uuid: uuid(`prototype:${column.oid}`),
        name: `${column.name}[${lookup ? '{#SNMPVALUE}' : '{#SNMPINDEX}'}]`,
        type: 'SNMP_AGENT',
        snmp_oid: `get[${column.oid}.{#SNMPINDEX}]`,
        key: `mibbeacon.${column.name}[{#SNMPINDEX}]`,
        delay,
        ...describe(column),
      })),
    };
  });

  const ast = {
    zabbix_export: {
      version: '7.4',
      template_groups: [{ uuid: uuid(`group:${TEMPLATE_GROUP}`), name: TEMPLATE_GROUP }],
      templates: [
        {
          uuid: uuid('template'),
          template: templateName.replace(/[^A-Za-z0-9_ .-]/g, '_'),
          name: templateName,
          groups: [{ name: TEMPLATE_GROUP }],
          ...(items.length ? { items } : {}),
          ...(discoveries.length ? { discovery_rules: discoveries } : {}),
          macros: [
            { macro: '{$SNMP_COMMUNITY}', value: '<SET_IN_ZABBIX>' },
            { macro: '{$SNMPV3_USERNAME}', value: '<SET_IN_ZABBIX>' },
          ],
          ...(valueMaps.size ? { valuemaps: [...valueMaps.values()] } : {}),
        },
      ],
    },
  };
  return { yaml: `${renderYaml(ast)}\n` };
}
