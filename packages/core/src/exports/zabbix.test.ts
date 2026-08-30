import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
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
    expect(yaml).toContain('snmp_oid: "1.3.6.1.2.1.1.3.0"');
    expect(yaml).not.toMatch(
      /^\s*(?:value|community|password|secret):\s+"(?:public|private|password|secret)[^"]*"/im,
    );
    expect(yaml).not.toMatch(/(?:192\.168\.|10\.\d+\.|172\.(?:1[6-9]|2\d|3[01])\.)/);
  });
});
