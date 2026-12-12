import { registerDecorator, type ValidationOptions } from 'class-validator';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

// Строка YYYY-MM-DD и настоящая дата календаря: 2026-02-30 и 2026-13-01 —
// нет. Проверка через Date.UTC: несуществующая дата «переедет» на другой
// день, и компоненты не совпадут. Годы до 100 Date.UTC читает как 19xx —
// такие даты тоже отклоняются.
export function isCalendarDate(value: unknown): boolean {
  if (typeof value !== 'string') {
    return false;
  }

  const match = ISO_DATE.exec(value);
  if (!match) {
    return false;
  }

  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

// Декоратор class-validator для dueDate (spec 5, 7.3).
export function IsCalendarDate(options?: ValidationOptions): PropertyDecorator {
  return (target, propertyName) => {
    registerDecorator({
      name: 'isCalendarDate',
      target: target.constructor,
      propertyName: String(propertyName),
      options: {
        message: '$property must be a date in YYYY-MM-DD format',
        ...options,
      },
      validator: {
        validate: (value: unknown) => isCalendarDate(value),
      },
    });
  };
}
