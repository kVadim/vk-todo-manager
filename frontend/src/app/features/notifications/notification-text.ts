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

export const NOTIFICATION_TYPE_OPTIONS = [
  { value: 'overdue', label: 'Overdue' },
  { value: 'due_soon', label: 'Due soon' },
] as const satisfies readonly NotificationOption<NotificationType>[];

export const INTERVAL_OPTIONS = [
  { value: 30, label: '30 s' },
  { value: 60, label: '1 min' },
  { value: 300, label: '5 min' },
] as const satisfies readonly NotificationOption<NotificationInterval>[];

export const TYPE_LABELS: Record<NotificationType, string> = {
  overdue: 'Overdue',
  due_soon: 'Due soon',
};

export function summaryText(items: readonly NotificationItem[]): string {
  return NOTIFICATION_TYPE_OPTIONS.map((option) => ({
    count: items.filter((item) => item.type === option.value).length,
    label: option.label.toLowerCase(),
  }))
    .filter((part) => part.count > 0)
    .map((part) => `${part.count} ${part.label}`)
    .join(', ');
}

export function notificationText(
  item: NotificationItem,
  today: string,
): string {
  const label = TYPE_LABELS[item.type];

  return item.type === 'overdue'
    ? `${label}: ${item.taskTitle}`
    : `${label}: ${item.taskTitle}, ${formatDueDate(item.dueDate, today)}`;
}
