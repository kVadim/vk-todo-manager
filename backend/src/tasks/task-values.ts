import type { DueFilter, TaskPriority, TaskStatus } from '@vk-todo/shared';

export const TASK_STATUSES = [
  'TODO',
  'IN_PROGRESS',
  'DONE',
] as const satisfies readonly TaskStatus[];

export const TASK_PRIORITIES = [
  'LOW',
  'MEDIUM',
  'HIGH',
] as const satisfies readonly TaskPriority[];

export const DUE_FILTERS = [
  'overdue',
  'today',
  'week',
  'all',
] as const satisfies readonly DueFilter[];
