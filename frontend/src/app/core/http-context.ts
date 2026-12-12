import { HttpContext, HttpContextToken } from '@angular/common/http';

// Метка запроса, который сам обрабатывает свои ошибки: errorInterceptor
// не переходит на /login при 401 и не показывает toast.
export const SKIP_ERROR_HANDLING = new HttpContextToken<boolean>(() => false);

// Метка запроса из формы: ошибки 400 с details форма показывает у своих
// полей, поэтому interceptor для них toast не показывает. 401 и остальные
// ошибки обрабатываются как обычно (spec 9.6).
export const INLINE_VALIDATION_ERRORS = new HttpContextToken<boolean>(
  () => false,
);

export function skipErrorHandling(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_HANDLING, true);
}

export function inlineValidationErrors(): HttpContext {
  return new HttpContext().set(INLINE_VALIDATION_ERRORS, true);
}
