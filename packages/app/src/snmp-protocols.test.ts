import { describe, expect, it } from 'vitest';
import { AUTH_PROTOCOLS, PRIV_PROTOCOLS } from './snmp-protocols';

describe('shared SNMPv3 protocol lists', () => {
  it('offers every protocol the engine supports', () => {
    expect(AUTH_PROTOCOLS).toEqual(expect.arrayContaining(['sha224', 'sha384', 'sha512']));
    expect(PRIV_PROTOCOLS.length).toBeGreaterThan(1);
  });
});
