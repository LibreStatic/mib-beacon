import type { AuthProtocol, PrivProtocol, SecurityLevel } from '@mibbeacon/core/client';

/** USM choices offered by every form that configures SNMPv3 credentials. */
export const SECURITY_LEVELS: readonly SecurityLevel[] = ['noAuthNoPriv', 'authNoPriv', 'authPriv'];
export const AUTH_PROTOCOLS: readonly AuthProtocol[] = [
  'md5',
  'sha',
  'sha224',
  'sha256',
  'sha384',
  'sha512',
];
export const PRIV_PROTOCOLS: readonly PrivProtocol[] = ['des', 'aes', 'aes256b', 'aes256r'];
