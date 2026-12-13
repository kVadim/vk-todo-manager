import type { NotificationItem, NotificationType } from '@vk-todo/shared';
import { addDays } from '../clock/dates.js';

export const DUE_SOON_DAYS = 3;

export interface NotificationTask {
  id: number;
  title: string;
  status: string;
  dueDate: string | null;
  listId: number;
  listName: string;
}

export function notificationId(
  type: NotificationType,
  taskId: number,
  dueDate: string,
): string {
  return `${type}:${taskId}:${dueDate}`;
}

export function toNotifications(
  tasks: readonly NotificationTask[],
  today: string,
  types: readonly NotificationType[],
  acked: ReadonlySet<string>,
): NotificationItem[] {
  const lastDueSoon = addDays(today, DUE_SOON_DAYS);
  const items: NotificationItem[] = [];

  for (const task of tasks) {
    const { dueDate } = task;
    if (task.status === 'DONE' || dueDate === null || dueDate > lastDueSoon) {
      continue;
    }

    const type: NotificationType = dueDate < today ? 'overdue' : 'due_soon';
    const id = notificationId(type, task.id, dueDate);
    if (!types.includes(type) || acked.has(id)) {
      continue;
    }

    items.push({
      id,
      type,
      taskId: task.id,
      taskTitle: task.title,
      listId: task.listId,
      listName: task.listName,
      dueDate,
    });
  }

  return items.sort(
    (a, b) => a.dueDate.localeCompare(b.dueDate) || a.taskId - b.taskId,
  );
}
