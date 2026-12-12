import { ApiProperty } from '@nestjs/swagger';
import type { TaskList } from '@vk-todo/shared';
import type { List } from '../../generated/prisma/client.js';

// Список в ответах API (spec 7.3) — класс нужен для схемы в Swagger.
// Счётчики taskCount и openTaskCount добавятся в F3.
export class ListDto implements TaskList {
  @ApiProperty({ example: 7 })
  id: number;

  @ApiProperty({ example: 'Work' })
  name: string;
}

// Только поля из spec 7.3, без userId и служебных дат.
export function toTaskList(list: List): TaskList {
  return {
    id: list.id,
    name: list.name,
  };
}
