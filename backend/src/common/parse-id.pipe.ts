import {
  Injectable,
  type ArgumentMetadata,
  type PipeTransform,
} from '@nestjs/common';
import { ValidationException } from './validation.js';

const MAX_ID = 2_147_483_647;

const ID_PATTERN = /^[1-9]\d{0,9}$/;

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
