/** Where a remote operation failed. Drives health classification and remediation. */
export type TransportErrorStage =
  | 'configuration'
  | 'connect'
  | 'tls-host-key'
  | 'authentication'
  | 'index-list'
  | 'rate-limit'
  | 'timeout';

export class TransportError extends Error {
  override name = 'TransportError';

  constructor(
    message: string,
    readonly stage: TransportErrorStage,
    readonly httpStatus?: number,
    options?: { cause?: unknown },
  ) {
    super(message, options);
  }
}

/** Stage implied by an HTTP status that rejects a request. */
export function httpStatusStage(status: number): TransportErrorStage {
  if (status === 401 || status === 403 || status === 407) return 'authentication';
  if (status === 429) return 'rate-limit';
  if (status === 408 || status === 504) return 'timeout';
  return 'index-list';
}
