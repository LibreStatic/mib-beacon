export interface TransportSecurityOptions {
  /** True for a deployed appliance; explicit localhost development is false. */
  readonly production: boolean;
  /** The server terminates TLS itself. */
  readonly directTls: boolean;
  /** A separately configured, authenticated HTTPS reverse proxy terminates TLS. */
  readonly trustedTlsProxy: boolean;
}

export class TransportSecurityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TransportSecurityError';
  }
}

/**
 * Refuse to expose the appliance control plane over plain HTTP in production.
 * The raw node server does not infer trust from forwarded headers; deployment
 * must explicitly declare that an HTTPS proxy is configured.
 */
export function assertTransportSecurity(options: TransportSecurityOptions): void {
  if (typeof options.production !== 'boolean'
    || typeof options.directTls !== 'boolean'
    || typeof options.trustedTlsProxy !== 'boolean') {
    throw new TransportSecurityError('Transport security options are invalid.');
  }
  if (options.directTls && options.trustedTlsProxy) {
    throw new TransportSecurityError('Direct TLS and trusted TLS proxy modes are mutually exclusive.');
  }
  if (options.production && !options.directTls && !options.trustedTlsProxy) {
    throw new TransportSecurityError('Production control-plane traffic requires direct TLS or an explicitly trusted HTTPS proxy.');
  }
}
