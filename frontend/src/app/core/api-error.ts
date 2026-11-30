import type { ApiError } from '@vk-todo/shared';

// Проверяет, что тело ответа с ошибкой — в формате spec 7.2. Нужен
// interceptor'у (F1): из ответа он берёт message для toast. Если ответ не
// от нашего API (например, прокси без бэкенда), полей там нет.
export function isApiError(value: unknown): value is ApiError {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Partial<Record<keyof ApiError, unknown>>;

  return (
    typeof candidate.statusCode === 'number' &&
    typeof candidate.error === 'string' &&
    typeof candidate.message === 'string'
  );
}
