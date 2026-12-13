import { ApiProperty } from '@nestjs/swagger';
import type { TaskList } from '@vk-todo/shared';
import type { List } from '../../generated/prisma/client.js';

export interface ListWithCounts extends List {
  taskCount: number;
  openTaskCount: number;
}

export class ListDto implements TaskList {
  @ApiProperty({ example: 7 })
  id: number;

  @ApiProperty({ example: 'Work' })
  name: string;

  @ApiProperty({ example: 12, description: 'All tasks of the list' })
  taskCount: number;

  @ApiProperty({ example: 5, description: 'Tasks not in DONE' })
  openTaskCount: number;
}

export function toTaskList(list: ListWithCounts): TaskList {
  return {
    id: list.id,
    name: list.name,
    taskCount: list.taskCount,
    openTaskCount: list.openTaskCount,
  };
}
