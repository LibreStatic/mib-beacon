export type MaintenanceErrorCode =
  | 'INVALID_INPUT'
  | 'LOCKED'
  | 'WRONG_KEY'
  | 'CORRUPT'
  | 'UNSUPPORTED'
  | 'MISSING_KEY'
  | 'NO_SPACE'
  | 'CANCELLED'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'FAILED';

/** Messages are safe to show to the operator: they never contain key material. */
export class MaintenanceError extends Error {
  constructor(
    readonly code: MaintenanceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'MaintenanceError';
  }
}
