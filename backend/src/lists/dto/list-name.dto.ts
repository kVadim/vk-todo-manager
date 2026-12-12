import { ApiProperty } from '@nestjs/swagger';
import type { ListNameRequest } from '@vk-todo/shared';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString } from 'class-validator';
import { MaxTextLength } from '../../common/max-text-length.js';
import { trim } from '../../common/trim.js';

// Тело POST /api/lists и PATCH /api/lists/:id (spec 5, 7.3): название
// от 1 до 100 символов после обрезки пробелов.
export class ListNameDto implements ListNameRequest {
  @ApiProperty({ example: 'Work', minLength: 1, maxLength: 100 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxTextLength(100)
  name: string;
}
