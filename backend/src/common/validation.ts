import {
  BadRequestException,
  ValidationPipe,
  type ArgumentMetadata,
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

// Глобальный pipe запускается раньше pipe параметра и с transform: true
// превращает параметр пути типа number в число через +value. Тогда
// ParseIdPipe видел бы уже 1000 вместо «1e3» и 16 вместо «0x10». Параметры
// пути оставляем строками: их форму проверяет ParseIdPipe.
class ApiValidationPipe extends ValidationPipe {
  protected override transformPrimitive(
    value: unknown,
    metadata: ArgumentMetadata,
  ): unknown {
    return metadata.type === 'param'
      ? value
      : super.transformPrimitive(value, metadata);
  }
}

// Глобальный ValidationPipe (spec 7.1): лишние поля в запросе дают 400,
// тело и query приводятся к классам DTO.
export function createValidationPipe(): ValidationPipe {
  return new ApiValidationPipe({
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
