import type { NotificationInterval, NotificationType } from '@vk-todo/shared';

export const NOTIFICATION_TYPES = [
  'overdue',
  'due_soon',
] as const satisfies readonly NotificationType[];

export const NOTIFICATION_INTERVALS = [
  30, 60, 300,
] as const satisfies readonly NotificationInterval[];

export const DEFAULT_INTERVAL_SEC: NotificationInterval = 60;
