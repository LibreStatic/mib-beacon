import { ed25519 } from '@noble/curves/ed25519.js';

/**
 * Pure-JS Ed25519 verification: react-native-quick-crypto 0.7 has none and Hermes has
 * no WebCrypto. Strict RFC 8032 decoding, matching Node's verifier.
 */
export function verifyEd25519(
  publicKey: Uint8Array,
  signature: Uint8Array,
  data: Uint8Array,
): boolean {
  try {
    return ed25519.verify(signature, data, publicKey, { zip215: false });
  } catch {
    // Malformed keys or signatures are simply not valid.
    return false;
  }
}
