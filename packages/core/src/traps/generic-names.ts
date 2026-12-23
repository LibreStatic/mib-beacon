/**
 * Names of the generic traps of RFC 1157 as SNMPv2 encodes them (RFC 3584). linkDown and linkUp
 * are defined in IF-MIB and egpNeighborLoss in RFC1215, which are often not loaded, so a receiver
 * would otherwise show the most common traps as bare numbers. A loaded definition takes precedence.
 */
const GENERIC_TRAP_NAMES: Readonly<Record<string, string>> = {
  '1.3.6.1.6.3.1.1.5.1': 'coldStart',
  '1.3.6.1.6.3.1.1.5.2': 'warmStart',
  '1.3.6.1.6.3.1.1.5.3': 'linkDown',
  '1.3.6.1.6.3.1.1.5.4': 'linkUp',
  '1.3.6.1.6.3.1.1.5.5': 'authenticationFailure',
  '1.3.6.1.6.3.1.1.5.6': 'egpNeighborLoss',
};

export function genericTrapName(trapOid: string): string | undefined {
  return GENERIC_TRAP_NAMES[trapOid];
}
