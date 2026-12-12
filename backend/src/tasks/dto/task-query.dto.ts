import { ApiPropertyOptional } from '@nestjs/swagger';
import type {
  DueFilter,
  TaskPriority,
  TaskQuery,
  TaskStatus,
} from '@vk-todo/shared';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { MaxTextLength } from '../../common/max-text-length.js';
import { trim } from '../../common/trim.js';
import { DUE_FILTERS, TASK_PRIORITIES, TASK_STATUSES } from '../task-values.js';

// Query-параметры GET /api/lists/:listId/tasks и GET /api/tasks (spec 7.4).
// Все необязательные. Неверное или пустое значение, повтор параметра (он
// приходит массивом) и неизвестный параметр дают 400 через глобальный
// ValidationPipe.
export class TaskQueryDto implements TaskQuery {
  // Пустой после обрезки — без условия.
  @ApiPropertyOptional({
    maxLength: 200,
    description: 'Substring of the title or description, case-insensitive',
    example: 'report',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxTextLength(200)
  search?: string;

  @ApiPropertyOptional({ enum: TASK_STATUSES })
  @IsOptional()
  @IsIn(TASK_STATUSES)
  status?: TaskStatus;

  @ApiPropertyOptional({ enum: TASK_PRIORITIES })
  @IsOptional()
  @IsIn(TASK_PRIORITIES)
  priority?: TaskPriority;

  @ApiPropertyOptional({
    enum: DUE_FILTERS,
    description:
      'overdue: before today and not DONE; today; week: today and the ' +
      'next 6 days; all: no condition',
  })
  @IsOptional()
  @IsIn(DUE_FILTERS)
  due?: DueFilter;
}
