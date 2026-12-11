import { HttpContext, HttpContextToken } from '@angular/common/http';

// Метка запроса, который сам обрабатывает свои ошибки: errorInterceptor
// не переходит на /login при 401 и не показывает toast.
export const SKIP_ERROR_HANDLING = new HttpContextToken<boolean>(() => false);

export function skipErrorHandling(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_HANDLING, true);
}
