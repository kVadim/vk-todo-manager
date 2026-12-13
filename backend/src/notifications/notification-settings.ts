import type {
  NotificationInterval,
  NotificationSettings,
} from '@vk-todo/shared';
import type { User } from '../generated/prisma/client.js';
import {
  DEFAULT_INTERVAL_SEC,
  NOTIFICATION_INTERVALS,
} from './notification-values.js';

// Настройки уведомлений из полей пользователя (spec 5, 8.5). Интервал вне
// допустимых значений (запись в базу в обход gateway) читается как 60.
export function settingsOf(user: User): NotificationSettings {
  const interval = NOTIFICATION_INTERVALS.find(
    (value) => value === user.notifyIntervalSec,
  );

  return {
    types: [
      ...(user.notifyOverdue ? (['overdue'] as const) : []),
      ...(user.notifyDueSoon ? (['due_soon'] as const) : []),
    ],
    intervalSec: (interval ?? DEFAULT_INTERVAL_SEC) as NotificationInterval,
  };
}
