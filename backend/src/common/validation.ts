import {
  BadRequestException,
  ValidationPipe,
  type ArgumentMetadata,
  type ValidationError,
} from '@nestjs/common';
import type { ApiErrorDetail } from '@vk-todo/shared';

export class ValidationException extends BadRequestException {
  constructor(readonly details: ApiErrorDetail[]) {
    super('Validation failed');
  }
}

export const MAX_BODY_DEPTH = 10;

class ApiValidationPipe extends ValidationPipe {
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

export function createValidationPipe(): ValidationPipe {
  return new ApiValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) => new ValidationException(toDetails(errors)),
  });
}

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
