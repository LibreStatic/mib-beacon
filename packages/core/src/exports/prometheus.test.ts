import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildMonitoringExportModel, type MonitoringExportDraft } from './monitoring-model';
import { renderPrometheusGenerator } from './prometheus';

const draft: MonitoringExportDraft = {
  name: 'IF metrics',
  format: 'prometheus',
  version: '0.30.1',
  intervalSeconds: 30,
  includeDescriptions: true,
  selectedNodes: [
    {
      node: {
        oid: '1.3.6.1.2.1.2.2.1.8',
        name: 'ifOperStatus',
        kind: 'column',
        access: 'read-only',
        hasChildren: false,
        childCount: 0,
        syntax: 'Integer',
        indexes: ['ifIndex'],
        units: 'state',
        description: 'Interface operational state',
      } as never,
    },
    {
      node: {
        oid: '1.3.6.1.2.1.1.3.0',
        name: 'sysUpTime',
        kind: 'scalar',
        access: 'read-only',
        hasChildren: false,
        childCount: 0,
        syntax: 'TimeTicks',
        description: 'System uptime',
      } as never,
    },
  ],
};

describe('Prometheus generator renderer', () => {
  it('matches the deterministic golden fixture', () => {
    const model = buildMonitoringExportModel(draft).model!;
    const result = renderPrometheusGenerator(model);
    const expected = readFileSync(
      resolve(import.meta.dirname, 'fixtures/prometheus/if-metrics.expected.yml'),
      'utf8',
    );
    expect(result.yaml).toBe(expected);
  });

  it('honors the output contract without deployment secrets or targets', () => {
    const model = buildMonitoringExportModel(draft).model!;
    const { yaml, readme } = renderPrometheusGenerator(model);
    expect(yaml).toContain('replace_me_v2c:');
    expect(yaml).toContain('replace_me_v3:');
    expect(yaml).toContain('labelname: "ifIndex"');
    expect(`${yaml}\n${readme}`).not.toMatch(
      /^\s*(?:community|password|priv_password):\s+"(?:public|private|secret|password)[^"]*"/im,
    );
    expect(`${yaml}\n${readme}`).not.toMatch(
      /(?:192\.168\.|10\.\d+\.|172\.(?:1[6-9]|2\d|3[01])\.)/,
    );
    expect(renderPrometheusGenerator(model).yaml).toBe(renderPrometheusGenerator(model).yaml);
  });
});
