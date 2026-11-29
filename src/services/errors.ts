/** Typed service errors so screens can show the right Urdu/English message. */
export type ServiceErrorCode =
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'PHONE_INVALID'
  | 'PHONE_EXISTS'
  | 'ALREADY_DELETED'
  | 'UNKNOWN'

export class ServiceError extends Error {
  readonly code: ServiceErrorCode

  constructor(code: ServiceErrorCode, message?: string) {
    super(message ?? code)
    this.name = 'ServiceError'
    this.code = code
  }
}

export function isServiceError(error: unknown): error is ServiceError {
  return error instanceof ServiceError
}
