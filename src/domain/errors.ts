export type DomainErrorCode =
  | 'VALIDATION'
  | 'UNKNOWN_CHANNEL'
  | 'NOT_FOUND'
  | 'RATE_LIMIT'
  | 'ALREADY_SENT'
  | 'MAX_ATTEMPTS'
  | 'CHANNEL_UNAVAILABLE';

export class DomainError extends Error {
  constructor(
    public readonly code: DomainErrorCode,
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

