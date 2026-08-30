import { describe, expect, it } from 'vitest';
import { buildMonitoringExportModel, type MonitoringExportDraft } from './monitoring-model';
import { renderZabbixTemplate, stableZabbixUuid } from './zabbix';

const draft: MonitoringExportDraft = {
  name: 'System', format: 'zabbix', version: '7.4',
  selectedNodes: [{ node: { oid: '1.3.6.1.2.1.1.3.0', name: 'sysUpTime', kind: 'scalar', access: 'read-only', hasChildren: false, childCount: 0, syntax: 'TimeTicks' } as never }],
};

describe('Zabbix renderer', () => {
  it('keeps UUIDs stable and emits 7.4 macros without deployment secrets', () => {
    const model = buildMonitoringExportModel(draft).model!;
    expect(stableZabbixUuid('mibbeacon:System', 'template')).toBe(stableZabbixUuid('mibbeacon:System', 'template'));
    const yaml = renderZabbixTemplate(model).yaml;
    expect(yaml).toContain('version: "7.4"');
    expect(yaml).toContain('macro: "{$SNMP_COMMUNITY}"');
    expect(yaml).toContain('snmp_oid: "1.3.6.1.2.1.1.3.0"');
    expect(yaml).not.toContain('public');
  });
});
