import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { buildMonitoringExportModel, type MonitoringExportDraft } from './monitoring-model';
import { renderZabbixTemplate, stableZabbixUuid } from './zabbix';

const draft: MonitoringExportDraft = {
  name: 'System',
  format: 'zabbix',
  version: '7.4',
  selectedNodes: [
    {
      node: {
        oid: '1.3.6.1.2.1.1.3.0',
        name: 'sysUpTime',
        kind: 'scalar',
        access: 'read-only',
        hasChildren: false,
        childCount: 0,
        syntax: 'TimeTicks',
      } as never,
    },
  ],
};

describe('Zabbix renderer', () => {
  it('matches the deterministic golden fixture', () => {
    const model = buildMonitoringExportModel(draft).model!;
    const yaml = renderZabbixTemplate(model).yaml;
    const expected = readFileSync(
      resolve(import.meta.dirname, 'fixtures/zabbix/system.expected.yml'),
      'utf8',
    );
    expect(yaml).toBe(expected);
  });

  it('keeps UUIDs stable and emits only symbolic credentials', () => {
    const model = buildMonitoringExportModel(draft).model!;
    const yaml = renderZabbixTemplate(model).yaml;
    expect(stableZabbixUuid('mibbeacon:System', 'template')).toBe(
      stableZabbixUuid('mibbeacon:System', 'template'),
    );
    expect(yaml).toContain('version: "7.4"');
    expect(yaml).toContain('macro: "{$SNMP_COMMUNITY}"');
    expect(yaml).toContain('snmp_oid: "get[1.3.6.1.2.1.1.3.0]"');
    expect(yaml).not.toMatch(
      /^\s*(?:value|community|password|secret):\s+"(?:public|private|password|secret)[^"]*"/im,
    );
    expect(yaml).not.toMatch(/(?:192\.168\.|10\.\d+\.|172\.(?:1[6-9]|2\d|3[01])\.)/);
  });

  it('turns columns of a not-accessible table into a discovery rule with prototypes', () => {
    const base = { hasChildren: false, childCount: 0, access: 'read-only', indexes: ['ifIndex'] };
    const { model, validation } = buildMonitoringExportModel({
      ...draft,
      selectedNodes: [
        {
          node: {
            oid: '1.3.6.1.2.1.2.2',
            name: 'ifTable',
            kind: 'table',
            access: 'not-accessible',
            hasChildren: true,
            childCount: 1,
          },
        },
        {
          node: {
            ...base,
            oid: '1.3.6.1.2.1.2.2.1.8',
            name: 'ifOperStatus',
            kind: 'column',
            syntax: 'INTEGER',
            enumValues: { up: 1, down: 2 },
          },
        },
      ],
    });
    expect(validation.errors).toEqual([]);
    const root = parse(renderZabbixTemplate(model!).yaml).zabbix_export;
    const uuid = /^[0-9a-f]{12}4[0-9a-f]{3}[89ab][0-9a-f]{15}$/;
    expect(root.template_groups[0].name).toBe(root.templates[0].groups[0].name);
    expect(root.template_groups[0].uuid).toMatch(uuid);
    const [rule] = root.templates[0].discovery_rules;
    expect(rule.snmp_oid).toBe('discovery[{#SNMPVALUE},1.3.6.1.2.1.2.2.1.8]');
    expect(rule.item_prototypes[0]).toMatchObject({
      snmp_oid: 'get[1.3.6.1.2.1.2.2.1.8.{#SNMPINDEX}]',
      key: 'mibbeacon.ifOperStatus[{#SNMPINDEX}]',
      valuemap: { name: 'ifOperStatus' },
    });
    expect(rule.uuid).toMatch(uuid);
    expect(rule).not.toHaveProperty('interface_ref');
  });

  it('requires columns when a table is selected for Zabbix', () => {
    const { validation } = buildMonitoringExportModel({
      ...draft,
      selectedNodes: [
        { node: { oid: '1.3.6.1.2.1.2.2', name: 'ifTable', kind: 'table', hasChildren: true, childCount: 1 } },
      ],
    });
    expect(validation.errors.join(' ')).toMatch(/at least one of its columns/);
  });
});
