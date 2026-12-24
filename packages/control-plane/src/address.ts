/** Client addresses, as the unit that authentication limits are counted against. */

export function isLoopbackAddress(address: string): boolean {
  return address === '::1' || /^(::ffff:)?127\.\d+\.\d+\.\d+$/i.test(address);
}

/** One spelling per host, so each address has its own limit. */
export function hostAddress(address: string): string {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return mapped[1]!;
  if (!address.includes(':') || address === '::1') return address;
  return ipv6Groups(address).join(':');
}

function ipv6Groups(address: string): string[] {
  const [head = '', tail] = address.split('%')[0]!.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const gap = tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length);
  return [...left, ...Array<string>(gap).fill('0'), ...right].map((group) =>
    (Number.parseInt(group || '0', 16) || 0).toString(16),
  );
}

/**
 * One IPv6 /64 is one subscriber, or one LAN: its 2^64 addresses also share a second,
 * much higher limit, so rotating through them does not help.
 */
export function rateAddress(address: string): string {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return mapped[1]!;
  if (!address.includes(':') || address === '::1') return address;
  return `${ipv6Groups(address).slice(0, 4).join(':')}::/64`;
}
