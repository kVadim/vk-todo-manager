import type { TransformFnParams } from 'class-transformer';

// Для @Transform(trim) в DTO: обрезка пробелов до проверок, поэтому строка из
// одних пробелов становится пустой и не проходит @IsNotEmpty().
export function trim({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim() : value;
}
