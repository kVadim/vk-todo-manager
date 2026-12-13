import type { DueFilter, TaskQuery } from '@vk-todo/shared';
import { addDays } from '../clock/dates.js';
import type { Prisma } from '../generated/prisma/client.js';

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

export function searchMatcher(
  search?: string,
): (searchText: string) => boolean {
  const needle = search?.toLowerCase();

  return (searchText) => !needle || searchText.includes(needle);
}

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
