import { HttpContext, HttpContextToken } from '@angular/common/http';

export const SKIP_ERROR_HANDLING = new HttpContextToken<boolean>(() => false);

export const INLINE_VALIDATION_ERRORS = new HttpContextToken<boolean>(
  () => false,
);

export function skipErrorHandling(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_HANDLING, true);
}

export function inlineValidationErrors(): HttpContext {
  return new HttpContext().set(INLINE_VALIDATION_ERRORS, true);
}
