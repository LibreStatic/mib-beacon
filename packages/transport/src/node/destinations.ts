/**
 * Which addresses an appliance may open connections to for its users: resolver sources,
 * MIB imports, FTP, SSH, and SMTP. Loopback, link-local, and cloud metadata addresses are
 * always refused; private networks can be restricted by an appliance administrator. The
 * address that was checked is the one that is connected to, so DNS cannot change between.
 */
import { lookup as dnsLookup } from 'node:dns/promises';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { networkInterfaces } from 'node:os';
import type { DestinationPolicy } from '../types';

export class DestinationRefusedError extends Error {
  readonly code = 'EDESTINATION';
  constructor(host: string, reason: string) {
    super(`${host} is not an allowed destination on this appliance: ${reason}`);
    this.name = 'DestinationRefusedError';
  }
}

type Family = 'ipv4' | 'ipv6';
type Network = readonly [address: string, prefix: number];

const blockList = (ipv4: readonly Network[], ipv6: readonly Network[]) => {
  const list = new BlockList();
  for (const [address, prefix] of ipv4) list.addSubnet(address, prefix, 'ipv4');
  for (const [address, prefix] of ipv6) list.addSubnet(address, prefix, 'ipv6');
  return list;
};

/** This host, its link, multicast, and the metadata services of cloud providers. */
const refused = blockList(
  [
    ['0.0.0.0', 8],
    ['127.0.0.0', 8],
    ['169.254.0.0', 16],
    ['224.0.0.0', 3],
    ['100.100.100.200', 32],
    ['168.63.129.16', 32],
    ['192.0.0.192', 32],
  ],
  [
    ['::', 127],
    ['fe80::', 10],
    ['ff00::', 8],
    ['fd00:ec2::254', 128],
    ['fd20:ce::254', 128],
  ],
);
const privateNetworks = blockList(
  [
    ['10.0.0.0', 8],
    ['100.64.0.0', 10],
    ['172.16.0.0', 12],
    ['192.0.0.0', 24],
    ['192.168.0.0', 16],
    ['198.18.0.0', 15],
  ],
  [
    ['fc00::', 7],
    ['fec0::', 10],
  ],
);

function groupsOf(address: string): number[] {
  let text = address.split('%')[0]!.toLowerCase();
  const dotted = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(text);
  if (dotted) {
    const [a, b, c, d] = dotted.slice(1).map(Number) as [number, number, number, number];
    text = `${text.slice(0, dotted.index)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head = '', tail] = text.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const gap = tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length);
  return [...left, ...Array<string>(gap).fill('0'), ...right].map((group) =>
    Number.parseInt(group || '0', 16),
  );
}

/** The IPv4 address that an IPv6 form stands for (mapped, compatible, NAT64, 6to4). */
function embeddedIpv4(address: string): string | null {
  const g = groupsOf(address);
  const zero = (from: number, to: number) => g.slice(from, to).every((group) => group === 0);
  const dotted = (high: number, low: number) =>
    [high >> 8, high & 255, low >> 8, low & 255].join('.');
  if (zero(0, 5) && g[5] === 0xffff) return dotted(g[6]!, g[7]!);
  if (zero(0, 4) && g[4] === 0xffff && g[5] === 0) return dotted(g[6]!, g[7]!);
  if (zero(0, 6) && g[6] !== 0) return dotted(g[6]!, g[7]!);
  if (g[0] === 0x64 && g[1] === 0xff9b) return dotted(g[6]!, g[7]!);
  if (g[0] === 0x2002) return dotted(g[1]!, g[2]!);
  return null;
}

/** An address or CIDR block of the allow-list, or null when it is neither. */
export function parseNetwork(
  value: string,
): { address: string; prefix: number; family: Family } | null {
  const [address = '', suffix, extra] = value.trim().split('/');
  const version = isIP(address);
  if (!version || extra !== undefined || address.includes('%')) return null;
  const bits = version === 4 ? 32 : 128;
  if (suffix !== undefined && !/^\d{1,3}$/.test(suffix)) return null;
  const prefix = suffix === undefined ? bits : Number(suffix);
  return prefix <= bits ? { address, prefix, family: version === 4 ? 'ipv4' : 'ipv6' } : null;
}

export interface DestinationGuardOptions {
  lookup?: (host: string) => Promise<string[]>;
  /** The host's own addresses, which lead back to it like loopback does. */
  ownAddresses?: () => string[];
}

export interface DestinationGuard {
  setPolicy(policy: DestinationPolicy): void;
  /** Every address of a host, all of them allowed; IPv4 first. */
  resolve(host: string, options?: { publicOnly?: boolean }): Promise<string[]>;
  /** For `net`, `tls`, and `http`: connects only to what `resolve` accepts. */
  lookupFor(options?: { publicOnly?: boolean }): LookupFunction;
}

const interfaceAddresses = () =>
  Object.values(networkInterfaces()).flatMap((list) => (list ?? []).map((item) => item.address));

export function createDestinationGuard(options: DestinationGuardOptions = {}): DestinationGuard {
  const lookup =
    options.lookup ??
    (async (host: string) =>
      (await dnsLookup(host, { all: true, verbatim: true })).map((entry) => entry.address));
  const ownAddresses = options.ownAddresses ?? interfaceAddresses;
  let restricted = false;
  let allowed = new BlockList();

  const reasonAgainst = (address: string, publicOnly: boolean): string | null => {
    const version = isIP(address);
    if (!version) return 'it does not resolve to an IP address';
    const inner = version === 6 ? embeddedIpv4(address) : null;
    const target = inner ?? address.split('%')[0]!;
    const family: Family = isIP(target) === 4 ? 'ipv4' : 'ipv6';
    if (refused.check(target, family) || ownAddresses().some((own) => sameAddress(own, target)))
      return 'loopback, link-local, and metadata addresses are refused';
    if (!privateNetworks.check(target, family)) return null;
    if (publicOnly) return 'this source may only use public addresses';
    if (restricted && !allowed.check(target, family))
      return 'the appliance does not allow this private network';
    return null;
  };

  const resolve: DestinationGuard['resolve'] = async (host, { publicOnly = false } = {}) => {
    const name = host.replace(/^\[|\]$/g, '');
    const addresses = isIP(name) ? [name] : await lookup(name);
    if (!addresses.length) throw new DestinationRefusedError(name, 'it has no address');
    for (const address of addresses) {
      const reason = reasonAgainst(address, publicOnly);
      if (reason) throw new DestinationRefusedError(name, reason);
    }
    return [...addresses].sort((left, right) => isIP(left) - isIP(right));
  };

  return {
    resolve,
    setPolicy(policy) {
      const next = new BlockList();
      for (const value of policy.allowed) {
        const network = parseNetwork(value);
        if (network) next.addSubnet(network.address, network.prefix, network.family);
      }
      allowed = next;
      restricted = policy.privateNetworks === 'restrict';
    },
    lookupFor: (restriction) => (host, lookupOptions, callback) => {
      const done = callback as (
        error: Error | null,
        address?: string | { address: string; family: number }[],
        family?: number,
      ) => void;
      resolve(host, restriction).then(
        (addresses) => {
          const entries = addresses.map((address) => ({ address, family: isIP(address) }));
          if (lookupOptions.all) done(null, entries);
          else done(null, entries[0]!.address, entries[0]!.family);
        },
        (error: Error) => done(error),
      );
    },
  };
}

function sameAddress(left: string, right: string): boolean {
  if (isIP(left) !== isIP(right)) return false;
  if (isIP(left) === 4) return left === right;
  const a = groupsOf(left);
  return groupsOf(right).every((group, index) => group === a[index]);
}
