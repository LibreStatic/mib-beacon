import { describe, expect, it } from 'vitest';
import {
  assessResponsiveness,
  calculateCancellationLatency,
  calculateHeartbeatGaps,
  calculatePercentile,
  createLargeValidMib,
  createParserBenchmarkInputs,
  LARGE_MIB_TARGET_BYTES,
  summarizeHeartbeat,
} from './parse-benchmark';

describe('parser responsiveness benchmark calculations', () => {
  it('calculates interpolated percentiles without changing the input order', () => {
    const samples = [40, 10, 30, 20];

    expect(calculatePercentile(samples, 0)).toBe(10);
    expect(calculatePercentile(samples, 50)).toBe(25);
    expect(calculatePercentile(samples, 95)).toBe(38.5);
    expect(samples).toEqual([40, 10, 30, 20]);
    expect(calculatePercentile([], 95)).toBeNull();
  });

  it('calculates heartbeat gaps from a monotonic fake clock', () => {
    let now = 10_000;
    const timestamps = [now];
    const advance = (milliseconds: number) => {
      now += milliseconds;
      timestamps.push(now);
    };

    advance(16);
    advance(16);
    advance(240);

    expect(calculateHeartbeatGaps(timestamps)).toEqual([16, 16, 240]);
    expect(summarizeHeartbeat(timestamps)).toMatchObject({
      gapsMs: [16, 16, 240],
      maxGapMs: 240,
    });
    expect(summarizeHeartbeat(timestamps).p95GapMs).toBeCloseTo(217.6, 10);
  });

  it('rejects invalid percentile and backwards heartbeat input', () => {
    expect(() => calculatePercentile([1, 2], 101)).toThrow(RangeError);
    expect(() => calculatePercentile([1, Number.NaN], 50)).toThrow(RangeError);
    expect(() => calculateHeartbeatGaps([10, 9])).toThrow(/monotonic/);
  });

  it('calculates cancellation acknowledgement latency from a fake clock', () => {
    const requestAt = 2_000;
    const acknowledgedAt = requestAt + 187;

    expect(calculateCancellationLatency(requestAt, acknowledgedAt)).toBe(187);
    expect(calculateCancellationLatency(requestAt, null)).toBeNull();
    expect(() => calculateCancellationLatency(100, 99)).toThrow(/follow/);
  });

  it('assesses thresholds and keeps missing measurements explicit', () => {
    const passing = assessResponsiveness({
      maxMainThreadBlockMs: 99,
      p95MainThreadBlockMs: 49,
      largeModuleHeartbeatGapMs: 200,
      cancellationAcknowledgementMs: 250,
    });
    const incomplete = assessResponsiveness({
      maxMainThreadBlockMs: null,
      p95MainThreadBlockMs: 49,
      largeModuleHeartbeatGapMs: 200,
      cancellationAcknowledgementMs: 250,
    });

    expect(passing.passed).toBe(true);
    expect(incomplete.passed).toBe(false);
    expect(incomplete.checks[0]).toMatchObject({ status: 'not-measured', measuredMs: null });
  });

  it('creates deterministic locked inputs, including an exact 5 MiB valid module', () => {
    const inputs = createParserBenchmarkInputs([
      {
        corpus: 'test-corpus',
        path: 'less-imports.mib',
        content: 'LESS DEFINITIONS ::= BEGIN\nIMPORTS One FROM FIRST;\nEND',
      },
      {
        corpus: 'test-corpus',
        path: 'more-imports.mib',
        content:
          'MORE DEFINITIONS ::= BEGIN\nIMPORTS One, Two FROM FIRST;\nIMPORTS Three FROM SECOND;\nEND',
      },
    ]);

    expect(inputs.map(({ id }) => id)).toEqual([
      'small-valid',
      'medium-valid',
      'large-valid-5mib',
      'malformed-truncated',
      'adversarial-missing-import',
      'adversarial-unresolved-oid',
      'import-heavy-corpus-1',
      'import-heavy-corpus-2',
    ]);
    expect(inputs[2]?.content.length).toBe(LARGE_MIB_TARGET_BYTES);
    expect(createLargeValidMib()).toBe(inputs[2]?.content);
    expect(inputs[6]?.name).toBe('more-imports.mib');
  });
});
