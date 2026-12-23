import { describe, expect, it } from 'vitest';
import { formatDiagnostics, groupDiagnostics } from './mib-diagnostics';

const diagnostics = [
  {
    severity: 'recovered' as const,
    message: 'Appended missing terminating END statement',
    line: 9,
  },
  { severity: 'warning' as const, message: 'No identity' },
];

describe('module diagnostics', () => {
  it('groups by severity, worst first, and omits empty groups', () => {
    expect(groupDiagnostics(diagnostics).map((group) => group.severity)).toEqual([
      'warning',
      'recovered',
    ]);
  });

  it('formats a copyable report', () => {
    const report = formatDiagnostics(
      { name: 'X-MIB', objectCount: 1, isBase: false, parseStatus: 'recovered' },
      diagnostics,
    );
    expect(report).toContain('Module: X-MIB');
    expect(report).toContain('[recovered] line 9: Appended missing terminating END statement');
  });
});
