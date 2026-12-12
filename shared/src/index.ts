// Общие типы фронтенда и бэкенда. Только типы, без кода: обе части
// импортируют их через `import type`, поэтому пакет не собирается.

// --- Ошибки API (spec 7.2) ---------------------------------------------------

// Коды из spec 7.2. Для редких статусов вне таблицы (например, 413)
// бэкенд отдаёт имя статуса, поэтому тип допускает и другие строки.
export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'INTERNAL_ERROR';

// Ошибка одного поля: фронтенд показывает её под этим полем формы.
export interface ApiErrorDetail {
  field: string;
  message: string;
}

export interface ApiError {
  statusCode: number;
  error: ApiErrorCode | (string & {});
  message: string;
  // Только у ошибок валидации.
  details?: ApiErrorDetail[];
}

// --- Вход (spec 6) ------------------------------------------------------------

export type AuthProvider = 'google' | 'github';

// Ответ GET /api/auth/me и POST /api/auth/test-login. Настройки уведомлений
// (notificationSettings) добавятся в F5 вместе с полями в базе.
export interface AuthUser {
  id: number;
  provider: AuthProvider;
  // GitHub может не отдать подтверждённый email.
  email: string | null;
  displayName: string;
  avatarUrl: string | null;
}

// --- Списки (spec 5, 7.3) ---------------------------------------------------

// Список в ответах API (spec 7.3).
export interface TaskList {
  id: number;
  name: string;
  // Все задачи списка: нужно для подтверждения удаления.
  taskCount: number;
  // Задачи не в статусе DONE: счётчик в боковой панели.
  openTaskCount: number;
}

// Тело POST /api/lists и PATCH /api/lists/:id.
export interface ListNameRequest {
  name: string;
}

// --- Задачи (spec 5, 7.3) ---------------------------------------------------

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH';

// Задача в ответах API. Даты создания и изменения — ISO-строки.
export interface Task {
  id: number;
  listId: number;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  // YYYY-MM-DD или null, если срока нет.
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

// Тело POST /api/lists/:listId/tasks.
export interface CreateTaskRequest {
  title: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
}

// Тело PATCH /api/tasks/:id: любое подмножество полей. null допустим только
// в dueDate — он очищает срок.
export interface UpdateTaskRequest {
  title?: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
}

// Категория срока для фильтра due (spec 7.4). week — семь дней, считая
// сегодняшний; all — без условия.
export type DueFilter = 'overdue' | 'today' | 'week' | 'all';

// Параметры GET /api/lists/:listId/tasks и GET /api/tasks (spec 7.4).
// Применяются одновременно, через «И».
export interface TaskQuery {
  search?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  due?: DueFilter;
}
