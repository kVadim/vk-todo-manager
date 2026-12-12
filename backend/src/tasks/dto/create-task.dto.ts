import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type {
  CreateTaskRequest,
  TaskPriority,
  TaskStatus,
} from '@vk-todo/shared';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateIf,
} from 'class-validator';
import { IsCalendarDate } from '../../common/is-calendar-date.js';
import { isPresent } from '../../common/is-present.js';
import { MaxTextLength } from '../../common/max-text-length.js';
import { trim } from '../../common/trim.js';
import { TASK_PRIORITIES, TASK_STATUSES } from '../task-values.js';

// Тело POST /api/lists/:listId/tasks (spec 5, 7.3).
export class CreateTaskDto implements CreateTaskRequest {
  @ApiProperty({ example: 'Prepare report', minLength: 1, maxLength: 200 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxTextLength(200)
  title: string;

  // Хранится как есть, без обрезки.
  @ApiPropertyOptional({ example: '', maxLength: 5000, default: '' })
  @ValidateIf(isPresent)
  @IsString()
  @MaxTextLength(5000)
  description?: string;

  @ApiPropertyOptional({ enum: TASK_STATUSES, default: 'TODO' })
  @ValidateIf(isPresent)
  @IsIn(TASK_STATUSES)
  status?: TaskStatus;

  @ApiPropertyOptional({ enum: TASK_PRIORITIES, default: 'MEDIUM' })
  @ValidateIf(isPresent)
  @IsIn(TASK_PRIORITIES)
  priority?: TaskPriority;

  // null или отсутствие — задача без срока.
  @ApiPropertyOptional({
    type: String,
    format: 'date',
    nullable: true,
    example: '2026-12-20',
  })
  @IsOptional()
  @IsCalendarDate()
  dueDate?: string | null;
}
