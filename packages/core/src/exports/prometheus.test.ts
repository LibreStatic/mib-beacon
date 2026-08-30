import { describe, expect, it } from 'vitest';
import { buildMonitoringExportModel, type MonitoringExportDraft } from './monitoring-model';
import { renderPrometheusGenerator } from './prometheus';

const draft: MonitoringExportDraft = {
  name: 'IF metrics', format: 'prometheus', version: '0.30.1', intervalSeconds: 30,
  selectedNodes: [
    { node: { oid: '1.3.6.1.2.1.2.2.1.8', name: 'ifOperStatus', kind: 'column', access: 'read-only', hasChildren: false, childCount: 0, syntax: 'Integer', indexes: ['ifIndex'], units: 'state' } as never },
    { node: { oid: '1.3.6.1.2.1.1.3.0', name: 'sysUpTime', kind: 'scalar', access: 'read-only', hasChildren: false, childCount: 0, syntax: 'TimeTicks', description: 'System uptime' } as never },
  ],
};

describe('Prometheus generator renderer', () => {
  it('renders deterministic modules, indexes, and symbolic auth placeholders', () => {
    const model = buildMonitoringExportModel(draft).model!;
    const first = renderPrometheusGenerator(model);
    const second = renderPrometheusGenerator(model);
    expect(first.yaml).toBe(second.yaml);
    expect(first.yaml).toContain('replace_me_v2c:');
    expect(first.yaml).toContain('replace_me_v3:');
    expect(first.yaml).toContain('ifOperStatus');
    expect(first.yaml).toContain('labelname: "ifIndex"');
    expect(first.yaml).not.toContain('192.');
  });
});
