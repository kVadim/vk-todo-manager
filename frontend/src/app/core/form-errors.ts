import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import type { AbstractControl, FormGroup } from '@angular/forms';
import type { ApiErrorDetail } from '@vk-todo/shared';
import { isApiError } from './api-error';

export function validationDetails(error: unknown): ApiErrorDetail[] | null {
  const isValidation =
    error instanceof HttpErrorResponse &&
    error.status === HttpStatusCode.BadRequest &&
    isApiError(error.error) &&
    (error.error.details?.length ?? 0) > 0;

  return isValidation ? (error.error.details ?? null) : null;
}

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
