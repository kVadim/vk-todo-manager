import {
  Injectable,
  type ArgumentMetadata,
  type PipeTransform,
} from '@nestjs/common';
import { ValidationException } from './validation.js';

// Наибольший id: поле Int в Prisma — 32-битное целое.
const MAX_ID = 2_147_483_647;

// Только десятичные цифры без знака и ведущих нулей: «1e3», «0x10», «+1»,
// « 1» и «007» не принимаются, у каждого ресурса один адрес.
const ID_PATTERN = /^[1-9]\d{0,9}$/;

// id из пути (spec 7.1): целое от 1 до MAX_ID, иначе 400 VALIDATION_ERROR с
// details. Без этой проверки «abc» дал бы 400 без details, а слишком
// большое число — ошибку Prisma, то есть 500. Значение приходит строкой:
// глобальный pipe параметры пути не преобразует (validation.ts).
@Injectable()
export class ParseIdPipe implements PipeTransform<unknown, number> {
  transform(value: unknown, metadata: ArgumentMetadata): number {
    const isValid =
      typeof value === 'string' &&
      ID_PATTERN.test(value) &&
      Number(value) <= MAX_ID;

    if (!isValid) {
      const field = metadata.data ?? 'id';
      throw new ValidationException([
        {
          field,
          message: `${field} must be an integer from 1 to ${MAX_ID}`,
        },
      ]);
    }

    return Number(value);
  }
}
