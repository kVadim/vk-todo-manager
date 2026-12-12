import type { DueFilter, TaskQuery } from '@vk-todo/shared';
import { addDays } from '../clock/dates.js';
import type { Prisma } from '../generated/prisma/client.js';

// Условие Prisma для списка задач (spec 7.4), кроме поиска — его проверяет
// searchMatcher(). Все условия — через AND, поэтому status из запроса и
// «не DONE» у overdue не перетирают друг друга. listId нет — задачи всех
// списков пользователя («All tasks»); userId есть всегда.
export function taskWhere(
  userId: number,
  query: TaskQuery,
  today: string,
  listId?: number,
): Prisma.TaskWhereInput {
  const conditions: Prisma.TaskWhereInput[] = [];

  if (query.status) {
    conditions.push({ status: query.status });
  }
  if (query.priority) {
    conditions.push({ priority: query.priority });
  }

  const due = dueCondition(query.due, today);
  if (due) {
    conditions.push(due);
  }

  return {
    userId,
    ...(listId === undefined ? {} : { listId }),
    AND: conditions,
  };
}

// Проверка подстроки для поиска (spec 7.4). searchText хранится в нижнем
// регистре (toLowerCase), запрос приводится так же — один раз, а не для
// каждой задачи: без учёта регистра и для кириллицы. В коде, а не через
// contains: Prisma переводит его в LIKE без экранирования, и «50%» находило
// бы «500». Пустой запрос — без условия.
export function searchMatcher(
  search?: string,
): (searchText: string) => boolean {
  const needle = search?.toLowerCase();

  return (searchText) => !needle || searchText.includes(needle);
}

// Категории срока, D — сегодня по Clock. dueDate — строка YYYY-MM-DD, такие
// строки сравниваются правильно. Задачи без срока (NULL) под lt/gte/lte в
// SQL не попадают.
function dueCondition(
  due: DueFilter | undefined,
  today: string,
): Prisma.TaskWhereInput | null {
  switch (due) {
    case 'overdue':
      return { dueDate: { lt: today }, status: { not: 'DONE' } };
    case 'today':
      return { dueDate: today };
    case 'week':
      return { dueDate: { gte: today, lte: addDays(today, 6) } };
    default:
      return null;
  }
}
