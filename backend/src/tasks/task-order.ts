import type { TaskPriority } from '@vk-todo/shared';
import type { Task } from '../generated/prisma/client.js';

const PRIORITY_RANK: Record<TaskPriority, number> = {
  HIGH: 0,
  MEDIUM: 1,
  LOW: 2,
};
const UNKNOWN_RANK = 3;

export function compareTasks(a: Task, b: Task): number {
  const done = Number(a.status === 'DONE') - Number(b.status === 'DONE');
  if (done !== 0) {
    return done;
  }

  if (a.dueDate !== b.dueDate) {
    if (a.dueDate === null) {
      return 1;
    }
    if (b.dueDate === null) {
      return -1;
    }
    return a.dueDate < b.dueDate ? -1 : 1;
  }

  const priority = priorityRank(a.priority) - priorityRank(b.priority);
  if (priority !== 0) {
    return priority;
  }

  const created = a.createdAt.getTime() - b.createdAt.getTime();

  return created !== 0 ? created : a.id - b.id;
}

function priorityRank(priority: string): number {
  return PRIORITY_RANK[priority as TaskPriority] ?? UNKNOWN_RANK;
}
