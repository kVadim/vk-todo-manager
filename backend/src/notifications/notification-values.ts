import type { NotificationInterval, NotificationType } from '@vk-todo/shared';

// Допустимые значения настроек (spec 8.5). satisfies сверяет их с типами из
// shared/. Порядок типов — канонический: в нём хранятся настройки.
export const NOTIFICATION_TYPES = [
  'overdue',
  'due_soon',
] as const satisfies readonly NotificationType[];

export const NOTIFICATION_INTERVALS = [
  30, 60, 300,
] as const satisfies readonly NotificationInterval[];

// Интервал по умолчанию, как в схеме базы (spec 5).
export const DEFAULT_INTERVAL_SEC: NotificationInterval = 60;
