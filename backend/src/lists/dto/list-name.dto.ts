import { ApiProperty } from '@nestjs/swagger';
import type { ListNameRequest } from '@vk-todo/shared';
import { Transform, type TransformFnParams } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

// Тело POST /api/lists и PATCH /api/lists/:id (spec 5, 7.3): название
// от 1 до 100 символов после обрезки пробелов.
export class ListNameDto implements ListNameRequest {
  @ApiProperty({ example: 'Work', minLength: 1, maxLength: 100 })
  // Обрезка до проверок: строка из одних пробелов станет пустой и не
  // пройдёт @IsNotEmpty().
  @Transform(({ value }: TransformFnParams): unknown =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;
}
