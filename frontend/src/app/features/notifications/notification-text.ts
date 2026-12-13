import type {
  NotificationInterval,
  NotificationItem,
  NotificationType,
} from '@vk-todo/shared';
import { formatDueDate } from '../../core/dates';

export interface NotificationOption<T> {
  value: T;
  label: string;
}

// Типы в порядке групп панели (spec 9.5). satisfies сверяет значения с
// типами из shared/.
export const NOTIFICATION_TYPE_OPTIONS = [
  { value: 'overdue', label: 'Overdue' },
  { value: 'due_soon', label: 'Due soon' },
] as const satisfies readonly NotificationOption<NotificationType>[];

// Интервалы проверки: 30 s, 1 min, 5 min (spec 9.5).
export const INTERVAL_OPTIONS = [
  { value: 30, label: '30 s' },
  { value: 60, label: '1 min' },
  { value: 300, label: '5 min' },
] as const satisfies readonly NotificationOption<NotificationInterval>[];

export const TYPE_LABELS: Record<NotificationType, string> = {
  overdue: 'Overdue',
  due_soon: 'Due soon',
};

// Сводка вида «2 overdue, 3 due soon»; типы без уведомлений не
// упоминаются (spec 9.5).
export function summaryText(items: readonly NotificationItem[]): string {
  return NOTIFICATION_TYPE_OPTIONS.map((option) => ({
    count: items.filter((item) => item.type === option.value).length,
    label: option.label.toLowerCase(),
  }))
    .filter((part) => part.count > 0)
    .map((part) => `${part.count} ${part.label}`)
    .join(', ');
}

// Toast одного уведомления: «Overdue: Pay rent», «Due soon: Buy gift,
// Dec 14».
export function notificationText(
  item: NotificationItem,
  today: string,
): string {
  const label = TYPE_LABELS[item.type];

  return item.type === 'overdue'
    ? `${label}: ${item.taskTitle}`
    : `${label}: ${item.taskTitle}, ${formatDueDate(item.dueDate, today)}`;
}
