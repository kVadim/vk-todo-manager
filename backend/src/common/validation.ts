import {
  BadRequestException,
  ValidationPipe,
  type ValidationError,
} from '@nestjs/common';
import type { ApiErrorDetail } from '@vk-todo/shared';

// Ошибка валидации со списком полей. Exception filter превращает её в
// ответ 400 VALIDATION_ERROR с details (spec 7.2).
export class ValidationException extends BadRequestException {
  constructor(readonly details: ApiErrorDetail[]) {
    super('Validation failed');
  }
}

// Глобальный ValidationPipe (spec 7.1): лишние поля в запросе дают 400,
// тело и параметры приводятся к классам DTO.
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) => new ValidationException(toDetails(errors)),
  });
}

// Разворачивает дерево ошибок class-validator в плоский список
// { field, message }. Вложенные поля пишутся через точку: items.0.title.
export function toDetails(
  errors: ValidationError[],
  parentField = '',
): ApiErrorDetail[] {
  return errors.flatMap((error) => {
    const field = parentField
      ? `${parentField}.${error.property}`
      : error.property;
    const own = Object.values(error.constraints ?? {}).map((message) => ({
      field,
      message,
    }));

    return [...own, ...toDetails(error.children ?? [], field)];
  });
}
