// Validated on-device (spike S3). Compiled by Metro in apps/mobile.
// SDK 54 moved the string-path API to the /legacy entry (the new File/Directory
// API lands with the MIB cache work in plan 03).
import * as FileSystem from 'expo-file-system/legacy';
import { File } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import QuickCrypto from 'react-native-quick-crypto';
import { fetch as expoFetch } from 'expo/fetch';
import type { CryptoProvider, FileStore, HttpClient } from '../types';
import { createFetchHttpClient } from '../fetch-http';
import { createRnSecretStore } from './secure-store';
import { verifyEd25519 } from './ed25519';

export const rnCrypto: CryptoProvider = {
  verifyEd25519,
  randomBytes: (n) => new Uint8Array(QuickCrypto.randomBytes(n)),
  availableCiphers: () => {
    const c = QuickCrypto as unknown as { getCiphers?: () => string[] };
    return c.getCiphers ? c.getCiphers() : [];
  },
  hasCipher(name) {
    return this.availableCiphers().includes(name);
  },
  sha256: (data) =>
    new Uint8Array(// slice() copies into a buffer that holds exactly these bytes.
    QuickCrypto.createHash('sha256').update(data.slice().buffer as ArrayBuffer).digest()),
};

export function createRnFileStore(): FileStore {
  const base = FileSystem.documentDirectory ?? '';
  const join = (...segments: string[]) => segments.join('/').replace(/\/+/g, '/');
  return {
    async readText(p) {
      return FileSystem.readAsStringAsync(p);
    },
    async writeText(p, content) {
      await FileSystem.writeAsStringAsync(p, content);
    },
    async appendText(p, content) {
      const file = new File(p);
      if (!file.exists) file.create({ intermediates: true });
      const handle = file.open();
      try {
        handle.offset = handle.size ?? 0;
        handle.writeBytes(new TextEncoder().encode(content));
      } finally {
        handle.close();
      }
    },
    async readBytes(p) {
      const b64 = await FileSystem.readAsStringAsync(p, {
        encoding: FileSystem.EncodingType.Base64,
      });
      return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    },
    async writeBytes(p, data) {
      const b64 = btoa(String.fromCharCode(...data));
      await FileSystem.writeAsStringAsync(p, b64, { encoding: FileSystem.EncodingType.Base64 });
    },
    async exists(p) {
      return (await FileSystem.getInfoAsync(p)).exists;
    },
    async remove(p) {
      await FileSystem.deleteAsync(p, { idempotent: true });
    },
    async ensureDir(p) {
      await FileSystem.makeDirectoryAsync(p, { intermediates: true });
    },
    dataDir() {
      return base;
    },
    join,
  };
}

/** expo-secure-store encrypts at rest via the OS keystore. */
export const rnSecretStore = createRnSecretStore(SecureStore);

const plainClient = createFetchHttpClient();
const guardedClient = createFetchHttpClient({ fetch: expoFetch as unknown as typeof fetch });

/**
 * React Native's built-in fetch ignores `redirect: 'manual'`, so requests that
 * carry caller headers or a URL policy go through expo/fetch, which returns the
 * redirect response and lets the capped client decide what each hop receives.
 */
export const rnHttpClient: HttpClient = {
  fetch: (req) => (req.headers || req.checkUrl ? guardedClient : plainClient).fetch(req),
};
