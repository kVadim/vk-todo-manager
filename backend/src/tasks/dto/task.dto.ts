import { ApiProperty } from '@nestjs/swagger';
import type { Task, TaskPriority, TaskStatus } from '@vk-todo/shared';
import type { Task as TaskRow } from '../../generated/prisma/client.js';
import { TASK_PRIORITIES, TASK_STATUSES } from '../task-values.js';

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
