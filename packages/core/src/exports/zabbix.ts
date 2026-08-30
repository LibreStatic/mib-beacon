import type { MonitoringExportModel, MonitoringExportNode } from './monitoring-model';
import { renderYaml } from './yaml';

export interface ZabbixExportResult {
  yaml: string;
}

function hash(value: string, seed: number): string {
  let result = (0x811c9dc5 ^ seed) >>> 0;
  for (const char of value) result = Math.imul(result ^ char.charCodeAt(0), 0x01000193) >>> 0;
  return result.toString(16).padStart(8, '0');
}

export function stableZabbixUuid(namespace: string, key: string): string {
  const hex = `${hash(namespace, 0)}${hash(key, 1)}${hash(`${namespace}:${key}`, 2)}${hash(key, 3)}`;
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function valueType(node: MonitoringExportNode): string {
  const syntax = node.syntax?.toLocaleLowerCase() ?? '';
  if (syntax.includes('integer') || syntax.includes('counter') || syntax.includes('gauge') || syntax.includes('timeticks')) return 'FLOAT';
  return 'TEXT';
}

export function renderZabbixTemplate(model: MonitoringExportModel): ZabbixExportResult {
  const namespace = `mibbeacon:${model.name}`;
  const templateUuid = stableZabbixUuid(namespace, 'template');
  const templateName = model.name.trim() || 'MIB Beacon export';
  const items = model.nodes.filter((node) => !node.walk || node.kind === 'scalar').map((node) => ({
    uuid: stableZabbixUuid(namespace, `item:${node.oid}`),
    name: node.description ? `${node.name}: ${node.description}` : node.name,
    type: 'SNMP_AGENT',
    key: `mibbeacon.${node.name}`,
    delay: `${model.intervalSeconds}s`,
    interface_ref: 'if1',
    snmp_oid: node.oid,
    value_type: valueType(node),
    ...(node.units ? { units: node.units } : {}),
    tags: [{ tag: 'source', value: 'mib-beacon' }],
  }));
  const discoveries = model.nodes.filter((node) => node.kind === 'table' || node.kind === 'entry').map((node) => ({
    uuid: stableZabbixUuid(namespace, `discovery:${node.oid}`),
    name: `${node.name} discovery`,
    type: 'SNMP_AGENT',
    key: `mibbeacon.discovery.${node.name}`,
    delay: `${model.intervalSeconds}s`,
    interface_ref: 'if1',
    snmp_oid: node.oid,
    item_prototypes: model.nodes.filter((candidate) => candidate.indexes?.length && candidate.oid.startsWith(node.oid)).map((candidate) => ({
      uuid: stableZabbixUuid(namespace, `prototype:${candidate.oid}`),
      name: candidate.name,
      type: 'SNMP_AGENT',
      key: `mibbeacon.${candidate.name}[{#SNMPINDEX}]`,
      delay: `${model.intervalSeconds}s`,
      interface_ref: 'if1',
      snmp_oid: `${candidate.oid}.{#SNMPINDEX}`,
      value_type: valueType(candidate),
    })),
  }));
  const ast = {
    zabbix_export: {
      version: '7.4',
      templates: [{
        uuid: templateUuid,
        template: templateName,
        name: templateName,
        groups: [{ name: 'Templates/MIB Beacon' }],
        items,
        discovery_rules: discoveries,
        macros: [
          { macro: '{$SNMP_COMMUNITY}', value: '<SET_IN_ZABBIX>' },
          { macro: '{$SNMPV3_USERNAME}', value: '<SET_IN_ZABBIX>' },
        ],
      }],
    },
  };
  return { yaml: `${renderYaml(ast)}\n` };
}
