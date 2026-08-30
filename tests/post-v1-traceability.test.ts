import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildTraceability } from '../dev/audit/post-v1-traceability.mjs';

describe('post-v1 traceability inventory', () => {
  it('covers every numbered post-v1 plan with an honest status and next step', () => {
    const report = buildTraceability();
    expect(report.checks).toEqual({
      missingLinks: [],
      duplicateOwners: [],
      missingEvidence: [],
      invalidStatuses: [],
      ok: true,
    });
    expect(report.plans).toHaveLength(27);
    for (const plan of report.plans) {
      expect(plan.next.length).toBeGreaterThan(20);
      for (const evidence of plan.evidence) {
        expect(existsSync(new URL(`../${evidence}`, import.meta.url))).toBe(true);
      }
    }
  });

  it('keeps implementation, platform, and external status categories distinct', () => {
    const statuses = new Set(buildTraceability().plans.map((plan) => plan.status));
    expect(statuses).toEqual(
      new Set(['implemented', 'partial', 'post-v1-pending', 'external-gated']),
    );
  });
});
