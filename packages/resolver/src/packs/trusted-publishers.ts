/**
 * Public keys shipped by the application are the trust root for signed pack
 * manifests. This list is intentionally empty until a release adds audited
 * publisher keys; callers may provide a release-owned registry to the
 * verifier, but runtime content cannot extend this list.
 */

export type TrustedKeyData = string | Uint8Array | ArrayBuffer;

export interface TrustedPublisherKey {
  readonly keyId: string;
  readonly publicKey: TrustedKeyData;
  readonly fingerprint?: string;
  readonly allowedOrigins?: readonly string[];
  readonly revoked?: boolean;
}

export interface TrustedPublisher {
  readonly publisher: string;
  readonly keys: readonly TrustedPublisherKey[];
  readonly allowedOrigins?: readonly string[];
  readonly manifestUrls?: readonly string[];
  readonly revoked?: boolean;
}

/** A flat entry is convenient for small release-owned registries and fixtures. */
export interface FlatTrustedPublisherKey extends TrustedPublisherKey {
  readonly publisher: string;
}

export type TrustedPublisherRegistry =
  | readonly (TrustedPublisher | FlatTrustedPublisherKey)[]
  | Readonly<
      Record<string, TrustedPublisher | Readonly<Record<string, TrustedPublisherKey>>>
    >;

export interface TrustedPublisherKeyMatch {
  readonly publisher: string;
  readonly key: TrustedPublisherKey;
  readonly publisherRevoked: boolean;
  readonly allowedOrigins?: readonly string[];
  readonly manifestUrls?: readonly string[];
}

/**
 * Release-owned trust roots. Adding or revoking an entry is deliberately a
 * source change and therefore requires a signed application release.
 */
export const TRUSTED_PUBLISHERS: readonly TrustedPublisher[] = Object.freeze([]);

export const DEFAULT_TRUSTED_PUBLISHERS = TRUSTED_PUBLISHERS;

export function findTrustedPublisherKey(
  registry: TrustedPublisherRegistry,
  publisher: string,
  keyId: string,
): TrustedPublisherKeyMatch | undefined {
  for (const entry of registryEntries(registry)) {
    if (entry.publisher !== publisher) continue;
    if (entry.kind === 'flat') {
      if (entry.key.keyId !== keyId) continue;
      return {
        publisher,
        key: entry.key,
        publisherRevoked: Boolean(entry.key.revoked),
        ...(entry.key.allowedOrigins ? { allowedOrigins: entry.key.allowedOrigins } : {}),
      };
    }

    const key = entry.publisherEntry.keys.find((candidate) => candidate.keyId === keyId);
    if (!key) continue;
    return {
      publisher,
      key,
      publisherRevoked: Boolean(entry.publisherEntry.revoked),
      ...(key.allowedOrigins ?? entry.publisherEntry.allowedOrigins
        ? { allowedOrigins: key.allowedOrigins ?? entry.publisherEntry.allowedOrigins }
        : {}),
      ...(entry.publisherEntry.manifestUrls
        ? { manifestUrls: entry.publisherEntry.manifestUrls }
        : {}),
    };
  }
  return undefined;
}

type RegistryEntry =
  | {
      readonly kind: 'flat';
      readonly publisher: string;
      readonly key: FlatTrustedPublisherKey;
    }
  | {
      readonly kind: 'publisher';
      readonly publisher: string;
      readonly publisherEntry: TrustedPublisher;
    };

function registryEntries(registry: TrustedPublisherRegistry): RegistryEntry[] {
  if (Array.isArray(registry)) {
    const entries: RegistryEntry[] = [];
    for (const entry of registry) {
      if (isPublisherEntry(entry)) {
        entries.push({ kind: 'publisher', publisher: entry.publisher, publisherEntry: entry });
      } else {
        entries.push({ kind: 'flat', publisher: entry.publisher, key: entry });
      }
    }
    return entries;
  }

  const entries: RegistryEntry[] = [];
  for (const [publisher, value] of Object.entries(registry)) {
    if (isPublisherEntry(value)) {
      entries.push({ kind: 'publisher', publisher: value.publisher || publisher, publisherEntry: value });
      continue;
    }
    for (const [keyId, candidate] of Object.entries(value)) {
      if (!isTrustedPublisherKey(candidate)) continue;
      entries.push({
        kind: 'flat',
        publisher,
        key: { ...candidate, keyId, publisher },
      });
    }
  }
  return entries;
}

function isPublisherEntry(value: unknown): value is TrustedPublisher {
  return (
    typeof value === 'object' &&
    value !== null &&
    'publisher' in value &&
    typeof value.publisher === 'string' &&
    'keys' in value &&
    Array.isArray(value.keys)
  );
}

function isTrustedPublisherKey(value: unknown): value is TrustedPublisherKey {
  return (
    typeof value === 'object' &&
    value !== null &&
    'keyId' in value &&
    typeof value.keyId === 'string' &&
    'publicKey' in value
  );
}
