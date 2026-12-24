import { describe, expect, it } from 'vitest';
import { parseResumeSetting, resumeTenants, type ResumeSetting } from './resume-tenants';

async function resume(setting: ResumeSetting, tenantIds: string[], maxActiveWorkers = 20) {
  const steps: string[] = [];
  const warnings: string[] = [];
  await resumeTenants({
    setting,
    tenantIds,
    maxActiveWorkers,
    start: async (id) => {
      if (id === 'broken') throw new Error('no worker');
      steps.push(`start ${id}`);
    },
    open: async (id) => steps.push(`open ${id}`),
    warn: (message) => warnings.push(message),
  });
  return { steps, warnings };
}

describe('resuming tenants with the server', () => {
  it('reads the setting', () => {
    expect(parseResumeSetting(undefined)).toBe('all');
    expect(parseResumeSetting('')).toBe('all');
    expect(parseResumeSetting('all')).toBe('all');
    expect(parseResumeSetting('none')).toBe('none');
    expect(parseResumeSetting(' a, b,')).toEqual(['a', 'b']);
  });

  it('starts every tenant and opens its engine, past one that fails', async () => {
    const { steps, warnings } = await resume('all', ['a', 'broken', 'b']);
    expect(steps).toEqual(['start a', 'open a', 'start b', 'open b']);
    expect(warnings).toEqual([expect.stringContaining('broken')]);
  });

  it('starts only the listed tenants that are enabled, or none', async () => {
    expect((await resume(['b', 'disabled'], ['a', 'b'])).steps).toEqual(['start b', 'open b']);
    expect((await resume('none', ['a'])).steps).toEqual([]);
  });

  it('starts none, with a warning, when the tenants do not fit', async () => {
    const { steps, warnings } = await resume('all', ['a', 'b', 'c'], 2);
    expect(steps).toEqual([]);
    expect(warnings[0]).toContain('MIB_BEACON_PREWARM_TENANTS');
  });
});
