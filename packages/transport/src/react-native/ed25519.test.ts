import { generateKeyPairSync, sign } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyEd25519 } from './ed25519';

describe('mobile Ed25519 verification', () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  // The raw key is the last 32 bytes of the SPKI encoding.
  const raw = new Uint8Array(publicKey.export({ type: 'spki', format: 'der' }).subarray(-32));
  const data = new TextEncoder().encode('signed manifest');
  const signature = new Uint8Array(sign(null, data, privateKey));

  it('accepts a signature made by Node', () => {
    expect(verifyEd25519(raw, signature, data)).toBe(true);
  });

  it('refuses tampered data, signatures and keys', () => {
    const flipped = signature.slice();
    flipped[0]! ^= 1;
    expect(verifyEd25519(raw, flipped, data)).toBe(false);
    expect(verifyEd25519(raw, signature, new TextEncoder().encode('other'))).toBe(false);
    expect(verifyEd25519(raw.slice(1), signature, data)).toBe(false);
  });
});
