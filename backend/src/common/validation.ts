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

// Наши DTO плоские; 10 уровней — с большим запасом.
export const MAX_BODY_DEPTH = 10;

// Глобальный pipe запускается раньше pipe параметра и с transform: true
// превращает параметр пути типа number в число через +value. Тогда
// ParseIdPipe видел бы уже 1000 вместо «1e3» и 16 вместо «0x10». Параметры
// пути оставляем строками: их форму проверяет ParseIdPipe.
class ApiValidationPipe extends ValidationPipe {
  // class-transformer обходит тело рекурсивно, и JSON вроде
  // {"title":[[[[…]]]]} переполнял стек — 500. Глубину проверяем заранее,
  // без рекурсии; ответ как у битого JSON: 400 без details (spec 7.2).
  override async transform(
    value: unknown,
    metadata: ArgumentMetadata,
  ): Promise<unknown> {
    if (
      (metadata.type === 'body' || metadata.type === 'query') &&
      isDeeperThan(value, MAX_BODY_DEPTH)
    ) {
      throw new BadRequestException('Request is nested too deeply');
    }

    return super.transform(value, metadata);
  }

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

// Есть ли в значении объект или массив глубже maxDepth уровней. Сам
// корневой объект — первый уровень. Обход стеком, а не рекурсией.
export function isDeeperThan(value: unknown, maxDepth: number): boolean {
  const stack: Array<{ node: unknown; depth: number }> = [
    { node: value, depth: 1 },
  ];

  for (let item = stack.pop(); item; item = stack.pop()) {
    if (typeof item.node !== 'object' || item.node === null) {
      continue;
    }
    if (item.depth > maxDepth) {
      return true;
    }

    for (const child of Object.values(item.node)) {
      stack.push({ node: child, depth: item.depth + 1 });
    }
  }

  return false;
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
