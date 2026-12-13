import { Injectable, NotFoundException } from '@nestjs/common';
import type { TaskQuery } from '@vk-todo/shared';
import { Clock } from '../clock/clock.js';
import { FOREIGN_KEY_FAILED, orNotFound } from '../common/not-found.js';
import type { Task } from '../generated/prisma/client.js';
import {
  LIST_NOT_FOUND_MESSAGE,
  ListsService,
} from '../lists/lists.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateTaskDto } from './dto/create-task.dto.js';
import type { UpdateTaskDto } from './dto/update-task.dto.js';
import { toSearchText } from './search-text.js';
import { searchMatcher, taskWhere } from './task-filter.js';
import { compareTasks } from './task-order.js';

const NOT_FOUND_MESSAGE = 'Task not found';

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lists: ListsService,
    private readonly clock: Clock,
  ) {}

  async findInList(
    userId: number,
    listId: number,
    query: TaskQuery,
  ): Promise<Task[]> {
    await this.lists.findOwned(userId, listId);

    return this.find(userId, query, listId);
  }

  async findAll(userId: number, query: TaskQuery): Promise<Task[]> {
    return this.find(userId, query);
  }

  private async find(
    userId: number,
    query: TaskQuery,
    listId?: number,
  ): Promise<Task[]> {
    const tasks = await this.prisma.task.findMany({
      where: taskWhere(userId, query, this.clock.today(), listId),
    });
    const matches = searchMatcher(query.search);

    return tasks.filter((task) => matches(task.searchText)).sort(compareTasks);
  }

  async create(
    userId: number,
    listId: number,
    data: CreateTaskDto,
  ): Promise<Task> {
    const list = await this.lists.findOwned(userId, listId);
    const description = data.description ?? '';

    return orNotFound(
      this.prisma.task.create({
        data: {
          listId: list.id,
          userId: list.userId,
          title: data.title,
          description,
          status: data.status,
          priority: data.priority,
          dueDate: data.dueDate ?? null,
          searchText: toSearchText(data.title, description),
        },
      }),
      LIST_NOT_FOUND_MESSAGE,
      [FOREIGN_KEY_FAILED],
    );
  }

  async update(
    userId: number,
    taskId: number,
    data: UpdateTaskDto,
  ): Promise<Task> {
    const current = await this.findOwned(userId, taskId);
    const title = data.title ?? current.title;
    const description = data.description ?? current.description;

    return orNotFound(
      this.prisma.task.update({
        where: { id: taskId, userId },
        data: {
          title: data.title,
          description: data.description,
          status: data.status,
          priority: data.priority,
          dueDate: data.dueDate,
          searchText: toSearchText(title, description),
        },
      }),
      NOT_FOUND_MESSAGE,
    );
  }

  async remove(userId: number, taskId: number): Promise<void> {
    await orNotFound(
      this.prisma.task.delete({ where: { id: taskId, userId } }),
      NOT_FOUND_MESSAGE,
    );
  }

  private async findOwned(userId: number, taskId: number): Promise<Task> {
    const task = await this.prisma.task.findUnique({
      where: { id: taskId, userId },
    });
    if (!task) {
      throw new NotFoundException(NOT_FOUND_MESSAGE);
    }

    return task;
  }
}
