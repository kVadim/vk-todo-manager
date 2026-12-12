import { ApiProperty } from '@nestjs/swagger';
import type { TaskList } from '@vk-todo/shared';
import type { List } from '../../generated/prisma/client.js';

// Список со счётчиками задач — так его возвращает ListsService.
export interface ListWithCounts extends List {
  taskCount: number;
  openTaskCount: number;
}

// Список в ответах API (spec 7.3) — класс нужен для схемы в Swagger.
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

// Только поля из spec 7.3, без userId и служебных дат.
export function toTaskList(list: ListWithCounts): TaskList {
  return {
    id: list.id,
    name: list.name,
    taskCount: list.taskCount,
    openTaskCount: list.openTaskCount,
  };
}
