/**
 * The single catalogue of error codes the API can return, and the HTTP status
 * each one maps to. Every refusal in the codebase uses one of these codes, so
 * clients can branch on `error.code` and reviewers can audit status codes here.
 */
export const ERROR_STATUS = {
  // 400: the request itself is malformed
  MALFORMED_JSON: 400,
  INVALID_QUERY: 400,
  // 404: nothing at this address (or the record was removed)
  ROUTE_NOT_FOUND: 404,
  REQUEST_NOT_FOUND: 404,
  TRACKING_NOT_FOUND: 404,
  // 405 / 413 / 415: transport-level problems
  METHOD_NOT_ALLOWED: 405,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  // 409: the request conflicts with the record's current state
  INVALID_TRANSITION: 409,
  REQUEST_LOCKED: 409,
  DUPLICATE_LIVE_REQUEST: 409,
  NOT_REMOVABLE: 409,
  CONCURRENT_MODIFICATION: 409,
  PHOTO_LIMIT_REACHED: 409,
  FEEDBACK_NOT_ALLOWED: 409,
  FEEDBACK_ALREADY_GIVEN: 409,
  // 422: well-formed JSON whose fields break validation rules
  VALIDATION_FAILED: 422,
  // 500: a bug, never an anticipated refusal
  INTERNAL_ERROR: 500,
  // 502 / 503: the optional AI service failed or is not configured
  AI_UNAVAILABLE: 502,
  AI_NOT_CONFIGURED: 503,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly details: unknown;

  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.details = details;
  }

  get status(): number {
    return ERROR_STATUS[this.code];
  }
}
