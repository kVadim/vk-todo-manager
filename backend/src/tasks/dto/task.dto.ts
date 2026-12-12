import { ApiProperty } from '@nestjs/swagger';
import type { Task, TaskPriority, TaskStatus } from '@vk-todo/shared';
import type { Task as TaskRow } from '../../generated/prisma/client.js';
import { TASK_PRIORITIES, TASK_STATUSES } from '../task-values.js';

// Задача в ответах API (spec 7.3) — класс нужен для схемы в Swagger.
export class TaskDto implements Task {
  @ApiProperty({ example: 42 })
  id: number;

  @ApiProperty({ example: 7 })
  listId: number;

  @ApiProperty({ example: 'Prepare report' })
  title: string;

  @ApiProperty({ example: '' })
  description: string;

  @ApiProperty({ enum: TASK_STATUSES, example: 'IN_PROGRESS' })
  status: TaskStatus;

  @ApiProperty({ enum: TASK_PRIORITIES, example: 'HIGH' })
  priority: TaskPriority;

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    example: '2026-11-20',
  })
  dueDate: string | null;

  @ApiProperty({ example: '2026-11-15T10:00:00.000Z' })
  createdAt: string;

  @ApiProperty({ example: '2026-11-18T08:30:00.000Z' })
  updatedAt: string;
}

// Поля из spec 7.3, без userId и searchText. Статус и приоритет в базе —
// строки, но пишутся только из TASK_STATUSES и TASK_PRIORITIES (DTO).
export function toTask(task: TaskRow): Task {
  return {
    id: task.id,
    listId: task.listId,
    title: task.title,
    description: task.description,
    status: task.status as TaskStatus,
    priority: task.priority as TaskPriority,
    dueDate: task.dueDate,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  };
}
