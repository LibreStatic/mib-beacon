import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildTraceability, POST_V1_EVIDENCE } from '../dev/audit/post-v1-traceability.mjs';

const root = new URL('../', import.meta.url);
const readme = readFileSync(new URL('docs/plans/post-v1/README.md', root), 'utf8');

const failing = (input: Parameters<typeof buildTraceability>[0]) => {
  const { ok, ...checks } = buildTraceability(input).checks;
  expect(ok).toBe(false);
  return Object.fromEntries(Object.entries(checks).filter(([, list]) => list.length));
};

const withEntry = (id: string, patch: Record<string, unknown>) => ({
  ...POST_V1_EVIDENCE,
  [id]: { ...POST_V1_EVIDENCE[id as keyof typeof POST_V1_EVIDENCE], ...patch },
});

describe('post-v1 traceability inventory', () => {
  it('covers every numbered post-v1 plan with an honest status and next step', () => {
    const report = buildTraceability();
    expect(report.checks).toEqual({
      missingLinks: [],
      missingDeclarations: [],
      invalidDeclarations: [],
      duplicateOwners: [],
      missingEvidence: [],
      incompleteEntries: [],
      invalidStatuses: [],
      ok: true,
    });
    expect(report.plans).toHaveLength(27);
    expect(report.declarations.length).toBeGreaterThan(15);
    for (const plan of report.plans) {
      expect(plan.next.length).toBeGreaterThan(20);
      expect(plan).toMatchObject({
        validation: expect.any(Array),
        platformEvidence: expect.any(Array),
        externalGate: expect.any(String),
        commit: expect.stringMatching(/^[0-9a-f]{7,40}$/),
      });
      for (const evidence of plan.evidence) {
        expect(existsSync(new URL(evidence, root)), evidence).toBe(true);
      }
    }
  });

  it('keeps unstarted publication plans pending with their external gate recorded apart', () => {
    for (const plan of buildTraceability().plans.filter(({ id }) => id >= '23' && id <= '26')) {
      expect(plan.status, plan.id).toBe('post-v1-pending');
      expect(plan.externalGate, plan.id).not.toBe('none');
    }
  });

  it('has every plan committed, so a clean checkout passes the same checks', () => {
    // Source archives have no git metadata; reading the directory above covers them.
    if (!existsSync(new URL('.git', root))) return;
    const tracked = execFileSync('git', ['ls-files', 'docs/plans/post-v1'], {
      cwd: root,
      encoding: 'utf8',
    });
    for (const file of readdirSync(new URL('docs/plans/post-v1', root))) {
      expect(tracked).toContain(`docs/plans/post-v1/${file}`);
    }
  });

  it('fails when the declaration table is deleted', () => {
    const withoutTable = readme.replace(/^\|.*$/gm, (line) =>
      line.includes('(2026-07-20-') ? line : '',
    );
    expect(failing({ readme: withoutTable })).toEqual({
      missingDeclarations: ['declaration traceability table'],
    });
  });

  it('fails on a lost, repeated, or unknown declaration owner', () => {
    const row = readme.split('\n').find((line) => line.startsWith('| Cisco snapshot'))!;
    expect(row).toContain('Plan 11');
    expect(failing({ readme: readme.replace(row, '| Other | plan 00 | Plan 10 |') })).toEqual({
      missingDeclarations: ['11'],
    });
    expect(failing({ readme: readme.replace(row, `${row}\n${row}`) })).toEqual({
      duplicateOwners: ['cisco snapshot'],
    });
    expect(failing({ readme: readme.replace(row, row.replace('Plan 11', 'Plan 99')) })).toEqual({
      missingDeclarations: ['11'],
      invalidDeclarations: ['Cisco snapshot'],
    });
  });

  it('fails on missing evidence and impossible statuses', () => {
    expect(failing({ evidence: withEntry('02', { evidence: ['does/not/exist.ts'] }) })).toEqual({
      missingEvidence: ['02'],
    });
    expect(failing({ evidence: withEntry('17', { status: 'implemented' }) })).toEqual({
      missingEvidence: ['17'],
    });
    expect(failing({ evidence: withEntry('23', { status: 'external-gated' }) })).toEqual({
      invalidStatuses: ['23'],
    });
    expect(failing({ evidence: withEntry('02', { status: 'done' }) })).toEqual({
      invalidStatuses: ['02'],
    });
  });
});
