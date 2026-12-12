import { ApiPropertyOptional } from '@nestjs/swagger';
import type {
  TaskPriority,
  TaskStatus,
  UpdateTaskRequest,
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

// Тело PATCH /api/tasks/:id (spec 7.3): любое подмножество полей. null
// допустим только в dueDate — он очищает срок; в остальных полях null даёт
// 400. listId здесь нет: лишнее поле — 400, перенос в другой список не
// поддерживается.
export class UpdateTaskDto implements UpdateTaskRequest {
  @ApiPropertyOptional({
    example: 'Prepare report',
    minLength: 1,
    maxLength: 200,
  })
  @ValidateIf(isPresent)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxTextLength(200)
  title?: string;

  @ApiPropertyOptional({ maxLength: 5000 })
  @ValidateIf(isPresent)
  @IsString()
  @MaxTextLength(5000)
  description?: string;

  @ApiPropertyOptional({ enum: TASK_STATUSES })
  @ValidateIf(isPresent)
  @IsIn(TASK_STATUSES)
  status?: TaskStatus;

  @ApiPropertyOptional({ enum: TASK_PRIORITIES })
  @ValidateIf(isPresent)
  @IsIn(TASK_PRIORITIES)
  priority?: TaskPriority;

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    nullable: true,
    description: 'null clears the due date',
    example: '2026-12-20',
  })
  @IsOptional()
  @IsCalendarDate()
  dueDate?: string | null;
}
