/**
 * @fileOverview Boxo adapter — error model.
 *
 * Distinguishes "Boxo is not configured in this environment" (503) from a
 * platform/auth failure (4xx/5xx). Never throws raw errors to the client.
 */

export class BoxoError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'BoxoError';
  }
}

export const BOXO_NOT_CONFIGURED = new BoxoError(
  'Boxo integration is not configured in this environment.',
  'BOXO_NOT_CONFIGURED',
  503,
);

export class BoxoAuthError extends BoxoError {
  constructor(message: string, cause?: unknown) {
    super(message, 'BOXO_AUTH_ERROR', 401, cause);
  }
}

export class BoxoSignatureError extends BoxoError {
  constructor(message: string, cause?: unknown) {
    super(message, 'BOXO_SIGNATURE_INVALID', 401, cause);
  }
}

export class BoxoIdempotencyError extends BoxoError {
  constructor(message: string, public readonly orderPaymentId: string) {
    super(message, 'BOXO_DUPLICATE', 409);
  }
}
