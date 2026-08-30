import { describe, expect, it } from 'vitest';
import { automationRunStatusLabel, automationRunStatusTone } from './run-status';

describe('automation run status', () => {
  it('keeps uncertain distinct from failed', () => {
    expect(automationRunStatusLabel('uncertain')).toBe('Outcome unknown');
    expect(automationRunStatusTone('uncertain')).toBe('warning');
    expect(automationRunStatusTone('failed')).toBe('error');
  });
});
