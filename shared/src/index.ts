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
