export type PollMode = 'raw' | 'delta' | 'rate-per-sec';

export function counterDelta(previous: string | number, current: string | number, bits: 32 | 64): bigint {
  const before = BigInt(previous);
  const after = BigInt(current);
  if (after >= before) return after - before;
  return (1n << BigInt(bits)) - before + after;
}

/**
 * How a sampled SNMP type behaves when its value decreases: counters wrap at
 * their declared width, everything else (Gauge32, Integer32, ...) simply moved
 * down. `fallbackBits` applies when the sample carries no type information.
 */
export function counterWidth(typeName: string | undefined, fallbackBits: 32 | 64): 32 | 64 | null {
  if (!typeName) return fallbackBits;
  if (/^counter(32)?$/i.test(typeName)) return 32;
  if (/^counter64$/i.test(typeName)) return 64;
  return null;
}

export function derivePollValue(
  mode: PollMode,
  raw: string | number,
  previous: { raw: string | number; at: number } | undefined,
  at: number,
  bits: 32 | 64,
  typeName?: string,
): number | null {
  if (mode === 'raw') {
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  }
  if (!previous || at <= previous.at) return null;
  const width = counterWidth(typeName, bits);
  let change: bigint;
  if (width === null) {
    change = BigInt(raw) - BigInt(previous.raw);
  } else {
    change = counterDelta(previous.raw, raw, width);
    // A wrap that covers more than half of the counter range within one interval
    // is not plausible: the counter restarted, so the sample has no usable delta.
    if (BigInt(raw) < BigInt(previous.raw) && change > 1n << BigInt(width - 1)) return null;
  }
  const delta = Number(change);
  return mode === 'delta' ? delta : delta / ((at - previous.at) / 1_000);
}

export function interfaceUtilization(octetsPerSecond: number, speedBitsPerSecond: number): number | null {
  if (!Number.isFinite(speedBitsPerSecond) || speedBitsPerSecond <= 0) return null;
  return (octetsPerSecond * 8 * 100) / speedBitsPerSecond;
}

export function summarizeSamples(values: number[]): { min: number; max: number; avg: number } | null {
  const finite = values.filter(Number.isFinite);
  if (finite.length === 0) return null;
  return {
    min: Math.min(...finite),
    max: Math.max(...finite),
    avg: finite.reduce((sum, value) => sum + value, 0) / finite.length,
  };
}
