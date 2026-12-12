import { Injectable, NotFoundException } from '@nestjs/common';
import { orNotFound } from '../common/not-found.js';
import type { List } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const NOT_FOUND_MESSAGE = 'List not found';

// Списки пользователя (spec 7.3). Каждый метод получает userId первым
// аргументом и кладёт его в where каждого запроса (spec 7.1): чужой список
// не найти, не изменить и не удалить — ответ 404, как будто его нет.
@Injectable()
export class ListsService {
  constructor(private readonly prisma: PrismaService) {}

  // В порядке создания: id растёт вместе со временем создания.
  findAll(userId: number): Promise<List[]> {
    return this.prisma.list.findMany({
      where: { userId },
      orderBy: { id: 'asc' },
    });
  }

  create(userId: number, name: string): Promise<List> {
    return this.prisma.list.create({ data: { userId, name } });
  }

  // Список пользователя или 404. Нужен и задачам (F3): перед работой с
  // задачами списка проверяется, что список принадлежит пользователю.
  async findOwned(userId: number, listId: number): Promise<List> {
    const list = await this.prisma.list.findUnique({
      where: { id: listId, userId },
    });
    if (!list) {
      throw new NotFoundException(NOT_FOUND_MESSAGE);
    }

    return list;
  }

  // where с id и userId: Prisma 7 допускает в уникальном where и другие
  // поля. Нет такой записи — ошибка P2025, orNotFound превращает её в 404.
  rename(userId: number, listId: number, name: string): Promise<List> {
    return orNotFound(
      this.prisma.list.update({
        where: { id: listId, userId },
        data: { name },
      }),
      NOT_FOUND_MESSAGE,
    );
  }

  async remove(userId: number, listId: number): Promise<void> {
    await orNotFound(
      this.prisma.list.delete({ where: { id: listId, userId } }),
      NOT_FOUND_MESSAGE,
    );
  }
}
