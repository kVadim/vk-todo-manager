import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import type { AbstractControl, FormGroup } from '@angular/forms';
import type { ApiErrorDetail } from '@vk-todo/shared';
import { isApiError } from './api-error';

// Ошибки полей из ответа 400 VALIDATION_ERROR (spec 7.2) или null, если это
// другая ошибка.
export function validationDetails(error: unknown): ApiErrorDetail[] | null {
  const isValidation =
    error instanceof HttpErrorResponse &&
    error.status === HttpStatusCode.BadRequest &&
    isApiError(error.error) &&
    (error.error.details?.length ?? 0) > 0;

  return isValidation ? (error.error.details ?? null) : null;
}

// Ставит ошибки сервера у полей формы (spec 9.3): ошибка `server` уйдёт
// сама, как только пользователь изменит поле (валидаторы перезапишут
// errors). Возвращает текст для ошибок, у которых нет поля в форме или
// поле отключено (не показано), — его диалог показывает над кнопками.
export function applyServerErrors(
  form: FormGroup,
  error: unknown,
): string | null {
  const details = validationDetails(error);
  if (!details) {
    return null;
  }

  const unmatched: string[] = [];
  for (const { field, message } of details) {
    const control = form.get(field);
    if (control?.enabled) {
      control.setErrors({ ...control.errors, server: message });
      control.markAsTouched();
    } else {
      unmatched.push(message);
    }
  }

  return unmatched.length > 0 ? unmatched.join('. ') : null;
}

// Текст ошибки поля: сначала ошибка сервера, затем первая из известных
// клиентских. Пустая строка — ошибки нет.
export function errorText(
  control: AbstractControl,
  messages: Record<string, string>,
): string {
  const errors = control.errors;
  if (!errors) {
    return '';
  }
  if (typeof errors['server'] === 'string') {
    return errors['server'];
  }

  const key = Object.keys(messages).find((name) => name in errors);

  return key ? messages[key] : '';
}
