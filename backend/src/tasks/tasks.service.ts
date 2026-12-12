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

// Задачи пользователя (spec 7.3). Каждый метод получает userId первым
// аргументом и кладёт его в where каждого запроса (spec 7.1); чужая задача
// или задача чужого списка — 404, как будто её нет.
@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lists: ListsService,
    private readonly clock: Clock,
  ) {}

  // Задачи списка. Сначала проверка, что список свой: иначе 404, а не
  // пустой массив.
  async findInList(
    userId: number,
    listId: number,
    query: TaskQuery,
  ): Promise<Task[]> {
    await this.lists.findOwned(userId, listId);

    return this.find(userId, query, listId);
  }

  // Задачи всех списков пользователя, вид «All tasks».
  async findAll(userId: number, query: TaskQuery): Promise<Task[]> {
    return this.find(userId, query);
  }

  // Общий поиск для обоих запросов (spec 7.4): статус, приоритет и срок —
  // в базе, подстрока и порядок — в коде. Порядок (compareTasks) — потому
  // что строки статуса и приоритета по алфавиту сортируются неверно.
  // Пагинации нет, задачи одного пользователя.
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

  // userId задачи — владелец проверенного списка (spec 5), не из запроса.
  // Список могут удалить в другой вкладке между проверкой и вставкой:
  // внешний ключ даёт P2003, отвечаем 404, как будто списка уже нет.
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

  // Меняются только переданные поля; dueDate: null очищает срок. searchText
  // пересчитывается каждый раз: если пришло только название или только
  // описание, второе берётся из текущей задачи.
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
