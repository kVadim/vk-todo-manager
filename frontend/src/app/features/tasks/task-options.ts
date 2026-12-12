import type { DueFilter, TaskPriority, TaskStatus } from '@vk-todo/shared';

export interface TaskOption<T> {
  value: T;
  label: string;
}

// Значения для выпадающих списков (spec 9.3). satisfies сверяет их с
// типами из shared/: опечатка в значении не скомпилируется.
export const STATUS_OPTIONS = [
  { value: 'TODO', label: 'To do' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'DONE', label: 'Done' },
] as const satisfies readonly TaskOption<TaskStatus>[];

export const PRIORITY_OPTIONS = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
] as const satisfies readonly TaskOption<TaskPriority>[];

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
};

// Категории срока для фильтра (spec 9.4). «All» — отдельный пункт панели
// фильтров, как и у статуса и приоритета.
export const DUE_OPTIONS = [
  { value: 'overdue', label: 'Overdue' },
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'Next 7 days' },
] as const satisfies readonly TaskOption<Exclude<DueFilter, 'all'>>[];
