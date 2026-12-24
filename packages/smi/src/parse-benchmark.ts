export const PARSER_RESPONSIVENESS_THRESHOLDS = {
  maxMainThreadBlockMs: 100,
  p95MainThreadBlockMs: 50,
  largeModuleHeartbeatGapMs: 200,
  cancellationAcknowledgementMs: 250,
} as const;

export const LARGE_MIB_TARGET_BYTES = 5 * 1024 * 1024;

export type ParserBenchmarkInputKind =
  | 'representative-small'
  | 'representative-medium'
  | 'large-valid-5mib'
  | 'malformed'
  | 'adversarial'
  | 'import-heavy-corpus';

export interface ParserBenchmarkInput {
  id: string;
  kind: ParserBenchmarkInputKind;
  name: string;
  content: string;
  corpus?: string;
}

export interface CorpusBenchmarkSource {
  corpus: string;
  path: string;
  content: string;
}

export interface HeartbeatSummary {
  gapsMs: number[];
  maxGapMs: number | null;
  p95GapMs: number | null;
}

export type ThresholdStatus = 'passed' | 'failed' | 'not-measured';

export interface ResponsivenessCheck {
  name: string;
  status: ThresholdStatus;
  measuredMs: number | null;
  thresholdMs: number;
}

export interface ResponsivenessAssessment {
  passed: boolean;
  checks: ResponsivenessCheck[];
}

/** Calculate a linearly interpolated percentile without mutating the samples. */
export function calculatePercentile(samples: readonly number[], percentile: number): number | null {
  if (!Number.isFinite(percentile) || percentile < 0 || percentile > 100) {
    throw new RangeError('percentile must be a finite number between 0 and 100');
  }
  if (samples.some((sample) => !Number.isFinite(sample))) {
    throw new RangeError('percentile samples must all be finite numbers');
  }
  if (samples.length === 0) return null;

  const sorted = [...samples].sort((left, right) => left - right);
  const position = (percentile / 100) * (sorted.length - 1);
  const lowerIndex = Math.floor(position);
  const upperIndex = Math.ceil(position);
  const lower = sorted[lowerIndex]!;
  const upper = sorted[upperIndex]!;
  return lower + (upper - lower) * (position - lowerIndex);
}

/** Turn monotonic heartbeat timestamps into elapsed gaps. The first timestamp is the baseline. */
export function calculateHeartbeatGaps(timestamps: readonly number[]): number[] {
  if (timestamps.some((timestamp) => !Number.isFinite(timestamp))) {
    throw new RangeError('heartbeat timestamps must all be finite numbers');
  }
  const gaps: number[] = [];
  for (let index = 1; index < timestamps.length; index += 1) {
    const previous = timestamps[index - 1]!;
    const current = timestamps[index]!;
    const gap = current - previous;
    if (gap < 0) throw new RangeError('heartbeat timestamps must be monotonic');
    gaps.push(gap);
  }
  return gaps;
}

export function summarizeHeartbeat(timestamps: readonly number[]): HeartbeatSummary {
  const gapsMs = calculateHeartbeatGaps(timestamps);
  return {
    gapsMs,
    maxGapMs: gapsMs.length === 0 ? null : Math.max(...gapsMs),
    p95GapMs: calculatePercentile(gapsMs, 95),
  };
}

/** Return null when a direct parser has no cancellation acknowledgement point. */
export function calculateCancellationLatency(
  requestedAtMs: number,
  acknowledgedAtMs: number | null,
): number | null {
  if (!Number.isFinite(requestedAtMs)) {
    throw new RangeError('cancellation request time must be finite');
  }
  if (acknowledgedAtMs === null) return null;
  if (!Number.isFinite(acknowledgedAtMs) || acknowledgedAtMs < requestedAtMs) {
    throw new RangeError('cancellation acknowledgement must follow the request');
  }
  return acknowledgedAtMs - requestedAtMs;
}

export function assessResponsiveness(metrics: {
  maxMainThreadBlockMs: number | null;
  p95MainThreadBlockMs: number | null;
  largeModuleHeartbeatGapMs: number | null;
  cancellationAcknowledgementMs: number | null;
}): ResponsivenessAssessment {
  const checks = [
    createCheck(
      'max-main-thread-block',
      metrics.maxMainThreadBlockMs,
      PARSER_RESPONSIVENESS_THRESHOLDS.maxMainThreadBlockMs,
    ),
    createCheck(
      'p95-main-thread-block',
      metrics.p95MainThreadBlockMs,
      PARSER_RESPONSIVENESS_THRESHOLDS.p95MainThreadBlockMs,
    ),
    createCheck(
      'large-module-heartbeat-gap',
      metrics.largeModuleHeartbeatGapMs,
      PARSER_RESPONSIVENESS_THRESHOLDS.largeModuleHeartbeatGapMs,
    ),
    createCheck(
      'cancellation-acknowledgement',
      metrics.cancellationAcknowledgementMs,
      PARSER_RESPONSIVENESS_THRESHOLDS.cancellationAcknowledgementMs,
    ),
  ];
  return {
    passed: checks.every(({ status }) => status === 'passed'),
    checks,
  };
}

export function createParserBenchmarkInputs(
  corpusSources: readonly CorpusBenchmarkSource[] = [],
  importHeavyLimit = 3,
): ParserBenchmarkInput[] {
  const builtInInputs: ParserBenchmarkInput[] = [
    {
      id: 'small-valid',
      kind: 'representative-small',
      name: 'small-valid.mib',
      content: `SMALL-RESPONSIVENESS-MIB DEFINITIONS ::= BEGIN
smallRoot OBJECT IDENTIFIER ::= { iso 424242 }
END
`,
    },
    {
      id: 'medium-valid',
      kind: 'representative-medium',
      name: 'medium-valid.mib',
      content: createMediumMib(),
    },
    {
      id: 'large-valid-5mib',
      kind: 'large-valid-5mib',
      name: 'large-valid-5mib.mib',
      content: createLargeValidMib(),
    },
    {
      id: 'malformed-truncated',
      kind: 'malformed',
      name: 'malformed-truncated.mib',
      content: `TRUNCATED-RESPONSIVENESS-MIB DEFINITIONS ::= BEGIN
truncatedRoot OBJECT IDENTIFIER ::= { iso 424243 }
`,
    },
    {
      id: 'adversarial-missing-import',
      kind: 'adversarial',
      name: 'adversarial-missing-import.mib',
      content: `MISSING-RESPONSIVENESS-MIB DEFINITIONS ::= BEGIN
IMPORTS MissingSymbol FROM ABSENT-RESPONSIVENESS-MIB;
missingRoot OBJECT IDENTIFIER ::= { MissingSymbol 1 }
END
`,
    },
    {
      id: 'adversarial-unresolved-oid',
      kind: 'adversarial',
      name: 'adversarial-unresolved-oid.mib',
      content: `UNRESOLVED-RESPONSIVENESS-MIB DEFINITIONS ::= BEGIN
goodRoot OBJECT IDENTIFIER ::= { iso 424244 }
orphanRoot OBJECT IDENTIFIER ::= { absentParent 1 }
END
`,
    },
  ];
  const corpusInputs = [...corpusSources]
    .filter((source) => /(?:PIB-)?DEFINITIONS\s*::=\s*BEGIN/i.test(source.content))
    .sort(
      (left, right) =>
        countImports(right.content) - countImports(left.content) ||
        left.corpus.localeCompare(right.corpus) ||
        left.path.localeCompare(right.path),
    )
    .slice(0, Math.max(0, Math.floor(importHeavyLimit)))
    .map((source, index) => ({
      id: `import-heavy-corpus-${index + 1}`,
      kind: 'import-heavy-corpus' as const,
      name: source.path,
      content: source.content,
      corpus: source.corpus,
    }));
  return [...builtInInputs, ...corpusInputs];
}

export function createLargeValidMib(targetBytes = LARGE_MIB_TARGET_BYTES): string {
  if (!Number.isInteger(targetBytes) || targetBytes < 256) {
    throw new RangeError('targetBytes must be an integer of at least 256 bytes');
  }
  const header = `LARGE-RESPONSIVENESS-MIB DEFINITIONS ::= BEGIN
largeRoot OBJECT IDENTIFIER ::= { iso 424245 }
`;
  const footer = 'END\n';
  const fillerLine = '-- deterministic parser responsiveness padding 0123456789abcdef\n';
  const fillerBytes = Math.max(0, targetBytes - header.length - footer.length);
  return `${header}${fillerLine.repeat(Math.ceil(fillerBytes / fillerLine.length)).slice(0, fillerBytes)}${footer}`;
}

function createMediumMib(): string {
  const declarations = Array.from(
    { length: 64 },
    (_, index) =>
      `mediumValue${index + 1} OBJECT-TYPE\n  SYNTAX INTEGER\n  MAX-ACCESS read-only\n  STATUS current\n  DESCRIPTION "deterministic medium fixture ${index + 1}"\n  ::= { mediumRoot ${index + 1} }`,
  ).join('\n');
  return `MEDIUM-RESPONSIVENESS-MIB DEFINITIONS ::= BEGIN
mediumRoot OBJECT IDENTIFIER ::= { iso 424246 }
${declarations}
END
`;
}

function countImports(content: string): number {
  return [...content.matchAll(/\bFROM\s+[A-Za-z][A-Za-z0-9-]*/gi)].length;
}

function createCheck(
  name: string,
  measuredMs: number | null,
  thresholdMs: number,
): ResponsivenessCheck {
  return {
    name,
    status: measuredMs === null ? 'not-measured' : measuredMs <= thresholdMs ? 'passed' : 'failed',
    measuredMs,
    thresholdMs,
  };
}
