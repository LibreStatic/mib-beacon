import { describe, expect, it } from 'vitest';
import {
  buildMonitoringExportModel,
  validateMonitoringExportDraft,
  type MonitoringExportDraft,
} from './monitoring-model';

function node(overrides: Record<string, unknown> = {}) {
  return {
    oid: '1.3.6.1.2.1.1.1.0', name: 'sysDescr', kind: 'scalar', access: 'read-only', hasChildren: false, childCount: 0,
    ...overrides,
  } as never;
}

function draft(overrides: Partial<MonitoringExportDraft> = {}): MonitoringExportDraft {
  return {
    name: 'Core metrics', format: 'prometheus', version: '0.30.1',
    selectedNodes: [{ node: node() }], walkRoots: [], ...overrides,
  };
}

describe('monitoring export model', () => {
  it('normalizes names and produces deterministic ordering without secrets', () => {
    const result = buildMonitoringExportModel(draft({
      labels: { zeta: '2', alpha: '1' },
      selectedNodes: [
        { node: node({ oid: '1.3.6.1.2.1.1.3.0', name: 'sysUpTime' }) },
        { node: node({ name: 'ifé status' }) },
      ],
    }));
    expect(result.validation.errors).toEqual([]);
    expect(result.model?.nodes.map((item) => item.name)).toEqual(['ife_status', 'sysUpTime']);
    expect(Object.keys(result.model?.labels ?? {})).toEqual(['alpha', 'zeta']);
    expect(JSON.stringify(result.model)).not.toMatch(/community|password|secret/i);
  });

  it('accepts not-accessible tables as walk roots but not unreadable columns', () => {
    const table = node({ oid: '1.3.6.1.2.1.2.2', kind: 'table', name: 'ifTable', access: 'not-accessible' });
    expect(validateMonitoringExportDraft(draft({ selectedNodes: [{ node: table }] })).errors).toEqual([]);
    const column = node({ kind: 'column', name: 'hidden', access: 'not-accessible' });
    expect(validateMonitoringExportDraft(draft({ selectedNodes: [{ node: column }] })).errors).toEqual([
      expect.stringContaining('not accessible'),
    ]);
  });

  it('rejects secret-like labels, invalid walk roots, and version mismatches', () => {
    const validation = validateMonitoringExportDraft(draft({
      format: 'zabbix', version: '7.4', labels: { password: 'x' }, walkRoots: ['1.2.3'],
    }));
    expect(validation.errors).toEqual(expect.arrayContaining([
      expect.stringContaining('reserved for secret'),
      expect.stringContaining('Walk root'),
    ]));
  });
});
