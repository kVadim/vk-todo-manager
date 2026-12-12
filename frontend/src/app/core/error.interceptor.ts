import {
  HttpErrorResponse,
  HttpStatusCode,
  type HttpInterceptorFn,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { isApiError } from './api-error';
import { AuthService } from './auth.service';
import { validationDetails } from './form-errors';
import { INLINE_VALIDATION_ERRORS, SKIP_ERROR_HANDLING } from './http-context';

const TOAST_DURATION_MS = 5000;

// Общая обработка ошибок HTTP (spec 9.6): на 401 — переход на /login,
// на остальные ошибки — toast с message из ответа. Ошибка в любом случае
// уходит дальше: вызывающий код тоже может на неё отреагировать.
// Ошибки 400 с details для запросов форм (INLINE_VALIDATION_ERRORS) форма
// показывает у полей — toast для них не нужен, иначе ошибка видна дважды.
export const errorInterceptor: HttpInterceptorFn = (request, next) => {
  if (request.context.get(SKIP_ERROR_HANDLING)) {
    return next(request);
  }

  const auth = inject(AuthService);
  const router = inject(Router);
  const snackBar = inject(MatSnackBar);

  return next(request).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse) {
        if (error.status === HttpStatusCode.Unauthorized) {
          // Сессия истекла или пользователя больше нет: сначала забываем
          // его, иначе guestGuard вернёт со страницы входа обратно.
          auth.clear();
          void router.navigateByUrl('/login');
        } else if (
          request.context.get(INLINE_VALIDATION_ERRORS) &&
          validationDetails(error)
        ) {
          // Покажет форма.
        } else {
          snackBar.open(errorMessage(error), 'Close', {
            duration: TOAST_DURATION_MS,
          });
        }
      }

      return throwError(() => error);
    }),
  );
};

// Текст toast: message из ответа в формате spec 7.2, иначе общий текст.
// Статус 0 — запрос не дошёл до сервера.
function errorMessage(error: HttpErrorResponse): string {
  if (isApiError(error.error)) {
    return error.error.message;
  }

  return error.status === 0
    ? 'Cannot reach the server'
    : 'Something went wrong';
}
