import { describe, expect, it } from 'vitest';
import { genericTrapName } from './generic-names';

describe('generic trap names', () => {
  it('names the six generic traps without any MIB', () => {
    expect([1, 2, 3, 4, 5, 6].map((n) => genericTrapName(`1.3.6.1.6.3.1.1.5.${n}`))).toEqual([
      'coldStart',
      'warmStart',
      'linkDown',
      'linkUp',
      'authenticationFailure',
      'egpNeighborLoss',
    ]);
  });

  it('leaves every other OID unnamed', () => {
    expect(genericTrapName('1.3.6.1.6.3.1.1.5.7')).toBeUndefined();
    expect(genericTrapName('1.3.6.1.4.1.9.0.1')).toBeUndefined();
  });
});
