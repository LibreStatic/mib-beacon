import { describe, expect, it } from 'vitest';
import type { PollSample } from '@mibbeacon/core/client';
import { formatAxisTime, sampleAt, sampleGaps, sampleSegments, seriesQuantity } from './tool-chart';

const sample = (sampledAt: number, value: number | null = 1): PollSample => ({
  id: sampledAt,
  seriesId: 's',
  sampledAt,
  rawValue: String(value),
  value,
});

describe('chart data gaps', () => {
  const samples = [sample(0), sample(1_000), sample(15_000), sample(16_000)];

  it('splits the line where polls are missing instead of joining across them', () => {
    expect(sampleSegments(samples, 1_000).map((segment) => segment.length)).toEqual([2, 2]);
    expect(sampleSegments([sample(0), sample(1_000, null), sample(2_000)], 1_000)).toHaveLength(2);
    expect(sampleGaps(samples, 1_000)).toEqual([{ from: 1_000, to: 15_000 }]);
  });

  it('marks an outage that is still going on', () => {
    expect(sampleGaps([sample(0)], 1_000, 30_000)).toEqual([{ from: 0, to: 30_000 }]);
  });

  it('reads each series at the cursor time, and nothing inside a gap', () => {
    expect(sampleAt(samples, 15_200, 1_000)?.sampledAt).toBe(15_000);
    expect(sampleAt(samples, 8_000, 1_000)).toBeUndefined();
  });

  it('derives units from the OID and dates from long spans', () => {
    expect(seriesQuantity('1.3.6.1.2.1.31.1.1.1.6.2')).toBe('bytes');
    expect(seriesQuantity('1.3.6.1.2.1.2.2.1.14.2')).toBe('errors');
    expect(seriesQuantity('1.3.6.1.2.1.1.3.0')).toBe('value');
    const noon = new Date(2026, 0, 2, 12, 0).getTime();
    expect(formatAxisTime(noon, 3_600_000)).toBe('12:00');
    expect(formatAxisTime(noon, 2 * 86_400_000)).toBe('01-02 12:00');
  });
});
