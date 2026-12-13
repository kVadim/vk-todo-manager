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

@Injectable()
export class ListsService {
  constructor(private readonly prisma: PrismaService) {}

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

  async create(userId: number, name: string): Promise<ListWithCounts> {
    const list = await this.prisma.list.create({ data: { userId, name } });

    return { ...list, ...NO_TASKS };
  }

  async findOwned(userId: number, listId: number): Promise<List> {
    const list = await this.prisma.list.findUnique({
      where: { id: listId, userId },
    });
    if (!list) {
      throw new NotFoundException(LIST_NOT_FOUND_MESSAGE);
    }

    return list;
  }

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

  async remove(userId: number, listId: number): Promise<void> {
    await orNotFound(
      this.prisma.list.delete({ where: { id: listId, userId } }),
      LIST_NOT_FOUND_MESSAGE,
    );
  }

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
