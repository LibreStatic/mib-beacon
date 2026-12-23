import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { englishSource } from './settings-source.testkit';

const source = englishSource(
  readFileSync(new URL('./components/ResolverHealthDashboard.tsx', import.meta.url), 'utf8'),
);

describe('ResolverHealthDashboard contracts', () => {
  it('keeps the prerequisite and consent gates actionable', () => {
    expect(source).toContain('No resolver source is configured yet');
    expect(source).toContain('onConfigureSources');
    expect(source).toContain('externalConsentRemembered');
    expect(source).toContain('onOpenPrivacy');
  });

  it('exposes manual, cancellation, history, and schedule operations', () => {
    for (const method of [
      'health.check',
      'health.cancel',
      'health.history',
      'health.updateSchedule',
    ]) {
      expect(source).toContain(method);
    }
    expect(source).toContain('Scheduled checks');
    expect(source).toContain('nestedScrollEnabled');
    expect(source).toContain('loadRevision');
  });
});
