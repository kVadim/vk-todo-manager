import { Injectable, NotFoundException } from '@nestjs/common';
import { orNotFound } from '../common/not-found.js';
import type { List } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ListWithCounts } from './dto/list.dto.js';

export const LIST_NOT_FOUND_MESSAGE = 'List not found';

interface TaskCounts {
  taskCount: number;
  openTaskCount: number;
}

const NO_TASKS: TaskCounts = { taskCount: 0, openTaskCount: 0 };

// Списки пользователя (spec 7.3). Каждый метод получает userId первым
// аргументом и кладёт его в where каждого запроса (spec 7.1): чужой список
// не найти, не изменить и не удалить — ответ 404, как будто его нет.
@Injectable()
export class ListsService {
  constructor(private readonly prisma: PrismaService) {}

  // В порядке создания: id растёт вместе со временем создания.
  async findAll(userId: number): Promise<ListWithCounts[]> {
    const lists = await this.prisma.list.findMany({
      where: { userId },
      orderBy: { id: 'asc' },
    });
    const counts = await this.countTasks(userId);

    return lists.map((list) => ({
      ...list,
      ...(counts.get(list.id) ?? NO_TASKS),
    }));
  }

  // У нового списка задач нет.
  async create(userId: number, name: string): Promise<ListWithCounts> {
    const list = await this.prisma.list.create({ data: { userId, name } });

    return { ...list, ...NO_TASKS };
  }

  // Список пользователя или 404. Нужен задачам: перед работой с задачами
  // списка проверяется, что список принадлежит пользователю.
  async findOwned(userId: number, listId: number): Promise<List> {
    const list = await this.prisma.list.findUnique({
      where: { id: listId, userId },
    });
    if (!list) {
      throw new NotFoundException(LIST_NOT_FOUND_MESSAGE);
    }

    return list;
  }

  // where с id и userId: Prisma 7 допускает в уникальном where и другие
  // поля. Нет такой записи — ошибка P2025, orNotFound превращает её в 404.
  async rename(
    userId: number,
    listId: number,
    name: string,
  ): Promise<ListWithCounts> {
    const list = await orNotFound(
      this.prisma.list.update({
        where: { id: listId, userId },
        data: { name },
      }),
      LIST_NOT_FOUND_MESSAGE,
    );
    const counts = await this.countTasks(userId, listId);

    return { ...list, ...(counts.get(listId) ?? NO_TASKS) };
  }

  // Задачи списка удаляются вместе с ним (каскад в базе, spec 4, решение 4).
  async remove(userId: number, listId: number): Promise<void> {
    await orNotFound(
      this.prisma.list.delete({ where: { id: listId, userId } }),
      LIST_NOT_FOUND_MESSAGE,
    );
  }

  // Счётчики задач по спискам пользователя одним запросом: группы
  // (список, статус) складываются в «все» и «не DONE» (spec 7.3).
  private async countTasks(
    userId: number,
    listId?: number,
  ): Promise<Map<number, TaskCounts>> {
    const groups = await this.prisma.task.groupBy({
      by: ['listId', 'status'],
      where: listId === undefined ? { userId } : { userId, listId },
      _count: { _all: true },
    });

    const counts = new Map<number, TaskCounts>();
    for (const group of groups) {
      const current = counts.get(group.listId) ?? { ...NO_TASKS };
      current.taskCount += group._count._all;
      if (group.status !== 'DONE') {
        current.openTaskCount += group._count._all;
      }
      counts.set(group.listId, current);
    }

    return counts;
  }
}
