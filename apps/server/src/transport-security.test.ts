import { describe, expect, it } from 'vitest';

import { assertTransportSecurity, TransportSecurityError } from './transport-security';

describe('server transport security gate', () => {
  it('allows explicit localhost development without TLS', () => {
    expect(() => assertTransportSecurity({ production: false, directTls: false, trustedTlsProxy: false })).not.toThrow();
  });

  it('requires direct TLS or an explicitly trusted HTTPS proxy in production', () => {
    expect(() => assertTransportSecurity({ production: true, directTls: false, trustedTlsProxy: false })).toThrowError(TransportSecurityError);
    expect(() => assertTransportSecurity({ production: true, directTls: true, trustedTlsProxy: false })).not.toThrow();
    expect(() => assertTransportSecurity({ production: true, directTls: false, trustedTlsProxy: true })).not.toThrow();
  });

  it('rejects ambiguous or malformed transport declarations', () => {
    expect(() => assertTransportSecurity({ production: true, directTls: true, trustedTlsProxy: true })).toThrowError(/mutually exclusive/i);
    expect(() => assertTransportSecurity({ production: true, directTls: true, trustedTlsProxy: 'yes' as unknown as boolean })).toThrowError(/invalid/i);
  });
});
