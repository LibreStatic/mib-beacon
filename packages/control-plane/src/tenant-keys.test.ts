import { chmod, mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import {
  TENANT_KEY_BYTES,
  TenantKeyError,
  createTenantKeyEnvelope,
  decryptTenantKeyEnvelope,
  parseTenantKeyEnvelope,
  readMasterKeyFile,
  rewrapTenantKeyEnvelope,
} from './tenant-keys';

const tenantId = '00000000-0000-4000-8000-000000000001';
const otherTenantId = '00000000-0000-4000-8000-000000000002';

describe('tenant key envelopes', () => {
  it('generates a random 32-byte key and binds an authenticated versioned envelope to its tenant', () => {
    const masterKey = randomBytes(TENANT_KEY_BYTES);
    const first = createTenantKeyEnvelope(tenantId, masterKey);
    const second = createTenantKeyEnvelope(tenantId, masterKey);

    expect(first.tenantKey).toHaveLength(TENANT_KEY_BYTES);
    expect(first.envelope).not.toContain(first.tenantKey.toString('hex'));
    expect(parseTenantKeyEnvelope(first.envelope)).toMatchObject({ version: 1, algorithm: 'aes-256-gcm', tenantId });
    expect(parseTenantKeyEnvelope(first.envelope).nonce).not.toBe(parseTenantKeyEnvelope(second.envelope).nonce);
    expect(decryptTenantKeyEnvelope(tenantId, first.envelope, masterKey)).toEqual(first.tenantKey);

    first.tenantKey.fill(0);
    second.tenantKey.fill(0);
    masterKey.fill(0);
  });

  it('rejects wrong master keys, tampering, and tenant swaps', () => {
    const masterKey = randomBytes(TENANT_KEY_BYTES);
    const wrongMasterKey = randomBytes(TENANT_KEY_BYTES);
    const created = createTenantKeyEnvelope(tenantId, masterKey);
    const parsed = parseTenantKeyEnvelope(created.envelope);

    const tampered = JSON.stringify({ ...parsed, ciphertext: `${parsed.ciphertext.slice(0, -1)}${parsed.ciphertext.endsWith('A') ? 'B' : 'A'}` });
    expect(() => decryptTenantKeyEnvelope(tenantId, tampered, masterKey)).toThrowError(TenantKeyError);
    expect(() => decryptTenantKeyEnvelope(tenantId, created.envelope, wrongMasterKey)).toThrowError(/authentication/i);
    expect(() => decryptTenantKeyEnvelope(otherTenantId, created.envelope, masterKey)).toThrowError(/tenant/i);
    expect(() => parseTenantKeyEnvelope(JSON.stringify({ ...parsed, version: 2 }))).toThrowError(/format|version/i);

    created.tenantKey.fill(0);
    masterKey.fill(0);
    wrongMasterKey.fill(0);
  });

  it('rewraps without exposing or changing the tenant key', () => {
    const currentMasterKey = randomBytes(TENANT_KEY_BYTES);
    const nextMasterKey = randomBytes(TENANT_KEY_BYTES);
    const created = createTenantKeyEnvelope(tenantId, currentMasterKey);
    const rewrapped = rewrapTenantKeyEnvelope(tenantId, created.envelope, currentMasterKey, nextMasterKey);

    expect(rewrapped).not.toBe(created.envelope);
    expect(parseTenantKeyEnvelope(rewrapped).nonce).not.toBe(parseTenantKeyEnvelope(created.envelope).nonce);
    expect(decryptTenantKeyEnvelope(tenantId, rewrapped, nextMasterKey)).toEqual(created.tenantKey);
    expect(() => decryptTenantKeyEnvelope(tenantId, rewrapped, currentMasterKey)).toThrowError(/authentication/i);

    created.tenantKey.fill(0);
    currentMasterKey.fill(0);
    nextMasterKey.fill(0);
  });

  it('accepts only owner-readable master-key files', async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'mibbeacon-keys-'));
    const filePath = path.join(directory, 'master.key');
    const key = randomBytes(TENANT_KEY_BYTES);
    await writeFile(filePath, key, { mode: 0o400 });
    await chmod(filePath, 0o400);
    await expect(readMasterKeyFile(filePath)).resolves.toEqual(key);
    await chmod(filePath, 0o644);
    await expect(readMasterKeyFile(filePath)).rejects.toThrowError(/owner/i);
    key.fill(0);
  });
});
