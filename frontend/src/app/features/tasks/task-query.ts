import type { Params } from '@angular/router';
import type {
  DueFilter,
  TaskPriority,
  TaskQuery,
  TaskStatus,
} from '@vk-todo/shared';
import { DUE_OPTIONS, PRIORITY_OPTIONS, STATUS_OPTIONS } from './task-options';

// Предел длины поиска, как на сервере (spec 7.4).
export const SEARCH_MAX_LENGTH = 200;

// Query-параметры адреса страницы задач (spec 9.1). Значения приходят из
// адреса как есть: строка, массив (параметр повторён) или ничего.
export interface TaskQueryParams {
  q?: unknown;
  status?: unknown;
  priority?: unknown;
  due?: unknown;
}

// Фильтры из адреса. Значения не из допустимого набора игнорируются, как
// будто параметра нет: иначе ссылка с ?status=FOO давала бы ошибку 400.
// q обрезается по краям и до 200 символов, due=all равен отсутствию.
export function parseTaskQuery(params: TaskQueryParams): TaskQuery {
  const search =
    typeof params.q === 'string'
      ? params.q.trim().slice(0, SEARCH_MAX_LENGTH).trim()
      : '';
  const status = optionValue(STATUS_OPTIONS, params.status);
  const priority = optionValue(PRIORITY_OPTIONS, params.priority);
  const due = optionValue(DUE_OPTIONS, params.due);

  return {
    ...(search ? { search } : {}),
    ...(status ? { status } : {}),
    ...(priority ? { priority } : {}),
    ...(due ? { due } : {}),
  };
}

// Фильтры в адрес страницы: только заданные, поиск — под именем q.
export function toQueryParams(query: TaskQuery): Params {
  return withoutEmpty({
    q: query.search,
    status: query.status,
    priority: query.priority,
    due: query.due === 'all' ? undefined : query.due,
  });
}

// Фильтры в параметры запроса к API (spec 7.4).
export function toApiParams(query: TaskQuery): Record<string, string> {
  return withoutEmpty({
    search: query.search,
    status: query.status,
    priority: query.priority,
    due: query.due === 'all' ? undefined : query.due,
  });
}

// Задан ли поиск или хотя бы один фильтр: от этого зависят кнопка
// «Reset filters» и пустое состояние «No tasks match» (spec 9.4, 9.6).
export function hasFilters(query: TaskQuery): boolean {
  return Object.keys(toApiParams(query)).length > 0;
}

function optionValue<T extends TaskStatus | TaskPriority | DueFilter>(
  options: readonly { value: T }[],
  value: unknown,
): T | undefined {
  return options.find((option) => option.value === value)?.value;
}

function withoutEmpty(
  values: Record<string, string | undefined>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(values).filter(
      (entry): entry is [string, string] => !!entry[1],
    ),
  );
}
